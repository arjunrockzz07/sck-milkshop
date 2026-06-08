import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { authorizeForBranch, getCurrentUser } from "@/lib/auth";
import { syncDailyLedger, cascadeForward } from "@/lib/auto-calc";

export async function POST(req: Request) {
  const { branchId, productId, type, quantity, note, date } = await req.json();

  // Branch-level access check (also verifies authentication)
  const user = await authorizeForBranch(branchId);
  if (!user) return NextResponse.json({ error: "No access to this branch" }, { status: 403 });

  const qty = Number(quantity);
  if (!branchId || !productId || !type || !qty || qty <= 0 || !["in", "out"].includes(type)) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  // Get current stock
  const stock = await prisma.stock.findUnique({
    where: { branchId_productId: { branchId, productId } },
  });

  if (!stock) return NextResponse.json({ error: "Stock entry not found" }, { status: 404 });

  if (type === "out" && stock.quantity < qty) {
    return NextResponse.json({ error: "Not enough stock" }, { status: 400 });
  }

  const targetDate = date ? new Date(date) : new Date();
  targetDate.setUTCHours(0, 0, 0, 0);

  // Record the manual adjustment in the daily ledger's manual-only fields
  // (purchasedStock for stock-in, damagedStock for stock-out).
  // These fields are preserved by syncDailyLedger when no vendor entries exist.

  // Guard: if stock-in is attempted on a day with vendor entries for this product,
  // reject it — the user should edit vendor entries instead.
  if (type === "in") {
    const suppliers = await prisma.supplier.findMany({ where: { branchId }, select: { id: true } });
    const supplierIds = suppliers.map((s) => s.id);
    const product = await prisma.product.findUnique({ where: { id: productId }, select: { name: true } });
    if (supplierIds.length > 0) {
      const vendorCount = await prisma.vendorEntry.count({
        where: {
          supplierId: { in: supplierIds },
          date: targetDate,
          OR: [{ productId }, ...(product ? [{ item: product.name }] : [])],
        },
      });
      if (vendorCount > 0) {
        return NextResponse.json(
          { error: "This product has vendor entries on this date. Edit vendor entries to adjust purchased stock." },
          { status: 400 }
        );
      }
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.stockLog.create({
      data: { branchId, productId, type, quantity: qty, note: note || null },
    });

    const existing = await tx.dailyLedger.findFirst({
      where: { branchId, productId, date: targetDate },
    });

    if (existing) {
      await tx.dailyLedger.update({
        where: { id: existing.id },
        data: {
          purchasedStock: type === "in" ? existing.purchasedStock + qty : existing.purchasedStock,
          damagedStock: type === "out" ? existing.damagedStock + qty : existing.damagedStock,
        },
      });
    } else {
      const prevLedger = await tx.dailyLedger.findFirst({
        where: { branchId, productId, date: { lt: targetDate } },
        orderBy: { date: "desc" },
        select: { closingStock: true },
      });
      const openingStock = prevLedger?.closingStock ?? 0;
      await tx.dailyLedger.create({
        data: {
          date: targetDate,
          branchId,
          productId,
          openingStock,
          purchasedStock: type === "in" ? qty : 0,
          damagedStock: type === "out" ? qty : 0,
          closingStock: openingStock + (type === "in" ? qty : -qty),
        },
      });
    }
  });

  // Recompute closing stock and cascade. syncDailyLedger will preserve the
  // manual purchasedStock value we just set (when no vendor entries exist for
  // this product on this date), or add vendor totals on top if they do exist.
  const ledger = await syncDailyLedger(branchId, productId, targetDate);
  await cascadeForward(branchId, productId, targetDate);

  return NextResponse.json({ success: true, newQuantity: ledger.closingStock });
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "admin") return NextResponse.json({ error: "Admin only" }, { status: 403 });

  const { productId, price, costPrice } = await req.json();

  if (!productId) return NextResponse.json({ error: "Product ID required" }, { status: 400 });

  const data: Record<string, number> = {};
  if (price !== undefined) {
    const p = Number(price);
    if (isNaN(p) || p < 0) return NextResponse.json({ error: "Invalid price" }, { status: 400 });
    data.price = p;
  }
  if (costPrice !== undefined) {
    const c = Number(costPrice);
    if (isNaN(c) || c < 0) return NextResponse.json({ error: "Invalid costPrice" }, { status: 400 });
    data.costPrice = c;
  }

  const product = await prisma.product.update({
    where: { id: productId },
    data,
  });

  // If price changed, sync BranchProducts and re-calc all ledger entries
  if (price !== undefined || costPrice !== undefined) {
    const bpData: Record<string, number> = {};
    if (price !== undefined) bpData.sellPrice = Number(price);
    if (costPrice !== undefined) bpData.costPrice = Number(costPrice);
    await prisma.branchProduct.updateMany({ where: { productId }, data: bpData });

    // Find earliest ledger date per branch and re-sync from there
    const ledgerEntries = await prisma.dailyLedger.findMany({
      where: { productId },
      select: { branchId: true, date: true },
      distinct: ["branchId", "date"],
      orderBy: { date: "asc" },
    });

    const branchEarliestDate: Record<string, Date> = {};
    for (const entry of ledgerEntries) {
      if (!branchEarliestDate[entry.branchId] || entry.date < branchEarliestDate[entry.branchId]) {
        branchEarliestDate[entry.branchId] = entry.date;
      }
    }

    for (const [bid, earliestDate] of Object.entries(branchEarliestDate)) {
      await syncDailyLedger(bid, productId, earliestDate);
      await cascadeForward(bid, productId, earliestDate);
    }
  }

  return NextResponse.json(product);
}
