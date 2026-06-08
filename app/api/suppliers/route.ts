import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Staff can only see their branch's suppliers (plus shared/global ones)
  const where = user.role === "admin" ? {} : { OR: [{ branchId: user.branchId }, { branchId: null }] };
  const suppliers = await prisma.supplier.findMany({ where, orderBy: { name: "asc" } });
  return NextResponse.json(suppliers);
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { name, phone, address, branchId } = await req.json();
  if (!name) return NextResponse.json({ error: "Name required" }, { status: 400 });

  // Staff can only create suppliers for their own branch
  if (user.role !== "admin" && branchId && branchId !== user.branchId) {
    return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
  }

  const supplier = await prisma.supplier.create({
    data: { name, phone: phone || null, address: address || null, branchId: branchId || null },
  });
  return NextResponse.json(supplier);
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, name, phone } = await req.json();
  if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });

  // Verify supplier belongs to user's branch
  const existing = await prisma.supplier.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
  if (user.role !== "admin" && existing.branchId !== user.branchId) {
    return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
  }

  const data: Record<string, unknown> = {};
  if (name !== undefined) data.name = name;
  if (phone !== undefined) data.phone = phone || null;

  const supplier = await prisma.supplier.update({ where: { id }, data });
  return NextResponse.json(supplier);
}

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });

  // Verify supplier belongs to user's branch
  const existing = await prisma.supplier.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
  if (user.role !== "admin" && existing.branchId !== user.branchId) {
    return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
  }

  // Warn if supplier has outstanding balance
  if (existing.balance !== 0) {
    return NextResponse.json({ error: `Cannot delete supplier with outstanding balance of ₹${existing.balance}. Settle the balance first.` }, { status: 400 });
  }

  // Collect vendor entry dates+products before deleting, so we can re-sync the ledger
  const vendorEntries = await prisma.vendorEntry.findMany({
    where: { supplierId: id },
    select: { date: true, productId: true, item: true },
  });

  await prisma.vendorPayment.deleteMany({ where: { supplierId: id } });
  await prisma.vendorEntry.deleteMany({ where: { supplierId: id } });
  await prisma.ledgerEntry.deleteMany({ where: { supplierId: id } });
  await prisma.supplier.delete({ where: { id } });

  // Re-sync daily ledger for affected products/dates
  if (existing.branchId && vendorEntries.length > 0) {
    const { findProductByName, syncDailyLedger, cascadeForward } = await import("@/lib/auto-calc");

    // Group by productId, find earliest date per product
    const productEarliestDate: Record<string, Date> = {};
    for (const entry of vendorEntries) {
      const pid = entry.productId || (entry.item ? await findProductByName(entry.item) : null);
      if (!pid) continue;
      if (!productEarliestDate[pid] || entry.date < productEarliestDate[pid]) {
        productEarliestDate[pid] = entry.date;
      }
    }

    for (const [productId, earliestDate] of Object.entries(productEarliestDate)) {
      await syncDailyLedger(existing.branchId, productId, earliestDate);
      await cascadeForward(existing.branchId, productId, earliestDate);
    }
  }

  return NextResponse.json({ success: true });
}
