import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, authorizeForBranch } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const branchId = req.nextUrl.searchParams.get("branchId");
  const isAdmin = user.role === "admin";

  // Determine which branches to query
  let branchIds: string[];
  if (branchId && branchId !== "all") {
    // Verify branch access for specific branchId
    const authUser = await authorizeForBranch(branchId);
    if (!authUser) return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
    branchIds = [branchId];
  } else if (isAdmin) {
    const branches = await prisma.branch.findMany({ select: { id: true } });
    branchIds = branches.map(b => b.id);
  } else {
    branchIds = user.branchId ? [user.branchId] : [];
  }

  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setUTCHours(0, 0, 0, 0);
  const todayEnd = new Date(todayStart);
  todayEnd.setUTCDate(todayEnd.getUTCDate() + 1);

  // Month start/end (UTC)
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));

  // Today's sales from daily ledger
  const todayLedger = await prisma.dailyLedger.findMany({
    where: { branchId: { in: branchIds }, date: { gte: todayStart, lt: todayEnd } },
  });
  const todaySales = todayLedger.reduce((s, l) => s + l.saleAmount, 0);
  const todayRevenue = todayLedger.reduce((s, l) => s + l.revenue, 0);
  const todayCOGS = todayLedger.reduce((s, l) => s + l.costOfGoodsSold, 0);

  // This month's sales
  const monthLedger = await prisma.dailyLedger.findMany({
    where: { branchId: { in: branchIds }, date: { gte: monthStart, lt: monthEnd } },
  });
  const monthSales = monthLedger.reduce((s, l) => s + l.saleAmount, 0);
  const monthRevenue = monthLedger.reduce((s, l) => s + l.revenue, 0);
  const monthCOGS = monthLedger.reduce((s, l) => s + l.costOfGoodsSold, 0);

  // Today's expenses
  const todayExpenses = await prisma.expense.findMany({
    where: { branchId: { in: branchIds }, createdAt: { gte: todayStart, lt: todayEnd } },
  });
  const todayExpenseTotal = todayExpenses.reduce((s, e) => s + e.amount, 0);

  // Month expenses
  const monthExpenses = await prisma.expense.findMany({
    where: { branchId: { in: branchIds }, createdAt: { gte: monthStart, lt: monthEnd } },
  });
  const monthExpenseTotal = monthExpenses.reduce((s, e) => s + e.amount, 0);

  // Receivables (customer balances)
  const customers = await prisma.customer.findMany({
    where: { branchId: { in: branchIds } },
  });
  const totalReceivables = customers.reduce((s, c) => s + Math.max(0, c.balance), 0);
  const customersWithDues = customers.filter(c => c.balance > 0).length;

  // Low stock + total stock value
  const stocks = await prisma.stock.findMany({
    where: { branchId: { in: branchIds } },
    include: { product: true, branch: true },
  });
  const lowStockItems = stocks.filter(s => s.quantity <= s.minAlert && s.product.isActive);
  const criticalItems = lowStockItems.filter(s => s.quantity <= 0 || s.quantity <= s.minAlert / 2);

  // Total stock value (quantity × costPrice)
  const totalStockValue = stocks.reduce((s, st) => s + st.quantity * st.product.costPrice, 0);

  // Vendor dues
  const suppliers = await prisma.supplier.findMany({
    where: { OR: [{ branchId: { in: branchIds } }, { branchId: null }] },
  });
  const vendorDues = suppliers.reduce((s, v) => s + Math.max(0, v.balance), 0);

  // Daily sales for chart (last 30 days)
  const thirtyDaysAgo = new Date(now);
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const dailyData = await prisma.dailyLedger.findMany({
    where: { branchId: { in: branchIds }, date: { gte: thirtyDaysAgo } },
    select: { date: true, saleAmount: true, revenue: true, branchId: true },
  });

  // Group by date
  const dailyChart: Record<string, number> = {};
  for (let i = 29; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    dailyChart[key] = 0;
  }
  for (const d of dailyData) {
    const key = new Date(d.date).toISOString().slice(0, 10);
    if (dailyChart[key] !== undefined) dailyChart[key] += (d.revenue || d.saleAmount);
  }

  // Per-branch today stats (for admin comparison)
  let branchComparison: { branchId: string; name: string; sales: number; expenses: number }[] = [];
  if (isAdmin && (!branchId || branchId === "all")) {
    const allBranches = await prisma.branch.findMany({ where: { isActive: true } });
    for (const b of allBranches) {
      const bSales = todayLedger.filter(l => l.branchId === b.id).reduce((s, l) => s + (l.revenue || l.saleAmount), 0);
      const bExp = todayExpenses.filter(e => e.branchId === b.id).reduce((s, e) => s + e.amount, 0);
      branchComparison.push({ branchId: b.id, name: b.name, sales: bSales, expenses: bExp });
    }
  }

  // Top receivables
  const topReceivables = customers
    .filter(c => c.balance > 0)
    .sort((a, b) => b.balance - a.balance)
    .slice(0, 5)
    .map(c => ({ name: c.name, balance: c.balance, branchId: c.branchId }));

  // Stock alerts (top items)
  const stockAlerts = lowStockItems
    .sort((a, b) => a.quantity - b.quantity)
    .slice(0, 6)
    .map(s => ({
      product: s.product.name,
      branch: s.branch.name,
      quantity: s.quantity,
      minAlert: s.minAlert,
      critical: s.quantity <= 0 || s.quantity <= s.minAlert / 2,
    }));

  // Profit calculations
  const todayGrossProfit = todayRevenue - todayCOGS;
  const todayNetProfit = todayGrossProfit - todayExpenseTotal;
  const monthGrossProfit = monthRevenue - monthCOGS;
  const monthNetProfit = monthGrossProfit - monthExpenseTotal;

  return NextResponse.json({
    todaySales,
    todayRevenue,
    todayCOGS,
    todayGrossProfit,
    todayNetProfit,
    monthSales,
    monthRevenue,
    monthCOGS,
    monthGrossProfit,
    monthNetProfit,
    todayExpenseTotal,
    monthExpenseTotal,
    totalReceivables,
    customersWithDues,
    lowStockCount: lowStockItems.length,
    criticalCount: criticalItems.length,
    totalStockValue,
    vendorDues,
    dailyChart,
    branchComparison,
    topReceivables,
    stockAlerts,
  });
}
