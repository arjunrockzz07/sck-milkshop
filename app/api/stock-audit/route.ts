import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, authorizeForBranch } from "@/lib/auth";

type MismatchType =
  | "closing_formula_mismatch"
  | "sold_transaction_mismatch"
  | "purchased_transaction_mismatch"
  | "stock_latest_closing_mismatch";

type Mismatch = {
  type: MismatchType;
  branchId: string;
  productId: string;
  date: string;
  expected: number;
  actual: number;
  delta: number;
};

function dayStart(dateValue: string) {
  const d = new Date(dateValue);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

function dayKey(d: Date) {
  return d.toISOString().slice(0, 10);
}

function mapKey(branchId: string, productId: string, date: string) {
  return `${branchId}::${productId}::${date}`;
}

function approxEqual(a: number, b: number) {
  return Math.abs(a - b) < 0.0001;
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const branchIdParam = req.nextUrl.searchParams.get("branchId");
  const fromDate = req.nextUrl.searchParams.get("fromDate");
  const toDate = req.nextUrl.searchParams.get("toDate");
  const limitParam = req.nextUrl.searchParams.get("limit");
  const limit = Math.max(50, Math.min(Number(limitParam) || 500, 5000));

  if (!fromDate || !toDate) {
    return NextResponse.json({ error: "fromDate and toDate are required (YYYY-MM-DD)" }, { status: 400 });
  }

  const start = dayStart(fromDate);
  const end = dayStart(toDate);
  end.setUTCDate(end.getUTCDate() + 1);

  let branchIds: string[] = [];
  if (branchIdParam && branchIdParam !== "all") {
    const auth = await authorizeForBranch(branchIdParam);
    if (!auth) return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
    branchIds = [branchIdParam];
  } else {
    if (user.role !== "admin") {
      return NextResponse.json({ error: "Admin only for all-branch audit" }, { status: 403 });
    }
    const branches = await prisma.branch.findMany({ where: { isActive: true }, select: { id: true } });
    branchIds = branches.map((b) => b.id);
  }

  if (branchIds.length === 0) {
    return NextResponse.json({ summary: { mismatches: 0 }, mismatches: [] });
  }

  const mismatches: Mismatch[] = [];

  const ledgers = await prisma.dailyLedger.findMany({
    where: {
      branchId: { in: branchIds },
      date: { gte: start, lt: end },
    },
    select: {
      date: true,
      branchId: true,
      productId: true,
      openingStock: true,
      purchasedStock: true,
      soldStock: true,
      homeDlvStock: true,
      usedForProduction: true,
      personalUse: true,
      damagedStock: true,
      closingStock: true,
    },
    orderBy: [{ date: "asc" }],
  });

  const sales = await prisma.sale.findMany({
    where: {
      branchId: { in: branchIds },
      createdAt: { gte: start, lt: end },
    },
    select: {
      branchId: true,
      createdAt: true,
      items: { select: { productId: true, quantity: true } },
    },
  });

  const salesMap = new Map<string, number>();
  for (const sale of sales) {
    const date = dayKey(sale.createdAt);
    for (const item of sale.items) {
      const key = mapKey(sale.branchId, item.productId, date);
      salesMap.set(key, (salesMap.get(key) || 0) + item.quantity);
    }
  }

  const suppliers = await prisma.supplier.findMany({
    where: { branchId: { in: branchIds } },
    select: { id: true, branchId: true },
  });
  const supplierBranch = new Map<string, string>();
  for (const s of suppliers) supplierBranch.set(s.id, s.branchId || "");

  const products = await prisma.product.findMany({
    where: { isActive: true },
    select: { id: true, name: true },
  });
  const nameToProduct = new Map<string, string>();
  for (const p of products) nameToProduct.set(p.name.toLowerCase().trim(), p.id);

  const vendorEntries = await prisma.vendorEntry.findMany({
    where: {
      supplierId: { in: suppliers.map((s) => s.id) },
      date: { gte: start, lt: end },
      OR: [{ productId: { not: null } }, { item: { not: null } }],
    },
    select: { supplierId: true, date: true, productId: true, item: true, quantity: true },
  });

  const vendorMap = new Map<string, number>();
  for (const entry of vendorEntries) {
    const branchId = supplierBranch.get(entry.supplierId);
    if (!branchId) continue;
    let productId = entry.productId || "";
    if (!productId && entry.item) {
      productId = nameToProduct.get(entry.item.toLowerCase().trim()) || "";
    }
    if (!productId) continue;
    const key = mapKey(branchId, productId, dayKey(entry.date));
    vendorMap.set(key, (vendorMap.get(key) || 0) + entry.quantity);
  }

  for (const l of ledgers) {
    const d = dayKey(l.date);
    const key = mapKey(l.branchId, l.productId, d);

    const expectedClosing = Math.max(0,
      l.openingStock +
      l.purchasedStock -
      l.soldStock -
      l.homeDlvStock -
      l.usedForProduction -
      l.personalUse -
      l.damagedStock);

    if (!approxEqual(expectedClosing, l.closingStock)) {
      mismatches.push({
        type: "closing_formula_mismatch",
        branchId: l.branchId,
        productId: l.productId,
        date: d,
        expected: expectedClosing,
        actual: l.closingStock,
        delta: l.closingStock - expectedClosing,
      });
    }

    const salesQty = salesMap.get(key) || 0;
    if (salesQty > 0 && !approxEqual(salesQty, l.soldStock)) {
      mismatches.push({
        type: "sold_transaction_mismatch",
        branchId: l.branchId,
        productId: l.productId,
        date: d,
        expected: salesQty,
        actual: l.soldStock,
        delta: l.soldStock - salesQty,
      });
    }

    const purchasedQty = vendorMap.get(key) || 0;
    if (purchasedQty > 0 && !approxEqual(purchasedQty, l.purchasedStock)) {
      mismatches.push({
        type: "purchased_transaction_mismatch",
        branchId: l.branchId,
        productId: l.productId,
        date: d,
        expected: purchasedQty,
        actual: l.purchasedStock,
        delta: l.purchasedStock - purchasedQty,
      });
    }

    if (mismatches.length >= limit) break;
  }

  if (mismatches.length < limit) {
    const stocks = await prisma.stock.findMany({
      where: { branchId: { in: branchIds } },
      select: { branchId: true, productId: true, quantity: true },
    });

    const latestLedgers = await prisma.dailyLedger.findMany({
      where: { branchId: { in: branchIds }, date: { lt: end } },
      select: { branchId: true, productId: true, date: true, closingStock: true },
      orderBy: [{ date: "desc" }],
    });

    const latestByKey = new Map<string, { date: Date; closingStock: number }>();
    for (const row of latestLedgers) {
      const key = `${row.branchId}::${row.productId}`;
      if (!latestByKey.has(key)) latestByKey.set(key, { date: row.date, closingStock: row.closingStock });
    }

    for (const st of stocks) {
      if (mismatches.length >= limit) break;
      const key = `${st.branchId}::${st.productId}`;
      const latest = latestByKey.get(key);
      if (!latest) continue;
      if (!approxEqual(latest.closingStock, st.quantity)) {
        mismatches.push({
          type: "stock_latest_closing_mismatch",
          branchId: st.branchId,
          productId: st.productId,
          date: dayKey(latest.date),
          expected: latest.closingStock,
          actual: st.quantity,
          delta: st.quantity - latest.closingStock,
        });
      }
    }
  }

  const byType = mismatches.reduce<Record<string, number>>((acc, m) => {
    acc[m.type] = (acc[m.type] || 0) + 1;
    return acc;
  }, {});

  return NextResponse.json({
    summary: {
      branchIds,
      fromDate,
      toDate,
      mismatches: mismatches.length,
      truncated: mismatches.length >= limit,
      byType,
    },
    mismatches,
  });
}
