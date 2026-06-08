import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, authorizeForBranch } from "@/lib/auth";
import { syncDailyLedger, cascadeForward } from "@/lib/auto-calc";

// PUT: Edit a sale — adjust quantities, recalculate totals, adjust stock/ledger
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const { items, paymentMode, note } = await req.json();

  const oldSale = await prisma.sale.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!oldSale) return NextResponse.json({ error: "Sale not found" }, { status: 404 });

  // Verify branch access
  const authUser = await authorizeForBranch(oldSale.branchId);
  if (!authUser) return NextResponse.json({ error: "No access to this branch" }, { status: 403 });

  if (!items || !Array.isArray(items) || items.length === 0) {
    return NextResponse.json({ error: "Non-empty items array required" }, { status: 400 });
  }

  // Build old quantities map
  const oldQtyMap: Record<string, number> = {};
  for (const oi of oldSale.items) {
    oldQtyMap[oi.productId] = (oldQtyMap[oi.productId] || 0) + oi.quantity;
  }

  // Validate new items and compute new totals
  const newSaleItems: { productId: string; quantity: number; price: number; total: number }[] = [];
  for (const item of items) {
    if (!item.productId || !item.quantity || item.quantity <= 0) {
      return NextResponse.json({ error: "Each item must have productId and quantity > 0" }, { status: 400 });
    }

    const branchProduct = await prisma.branchProduct.findUnique({
      where: { branchId_productId: { branchId: oldSale.branchId, productId: item.productId } },
      include: { product: true },
    });
    if (!branchProduct || !branchProduct.isEnabled) {
      return NextResponse.json({ error: `Product ${item.productId} is not enabled for this branch` }, { status: 400 });
    }

    // Check stock: available = current stock + old qty for this product
    // (old qty will be freed when syncDailyLedger recomputes without old sale items)
    const stock = await prisma.stock.findUnique({
      where: { branchId_productId: { branchId: oldSale.branchId, productId: item.productId } },
    });
    const currentQty = stock?.quantity ?? 0;
    const oldQty = oldQtyMap[item.productId] || 0;
    const available = currentQty + oldQty; // old qty will be restored when sale items change
    if (available < item.quantity) {
      return NextResponse.json(
        { error: `Insufficient stock for ${branchProduct.product.name}. Available: ${available}` },
        { status: 400 }
      );
    }

    const itemTotal = item.quantity * branchProduct.sellPrice;
    newSaleItems.push({
      productId: item.productId,
      quantity: item.quantity,
      price: branchProduct.sellPrice,
      total: itemTotal,
    });
  }

  const newTotalAmount = newSaleItems.reduce((sum, i) => sum + i.total, 0);
  const newPaymentMode = paymentMode || oldSale.paymentMode;
  const isCredit = newPaymentMode === "credit";

  const newQtyMap: Record<string, number> = {};
  for (const si of newSaleItems) {
    newQtyMap[si.productId] = (newQtyMap[si.productId] || 0) + si.quantity;
  }
  const allProductIds = new Set([
    ...Object.keys(oldQtyMap),
    ...Object.keys(newQtyMap),
  ]);

  // Wrap all mutations in a transaction for atomicity
  // Note: Do NOT manually adjust stock here — syncDailyLedger will recompute
  // closing stock from source data after the sale items are updated
  const updatedSale = await prisma.$transaction(async (tx) => {
    // Reverse old credit balance
    if (oldSale.isCredit && oldSale.customerId) {
      await tx.customer.update({
        where: { id: oldSale.customerId },
        data: { balance: { decrement: oldSale.totalAmount } },
      });
    }

    // Delete old sale items and create new ones
    await tx.saleItem.deleteMany({ where: { saleId: id } });

    const updated = await tx.sale.update({
      where: { id },
      data: {
        totalAmount: newTotalAmount,
        paidAmount: isCredit ? 0 : newTotalAmount,
        paymentMode: newPaymentMode,
        isCredit,
        note: note !== undefined ? note : oldSale.note,
        items: {
          create: newSaleItems.map((si) => ({
            productId: si.productId,
            quantity: si.quantity,
            price: si.price,
            total: si.total,
          })),
        },
      },
      include: { items: true },
    });

    // Apply new credit balance
    if (isCredit && oldSale.customerId) {
      await tx.customer.update({
        where: { id: oldSale.customerId },
        data: { balance: { increment: newTotalAmount } },
      });
    }

    return updated;
  });

  // Re-sync daily ledger for all affected products
  const saleDate = new Date(oldSale.createdAt);
  saleDate.setUTCHours(0, 0, 0, 0);

  for (const productId of allProductIds) {
    await syncDailyLedger(oldSale.branchId, productId, saleDate, { useManualSoldFallback: false });
    await cascadeForward(oldSale.branchId, productId, saleDate);
  }

  return NextResponse.json(updatedSale);
}

// DELETE: Delete a sale — reverse stock, reverse credit, cascade forward
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  const sale = await prisma.sale.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!sale) return NextResponse.json({ error: "Sale not found" }, { status: 404 });

  // Verify branch access
  const authUser = await authorizeForBranch(sale.branchId);
  if (!authUser) return NextResponse.json({ error: "No access to this branch" }, { status: 403 });

  // Collect affected product IDs before deleting
  const productIds = [...new Set(sale.items.map((item) => item.productId))];

  // Wrap delete + credit reversal in transaction
  // Note: Do NOT manually restore stock here — syncDailyLedger will recompute
  // closing stock from source data (which no longer includes this sale)
  await prisma.$transaction(async (tx) => {
    if (sale.isCredit && sale.customerId) {
      await tx.customer.update({
        where: { id: sale.customerId },
        data: { balance: { decrement: sale.totalAmount } },
      });
    }
    await tx.sale.delete({ where: { id } });
  });

  // Re-sync daily ledger for each product and cascade forward
  const saleDate = new Date(sale.createdAt);
  saleDate.setUTCHours(0, 0, 0, 0);

  for (const productId of productIds) {
    await syncDailyLedger(sale.branchId, productId, saleDate, { useManualSoldFallback: false });
    await cascadeForward(sale.branchId, productId, saleDate);
  }

  return NextResponse.json({ success: true });
}
