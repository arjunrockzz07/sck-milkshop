import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

// POST: Create a customer payment, decrement customer balance
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { customerId, date, amount, mode, note } = await req.json();

  const payAmount = Number(amount);
  if (!customerId || !date || !payAmount || payAmount <= 0) {
    return NextResponse.json({ error: "Missing or invalid fields" }, { status: 400 });
  }

  // Validate customer exists and verify branch access
  const customer = await prisma.customer.findUnique({ where: { id: customerId } });
  if (!customer) return NextResponse.json({ error: "Customer not found" }, { status: 404 });
  if (user.role !== "admin" && customer.branchId !== user.branchId) {
    return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
  }

  const currentDue = customer.balance;
  if (currentDue <= 0) {
    return NextResponse.json({ error: "Customer has no pending due" }, { status: 400 });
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
    const created = await tx.customerPayment.create({
      data: {
        customerId,
        date: d,
        amount: payAmount,
        mode: mode || "cash",
        note: note || null,
      },
    });

    await tx.customer.update({
      where: { id: customerId },
      data: { balance: { decrement: payAmount } },
    });

    return created;
  });

  return NextResponse.json(payment);
}

// GET: List payments for a customer in a month
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const customerId = req.nextUrl.searchParams.get("customerId");
  const month = req.nextUrl.searchParams.get("month");
  if (!customerId || !month) {
    return NextResponse.json({ error: "customerId and month required" }, { status: 400 });
  }

  // Verify customer belongs to user's branch
  const customer = await prisma.customer.findUnique({ where: { id: customerId } });
  if (!customer) return NextResponse.json({ error: "Customer not found" }, { status: 404 });
  if (user.role !== "admin" && customer.branchId !== user.branchId) {
    return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
  }

  const start = new Date(`${month}-01`); start.setUTCHours(0, 0, 0, 0);
  const end = new Date(start); end.setUTCMonth(end.getUTCMonth() + 1);

  const payments = await prisma.customerPayment.findMany({
    where: { customerId, date: { gte: start, lt: end } },
    orderBy: { date: "asc" },
  });

  const totalPaid = payments.reduce((s, p) => s + p.amount, 0);

  return NextResponse.json({ payments, totalPaid });
}
