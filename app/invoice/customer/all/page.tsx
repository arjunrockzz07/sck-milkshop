import { prisma } from "@/lib/db";
import { notFound } from "next/navigation";
import AllStatementsClient from "./AllStatementsClient";

export default async function AllStatementsPage({ searchParams }: { searchParams: Promise<{ branchId?: string; month?: string; ids?: string }> }) {
  const { branchId, month, ids } = await searchParams;
  if (!branchId) return notFound();
  const m = month || new Date().toISOString().slice(0, 7);
  const [yr, mo] = m.split("-").map(Number);
  const startDate = new Date(Date.UTC(yr, mo - 1, 1));
  const endDate = new Date(Date.UTC(yr, mo, 1)); // first day of next month

  const branch = await prisma.branch.findUnique({ where: { id: branchId } });
  if (!branch) return notFound();

  const customerIds = ids ? ids.split(",") : [];
  const customers = await prisma.customer.findMany({
    where: customerIds.length > 0 ? { id: { in: customerIds } } : { branchId },
    orderBy: { name: "asc" },
  });

  const allCustIds = customers.map(c => c.id);

  // Batch-fetch all data in 5 queries instead of 5 × N
  const [allDeliveries, allPayments, allPrevDeliveries, allPrevCreditSales, allPrevPayments] = await Promise.all([
    prisma.customerDelivery.findMany({
      where: { customerId: { in: allCustIds }, date: { gte: startDate, lt: endDate } },
      orderBy: { date: "asc" },
    }),
    prisma.customerPayment.findMany({
      where: { customerId: { in: allCustIds }, date: { gte: startDate, lt: endDate } },
      orderBy: { date: "asc" },
    }),
    prisma.customerDelivery.findMany({
      where: { customerId: { in: allCustIds }, delivered: true, date: { lt: startDate } },
    }),
    prisma.sale.findMany({
      where: { customerId: { in: allCustIds }, isCredit: true, createdAt: { lt: startDate } },
    }),
    prisma.customerPayment.findMany({
      where: { customerId: { in: allCustIds }, date: { lt: startDate } },
    }),
  ]);

  const statementsData = [];
  for (const c of customers) {
    const deliveries = allDeliveries.filter(d => d.customerId === c.id);
    const payments = allPayments.filter(p => p.customerId === c.id);
    const prevDel = allPrevDeliveries.filter(d => d.customerId === c.id);
    const prevCS = allPrevCreditSales.filter(s => s.customerId === c.id);
    const prevPay = allPrevPayments.filter(p => p.customerId === c.id);
    const prevCharges = prevDel.reduce((s, d) => s + (d.qty * d.price), 0) + prevCS.reduce((s, sale) => s + sale.totalAmount, 0);
    const prevPaid = prevPay.reduce((s, p) => s + p.amount, 0);
    const openingBalance = prevCharges - prevPaid - (c.advance || 0);

    const deliveredDays = deliveries.filter(d => d.delivered);
    const totalAmount = deliveredDays.reduce((s, d) => s + (d.qty * d.price), 0);
    const totalPaid = payments.reduce((s, p) => s + p.amount, 0);

    const deliveryMap: Record<number, boolean> = {};
    for (const d of deliveries) {
      deliveryMap[new Date(d.date).getUTCDate()] = d.delivered;
    }

    statementsData.push({
      customer: { name: c.name, phone: c.phone, dailyItem: c.dailyItem, dailyQty: c.dailyQty, dailyPrice: c.dailyPrice },
      openingBalance,
      totalDelivered: deliveredDays.length,
      totalAmount,
      totalPaid,
      closingBalance: openingBalance + totalAmount - totalPaid,
      deliveryMap,
    });
  }

  return (
    <AllStatementsClient
      branch={{ shopName: branch.shopName, name: branch.name, address: branch.address, phone: branch.phone, email: branch.email }}
      month={m}
      monthLabel={new Date(yr, mo - 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
      daysInMonth={new Date(yr, mo, 0).getDate()}
      statements={statementsData}
    />
  );
}
