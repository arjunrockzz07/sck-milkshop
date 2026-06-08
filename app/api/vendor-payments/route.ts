import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

// POST: Create a vendor payment, decrement supplier balance
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { supplierId, date, amount, note } = await req.json();

  const payAmount = Number(amount);
  if (!supplierId || !date || !payAmount || payAmount <= 0) {
    return NextResponse.json({ error: "Missing or invalid fields" }, { status: 400 });
  }

  // Validate supplier exists and verify branch access
  const supplier = await prisma.supplier.findUnique({ where: { id: supplierId } });
  if (!supplier) return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
  if (user.role !== "admin" && supplier.branchId !== user.branchId) {
    return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
  }

  const currentDue = supplier.balance;
  if (currentDue <= 0) {
    return NextResponse.json({ error: "Vendor has no pending due" }, { status: 400 });
  }
  if (payAmount > currentDue) {
    return NextResponse.json(
      { error: `Payment exceeds due amount. Max allowed: ${currentDue}` },
      { status: 400 }
    );
  }

  const d = new Date(date); d.setUTCHours(0, 0, 0, 0);

  // Create payment and decrement balance in transaction
  const payment = await prisma.$transaction(async (tx) => {
    const created = await tx.vendorPayment.create({
      data: {
        supplierId,
        date: d,
        amount: payAmount,
        note: note || null,
      },
    });

    await tx.supplier.update({
      where: { id: supplierId },
      data: { balance: { decrement: payAmount } },
    });

    return created;
  });

  return NextResponse.json(payment);
}

// GET: List payments for a supplier in a month
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supplierId = req.nextUrl.searchParams.get("supplierId");
  const month = req.nextUrl.searchParams.get("month");
  if (!supplierId || !month) {
    return NextResponse.json({ error: "supplierId and month required" }, { status: 400 });
  }

  // Verify supplier belongs to user's branch
  const supplier = await prisma.supplier.findUnique({ where: { id: supplierId } });
  if (!supplier) return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
  if (user.role !== "admin" && supplier.branchId !== user.branchId) {
    return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
  }

  const start = new Date(`${month}-01`); start.setUTCHours(0, 0, 0, 0);
  const end = new Date(start); end.setUTCMonth(end.getUTCMonth() + 1);

  const payments = await prisma.vendorPayment.findMany({
    where: { supplierId, date: { gte: start, lt: end } },
    orderBy: { date: "asc" },
  });

  const totalPaid = payments.reduce((s, p) => s + p.amount, 0);

  return NextResponse.json({ payments, totalPaid });
}
