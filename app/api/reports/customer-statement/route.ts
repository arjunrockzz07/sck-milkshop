import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

// GET /api/reports/customer-statement?customerId=xxx&month=2026-04
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const customerId = req.nextUrl.searchParams.get("customerId");
  const month = req.nextUrl.searchParams.get("month");
  if (!customerId || !month) {
    return NextResponse.json({ error: "customerId and month required" }, { status: 400 });
  }

  const customer = await prisma.customer.findUnique({ where: { id: customerId } });
  if (!customer) return NextResponse.json({ error: "Customer not found" }, { status: 404 });

  // Verify customer belongs to user's branch
  if (user.role !== "admin" && customer.branchId !== user.branchId) {
    return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
  }

  const monthStart = new Date(`${month}-01`);
  monthStart.setUTCHours(0, 0, 0, 0);
  const monthEnd = new Date(monthStart);
  monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1);

  // --- Opening balance: sum all charges - payments before this month ---
  // Charges before month: deliveries + credit sales
  const deliveriesBefore = await prisma.customerDelivery.findMany({
    where: { customerId, date: { lt: monthStart }, delivered: true },
  });
  const deliveryChargesBefore = deliveriesBefore.reduce((s, d) => s + d.qty * d.price, 0);

  const creditSalesBefore = await prisma.sale.findMany({
    where: { customerId, isCredit: true, createdAt: { lt: monthStart } },
  });
  const creditSalesChargesBefore = creditSalesBefore.reduce((s, sale) => s + sale.totalAmount, 0);

  const paymentsBefore = await prisma.customerPayment.findMany({
    where: { customerId, date: { lt: monthStart } },
  });
  const totalPaymentsBefore = paymentsBefore.reduce((s, p) => s + p.amount, 0);

  const openingBalance = deliveryChargesBefore + creditSalesChargesBefore - totalPaymentsBefore - (customer.advance || 0);

  // --- This month's data ---
  const deliveries = await prisma.customerDelivery.findMany({
    where: { customerId, date: { gte: monthStart, lt: monthEnd }, delivered: true },
    orderBy: { date: "asc" },
  });
  const deliveryCharges = deliveries.reduce((s, d) => s + d.qty * d.price, 0);

  const creditSales = await prisma.sale.findMany({
    where: { customerId, isCredit: true, createdAt: { gte: monthStart, lt: monthEnd } },
    include: { items: { include: { product: true } } },
    orderBy: { createdAt: "asc" },
  });
  const creditSalesCharges = creditSales.reduce((s, sale) => s + sale.totalAmount, 0);

  const totalCharges = deliveryCharges + creditSalesCharges;

  const payments = await prisma.customerPayment.findMany({
    where: { customerId, date: { gte: monthStart, lt: monthEnd } },
    orderBy: { date: "asc" },
  });
  const totalPayments = payments.reduce((s, p) => s + p.amount, 0);

  const closingBalance = openingBalance + totalCharges - totalPayments;

  return NextResponse.json({
    customer: { id: customer.id, name: customer.name, phone: customer.phone },
    month,
    openingBalance,
    deliveries,
    deliveryCharges,
    creditSales,
    creditSalesCharges,
    totalCharges,
    payments,
    totalPayments,
    closingBalance,
  });
}
