import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, authorizeForBranch } from "@/lib/auth";
import { syncDailyLedger, cascadeForward } from "@/lib/auto-calc";

// POST: Create a new sale
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { branchId, items, paymentMode, customerId, note } = await req.json();

  if (!branchId || !items || !Array.isArray(items) || items.length === 0) {
    return NextResponse.json({ error: "branchId and non-empty items array required" }, { status: 400 });
  }

  // Verify branch access
  const authUser = await authorizeForBranch(branchId);
  if (!authUser) return NextResponse.json({ error: "No access to this branch" }, { status: 403 });

  if (!["cash", "upi", "credit"].includes(paymentMode)) {
    return NextResponse.json({ error: "paymentMode must be cash, upi, or credit" }, { status: 400 });
  }

  if (paymentMode === "credit" && !customerId) {
    return NextResponse.json({ error: "customerId required for credit sales" }, { status: 400 });
  }

  // Validate stock and get branch product prices
  const saleItems: { productId: string; quantity: number; price: number; total: number }[] = [];
  for (const item of items) {
    if (!item.productId || !item.quantity || item.quantity <= 0) {
      return NextResponse.json({ error: "Each item must have productId and quantity > 0" }, { status: 400 });
    }

    const branchProduct = await prisma.branchProduct.findUnique({
      where: { branchId_productId: { branchId, productId: item.productId } },
      include: { product: true },
    });

    if (!branchProduct || !branchProduct.isEnabled) {
      return NextResponse.json({ error: `Product ${item.productId} is not enabled for this branch` }, { status: 400 });
    }

    const stock = await prisma.stock.findUnique({
      where: { branchId_productId: { branchId, productId: item.productId } },
    });

    if (!stock || stock.quantity < item.quantity) {
      return NextResponse.json(
        { error: `Insufficient stock for ${branchProduct.product.name}. Available: ${stock?.quantity ?? 0}` },
        { status: 400 }
      );
    }

    const itemTotal = item.quantity * branchProduct.sellPrice;
    saleItems.push({
      productId: item.productId,
      quantity: item.quantity,
      price: branchProduct.sellPrice,
      total: itemTotal,
    });
  }

  const totalAmount = saleItems.reduce((sum, i) => sum + i.total, 0);

  const branch = await prisma.branch.findUnique({ where: { id: branchId } });
  if (!branch) return NextResponse.json({ error: "Branch not found" }, { status: 404 });

  // Create sale + items + stock decrement in one transaction.
  // Retry on invoice number collisions caused by concurrent checkouts.
  let sale;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      sale = await prisma.$transaction(async (tx) => {
        // Atomically reserve/decrement stock per item.
        for (const si of saleItems) {
          const dec = await tx.stock.updateMany({
            where: {
              branchId,
              productId: si.productId,
              quantity: { gte: si.quantity },
            },
            data: { quantity: { decrement: si.quantity } },
          });

          if (dec.count === 0) {
            const latest = await tx.stock.findUnique({
              where: { branchId_productId: { branchId, productId: si.productId } },
            });
            throw new Error(
              `Insufficient stock for product ${si.productId}. Available: ${latest?.quantity ?? 0}`
            );
          }
        }

        const lastSale = await tx.sale.findFirst({
          where: { branchId },
          orderBy: { invoiceSeq: "desc" },
        });
        const nextSeq = (lastSale?.invoiceSeq ?? 0) + 1;
        const prefix = branch.name.substring(0, 3).toUpperCase();
        const invoiceNo = `${prefix}-${nextSeq.toString().padStart(5, "0")}`;

        const created = await tx.sale.create({
          data: {
            invoiceNo,
            invoiceSeq: nextSeq,
            branchId,
            customerId: customerId || null,
            totalAmount,
            paidAmount: paymentMode !== "credit" ? totalAmount : 0,
            paymentMode,
            isCredit: paymentMode === "credit",
            note: note || null,
            createdById: user.id,
            items: {
              create: saleItems.map((si) => ({
                productId: si.productId,
                quantity: si.quantity,
                price: si.price,
                total: si.total,
              })),
            },
          },
          include: { items: true },
        });

        if (paymentMode === "credit" && customerId) {
          await tx.customer.update({
            where: { id: customerId },
            data: { balance: { increment: totalAmount } },
          });
        }

        return created;
      });
      break;
    } catch (error: unknown) {
      const code = (error as { code?: string })?.code;
      const isInvoiceCollision = code === "P2002";
      if (!isInvoiceCollision || attempt === 2) throw error;
    }
  }

  if (!sale) {
    return NextResponse.json({ error: "Failed to create sale" }, { status: 500 });
  }

  // Sync daily ledger for each product using sale's createdAt date
  const saleDate = new Date(sale.createdAt);
  saleDate.setUTCHours(0, 0, 0, 0);

  for (const si of saleItems) {
    await syncDailyLedger(branchId, si.productId, saleDate, { useManualSoldFallback: false });
    await cascadeForward(branchId, si.productId, saleDate);
  }

  return NextResponse.json(sale);
}

// GET: List sales by branch and date
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const branchId = req.nextUrl.searchParams.get("branchId");
  const date = req.nextUrl.searchParams.get("date");

  if (!branchId) return NextResponse.json({ error: "branchId required" }, { status: 400 });

  // Verify branch access
  const authUser = await authorizeForBranch(branchId);
  if (!authUser) return NextResponse.json({ error: "No access to this branch" }, { status: 403 });

  const where: Record<string, unknown> = { branchId };

  if (date) {
    const d = new Date(date);
    d.setUTCHours(0, 0, 0, 0);
    const next = new Date(d);
    next.setUTCDate(next.getUTCDate() + 1);
    where.createdAt = { gte: d, lt: next };
  }

  const sales = await prisma.sale.findMany({
    where,
    include: {
      items: { include: { product: true } },
      customer: true,
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(sales);
}
