import { prisma } from "@/lib/db";
import { notFound } from "next/navigation";
import CustomerInvoiceClient from "./CustomerInvoiceClient";

export default async function CustomerInvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ month?: string }> }) {
  const { id } = await params;
  const { month } = await searchParams;
  const m = month || new Date().toISOString().slice(0, 7);
  const [yr, mo] = m.split("-").map(Number);
  const startDate = new Date(Date.UTC(yr, mo - 1, 1));
  const endDate = new Date(Date.UTC(yr, mo, 1)); // first day of next month

  const customer = await prisma.customer.findUnique({
    where: { id },
    include: { branch: true },
  });
  if (!customer || !customer.branch) return notFound();

  // Get deliveries for the month
  const deliveries = await prisma.customerDelivery.findMany({
    where: { customerId: id, date: { gte: startDate, lt: endDate } },
    orderBy: { date: "asc" },
  });

  // Get payments for the month
  const payments = await prisma.customerPayment.findMany({
    where: { customerId: id, date: { gte: startDate, lt: endDate } },
    orderBy: { date: "asc" },
  });

  // Calculate opening balance (sum of all deliveries + credit sales - payments before this month)
  const prevDeliveries = await prisma.customerDelivery.findMany({
    where: { customerId: id, delivered: true, date: { lt: startDate } },
  });
  const prevCreditSales = await prisma.sale.findMany({
    where: { customerId: id, isCredit: true, createdAt: { lt: startDate } },
  });
  const prevPayments = await prisma.customerPayment.findMany({
    where: { customerId: id, date: { lt: startDate } },
  });
  const prevDeliveryCharges = prevDeliveries.reduce((s, d) => s + (d.qty * d.price), 0);
  const prevCreditCharges = prevCreditSales.reduce((s, sale) => s + sale.totalAmount, 0);
  const prevPaid = prevPayments.reduce((s, p) => s + p.amount, 0);
  const openingBalance = prevDeliveryCharges + prevCreditCharges - prevPaid - (customer.advance || 0);

  const deliveredDays = deliveries.filter(d => d.delivered);
  const totalDelivered = deliveredDays.length;
  const totalAmount = deliveredDays.reduce((s, d) => s + (d.qty * d.price), 0);
  const totalPaid = payments.reduce((s, p) => s + p.amount, 0);
  const closingBalance = openingBalance + totalAmount - totalPaid;

  const daysInMonth = new Date(yr, mo, 0).getDate();
  const deliveryMap: Record<number, { delivered: boolean; qty: number; price: number }> = {};
  for (const d of deliveries) {
    const day = new Date(d.date).getUTCDate();
    deliveryMap[day] = { delivered: d.delivered, qty: d.qty, price: d.price };
  }

  return (
    <CustomerInvoiceClient
      data={{
        customer: { name: customer.name, phone: customer.phone, dailyItem: customer.dailyItem, dailyQty: customer.dailyQty, dailyPrice: customer.dailyPrice },
        branch: { shopName: customer.branch.shopName, name: customer.branch.name, address: customer.branch.address, phone: customer.branch.phone, email: customer.branch.email, logo: customer.branch.logo },
        month: m,
        monthLabel: new Date(yr, mo - 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" }),
        daysInMonth,
        deliveryMap,
        openingBalance,
        totalDelivered,
        totalAmount,
        payments: payments.map(p => ({ date: p.date.toISOString(), amount: p.amount, mode: p.mode, note: p.note })),
        totalPaid,
        closingBalance,
      }}
    />
  );
}
