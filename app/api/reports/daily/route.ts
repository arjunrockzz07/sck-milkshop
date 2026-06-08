import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, authorizeForBranch } from "@/lib/auth";
import { generateCSV } from "@/lib/csv-generator";

// GET /api/reports/daily?branchId=xxx&date=2026-04-04
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const branchId = req.nextUrl.searchParams.get("branchId");
  const date = req.nextUrl.searchParams.get("date");
  const format = req.nextUrl.searchParams.get("format");

  if (!branchId || !date) {
    return NextResponse.json({ error: "branchId and date required" }, { status: 400 });
  }

  let branchIds: string[];
  if (branchId === "all") {
    if (user.role !== "admin") {
      return NextResponse.json({ error: "No access to all branches" }, { status: 403 });
    }
    const branches = await prisma.branch.findMany({ select: { id: true } });
    branchIds = branches.map((b) => b.id);
  } else {
    const authUser = await authorizeForBranch(branchId);
    if (!authUser) return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
    branchIds = [branchId];
  }

  const d = new Date(date);
  d.setUTCHours(0, 0, 0, 0);
  const nextDay = new Date(d);
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);

  // Aggregate DailyLedger entries for this branch+date
  const ledgerEntries = await prisma.dailyLedger.findMany({
    where: { branchId: { in: branchIds }, date: { gte: d, lt: nextDay } },
    include: { product: { select: { id: true, name: true, unit: true } } },
    orderBy: { product: { name: "asc" } },
  });

  const totalRevenue = ledgerEntries.reduce((s, l) => s + l.revenue, 0);
  const totalCOGS = ledgerEntries.reduce((s, l) => s + l.costOfGoodsSold, 0);

  // Get expenses for this branch+date
  const expenses = await prisma.expense.findMany({
    where: { branchId: { in: branchIds }, createdAt: { gte: d, lt: nextDay } },
    orderBy: { createdAt: "desc" },
  });
  const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);

  const grossProfit = totalRevenue - totalCOGS;
  const netProfit = grossProfit - totalExpenses;

  const products = ledgerEntries.map((l) => ({
    productId: l.productId,
    productName: l.product.name,
    unit: l.product.unit,
    openingStock: l.openingStock,
    purchasedStock: l.purchasedStock,
    soldStock: l.soldStock,
    homeDlvStock: l.homeDlvStock,
    closingStock: l.closingStock,
    revenue: l.revenue,
    costOfGoodsSold: l.costOfGoodsSold,
    profit: l.revenue - l.costOfGoodsSold,
  }));

  if (format === "csv") {
    const headers = [
      "Product", "Unit", "Opening", "Purchased", "Sold", "Home Dlv",
      "Closing", "Revenue", "COGS", "Profit",
    ];
    const rows = products.map((p) => [
      p.productName, p.unit, p.openingStock, p.purchasedStock, p.soldStock,
      p.homeDlvStock, p.closingStock, p.revenue, p.costOfGoodsSold, p.profit,
    ]);
    // Add summary row
    rows.push(["TOTAL", "", "", "", "", "", "", totalRevenue, totalCOGS, grossProfit]);
    rows.push(["Expenses", "", "", "", "", "", "", totalExpenses, "", ""]);
    rows.push(["Net Profit", "", "", "", "", "", "", netProfit, "", ""]);

    const csv = generateCSV(headers, rows);
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="daily-report-${branchId}-${date}.csv"`,
      },
    });
  }

  return NextResponse.json({
    date,
    branchId,
    branchIds,
    products,
    totalRevenue,
    totalCOGS,
    grossProfit,
    totalExpenses,
    netProfit,
    expenses,
  });
}
