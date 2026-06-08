import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

// GET /api/reports/vendor-statement?supplierId=xxx&month=2026-04
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supplierId = req.nextUrl.searchParams.get("supplierId");
  const month = req.nextUrl.searchParams.get("month");
  if (!supplierId || !month) {
    return NextResponse.json({ error: "supplierId and month required" }, { status: 400 });
  }

  const supplier = await prisma.supplier.findUnique({ where: { id: supplierId } });
  if (!supplier) return NextResponse.json({ error: "Supplier not found" }, { status: 404 });

  // Verify supplier belongs to user's branch
  if (user.role !== "admin" && supplier.branchId !== user.branchId) {
    return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
  }

  const monthStart = new Date(`${month}-01`);
  monthStart.setUTCHours(0, 0, 0, 0);
  const monthEnd = new Date(monthStart);
  monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1);

  // --- Opening balance: sum all purchases - payments before this month ---
  const entriesBefore = await prisma.vendorEntry.findMany({
    where: { supplierId, date: { lt: monthStart } },
  });
  const purchasesBefore = entriesBefore.reduce((s, e) => s + e.total, 0);

  const paymentsBefore = await prisma.vendorPayment.findMany({
    where: { supplierId, date: { lt: monthStart } },
  });
  const totalPaymentsBefore = paymentsBefore.reduce((s, p) => s + p.amount, 0);

  const openingBalance = purchasesBefore - totalPaymentsBefore;

  // --- This month's data ---
  const entries = await prisma.vendorEntry.findMany({
    where: { supplierId, date: { gte: monthStart, lt: monthEnd } },
    include: { product: { select: { id: true, name: true } } },
    orderBy: { date: "asc" },
  });
  const totalPurchases = entries.reduce((s, e) => s + e.total, 0);

  const payments = await prisma.vendorPayment.findMany({
    where: { supplierId, date: { gte: monthStart, lt: monthEnd } },
    orderBy: { date: "asc" },
  });
  const totalPayments = payments.reduce((s, p) => s + p.amount, 0);

  const closingBalance = openingBalance + totalPurchases - totalPayments;

  return NextResponse.json({
    supplier: { id: supplier.id, name: supplier.name, phone: supplier.phone },
    month,
    openingBalance,
    entries,
    totalPurchases,
    payments,
    totalPayments,
    closingBalance,
  });
}
