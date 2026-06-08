import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, authorizeForBranch } from "@/lib/auth";
import { generateCSV } from "@/lib/csv-generator";

// GET /api/reports/monthly?branchId=xxx&month=2026-04 (or branchId=all for admin)
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const branchId = req.nextUrl.searchParams.get("branchId");
  const month = req.nextUrl.searchParams.get("month");
  const format = req.nextUrl.searchParams.get("format");

  if (!branchId || !month) {
    return NextResponse.json({ error: "branchId and month required" }, { status: 400 });
  }

  const monthStart = new Date(`${month}-01`);
  monthStart.setUTCHours(0, 0, 0, 0);
  const monthEnd = new Date(monthStart);
  monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1);

  // Determine branch scope
  let branchIds: string[];
  if (branchId === "all" && user.role === "admin") {
    const branches = await prisma.branch.findMany({ select: { id: true } });
    branchIds = branches.map((b) => b.id);
  } else {
    // Verify branch access for specific branchId
    const authUser = await authorizeForBranch(branchId);
    if (!authUser) return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
    branchIds = [branchId];
  }

  // Aggregate DailyLedger entries for the month
  const ledgerEntries = await prisma.dailyLedger.findMany({
    where: { branchId: { in: branchIds }, date: { gte: monthStart, lt: monthEnd } },
    include: { product: { select: { id: true, name: true, unit: true } } },
    orderBy: { date: "asc" },
  });

  const totalRevenue = ledgerEntries.reduce((s, l) => s + l.revenue, 0);
  const totalCOGS = ledgerEntries.reduce((s, l) => s + l.costOfGoodsSold, 0);

  // Expenses for the month
  const expenses = await prisma.expense.findMany({
    where: { branchId: { in: branchIds }, createdAt: { gte: monthStart, lt: monthEnd } },
  });
  const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);

  const grossProfit = totalRevenue - totalCOGS;
  const netProfit = grossProfit - totalExpenses;

  // Daily summaries
  const dailyMap: Record<string, { revenue: number; cogs: number; expenses: number; given: number }> = {};
  for (const l of ledgerEntries) {
    const key = new Date(l.date).toISOString().slice(0, 10);
    if (!dailyMap[key]) dailyMap[key] = { revenue: 0, cogs: 0, expenses: 0, given: 0 };
    dailyMap[key].revenue += l.revenue;
    dailyMap[key].cogs += l.costOfGoodsSold;
    // cashGiven/onlineGiven is same across all entries for a day, take max
    const dayGiven = (l.cashGiven || 0) + (l.onlineGiven || 0);
    if (dayGiven > dailyMap[key].given) dailyMap[key].given = dayGiven;
  }
  for (const e of expenses) {
    const key = new Date(e.createdAt).toISOString().slice(0, 10);
    if (!dailyMap[key]) dailyMap[key] = { revenue: 0, cogs: 0, expenses: 0, given: 0 };
    dailyMap[key].expenses += e.amount;
  }
  const dailySummaries = Object.entries(dailyMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, data]) => ({
      date,
      revenue: data.revenue,
      cogs: data.cogs,
      expenses: data.expenses,
      given: data.given,
      grossProfit: data.revenue - data.cogs,
      netProfit: data.revenue - data.cogs - data.expenses,
    }));

  // Top products by revenue
  const productMap: Record<string, { name: string; unit: string; soldStock: number; revenue: number; cogs: number }> = {};
  for (const l of ledgerEntries) {
    const pid = l.productId;
    if (!productMap[pid]) {
      productMap[pid] = { name: l.product.name, unit: l.product.unit, soldStock: 0, revenue: 0, cogs: 0 };
    }
    productMap[pid].soldStock += l.soldStock;
    productMap[pid].revenue += l.revenue;
    productMap[pid].cogs += l.costOfGoodsSold;
  }
  const topProducts = Object.entries(productMap)
    .map(([id, data]) => ({ productId: id, ...data, profit: data.revenue - data.cogs }))
    .sort((a, b) => b.revenue - a.revenue);

  // Customer receivables
  const customers = await prisma.customer.findMany({
    where: { branchId: { in: branchIds }, balance: { gt: 0 } },
    select: { id: true, name: true, balance: true },
    orderBy: { balance: "desc" },
  });
  const customerReceivables = customers.reduce((s, c) => s + c.balance, 0);

  // Vendor payables
  const suppliers = await prisma.supplier.findMany({
    where: { OR: [{ branchId: { in: branchIds } }, { branchId: null }], balance: { gt: 0 } },
    select: { id: true, name: true, balance: true },
    orderBy: { balance: "desc" },
  });
  const vendorPayables = suppliers.reduce((s, v) => s + v.balance, 0);

  if (format === "csv") {
    const headers = ["Date", "Revenue", "COGS", "Expenses", "Gross Profit", "Net Profit"];
    const rows = dailySummaries.map((d) => [
      d.date, d.revenue, d.cogs, d.expenses, d.grossProfit, d.netProfit,
    ]);
    rows.push(["TOTAL", totalRevenue, totalCOGS, totalExpenses, grossProfit, netProfit]);

    const csv = generateCSV(headers, rows);
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="monthly-report-${month}.csv"`,
      },
    });
  }

  return NextResponse.json({
    month,
    branchIds,
    totalRevenue,
    totalCOGS,
    grossProfit,
    totalExpenses,
    netProfit,
    dailySummaries,
    topProducts,
    customerReceivables,
    customersWithDues: customers,
    vendorPayables,
    vendorsWithDues: suppliers,
  });
}
// rebuild Mon, May 18, 2026  8:42:07 AM
