import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { authorizeForBranch } from "@/lib/auth";

function normalizeDate(value: string) {
  const d = new Date(value);
  d.setUTCHours(0, 0, 0, 0);
  const next = new Date(d);
  next.setUTCDate(next.getUTCDate() + 1);
  return { d, next };
}

export async function GET(req: NextRequest) {
  const branchId = req.nextUrl.searchParams.get("branchId");
  const date = req.nextUrl.searchParams.get("date");

  if (!branchId || !date) {
    return NextResponse.json({ error: "branchId and date are required" }, { status: 400 });
  }

  const user = await authorizeForBranch(branchId);
  if (!user) return NextResponse.json({ error: "No access to this branch" }, { status: 403 });

  const { d, next } = normalizeDate(date);

  const sales = await prisma.sale.findMany({
    where: {
      branchId,
      createdAt: { gte: d, lt: next },
    },
    select: {
      items: {
        select: { productId: true },
      },
    },
  });

  const soldLocked = new Set<string>();
  for (const sale of sales) {
    for (const item of sale.items) soldLocked.add(item.productId);
  }

  const suppliers = await prisma.supplier.findMany({
    where: { OR: [{ branchId }, { branchId: null }] },
    select: { id: true },
  });
  const supplierIds = suppliers.map((s) => s.id);

  const vendorEntries = supplierIds.length
    ? await prisma.vendorEntry.findMany({
        where: {
          supplierId: { in: supplierIds },
          date: d,
          OR: [{ productId: { not: null } }, { item: { not: null } }],
        },
        select: { productId: true, item: true },
      })
    : [];

  const nameToProductId = new Map<string, string>();
  const products = await prisma.product.findMany({
    where: { isActive: true },
    select: { id: true, name: true },
  });
  for (const p of products) nameToProductId.set(p.name.toLowerCase().trim(), p.id);

  const purchasedLocked = new Set<string>();
  for (const entry of vendorEntries) {
    if (entry.productId) {
      purchasedLocked.add(entry.productId);
      continue;
    }
    if (entry.item) {
      const pid = nameToProductId.get(entry.item.toLowerCase().trim());
      if (pid) purchasedLocked.add(pid);
    }
  }

  const locks: Record<string, { soldLocked: boolean; purchasedLocked: boolean }> = {};
  for (const pid of soldLocked) {
    if (!locks[pid]) locks[pid] = { soldLocked: false, purchasedLocked: false };
    locks[pid].soldLocked = true;
  }
  for (const pid of purchasedLocked) {
    if (!locks[pid]) locks[pid] = { soldLocked: false, purchasedLocked: false };
    locks[pid].purchasedLocked = true;
  }

  return NextResponse.json({ date: d.toISOString().slice(0, 10), branchId, locks });
}
