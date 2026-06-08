import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, authorizeForBranch } from "@/lib/auth";

// GET: expenses for a branch + date or month
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const branchId = req.nextUrl.searchParams.get("branchId");
  const date = req.nextUrl.searchParams.get("date");
  const month = req.nextUrl.searchParams.get("month");

  if (!branchId) return NextResponse.json({ error: "branchId required" }, { status: 400 });

  const authUser = await authorizeForBranch(branchId);
  if (!authUser) return NextResponse.json({ error: "No access to this branch" }, { status: 403 });

  // Single day
  if (date) {
    const d = new Date(date); d.setUTCHours(0, 0, 0, 0);
    const next = new Date(d); next.setUTCDate(next.getUTCDate() + 1);
    const expenses = await prisma.expense.findMany({
      where: { branchId, createdAt: { gte: d, lt: next } },
      orderBy: { createdAt: "desc" },
    });
    const total = expenses.reduce((s, e) => s + e.amount, 0);
    return NextResponse.json({ expenses, total });
  }

  // Month
  if (month) {
    const start = new Date(`${month}-01`); start.setUTCHours(0, 0, 0, 0);
    const end = new Date(start); end.setUTCMonth(end.getUTCMonth() + 1);
    const expenses = await prisma.expense.findMany({
      where: { branchId, createdAt: { gte: start, lt: end } },
      orderBy: { createdAt: "desc" },
    });
    const total = expenses.reduce((s, e) => s + e.amount, 0);
    return NextResponse.json({ expenses, total });
  }

  return NextResponse.json({ error: "date or month required" }, { status: 400 });
}

// POST: add expense
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { branchId, title, amount, category, note, date } = await req.json();
  if (!branchId || !title || !amount) return NextResponse.json({ error: "Missing fields" }, { status: 400 });

  const numAmount = Number(amount);
  if (isNaN(numAmount) || numAmount <= 0) {
    return NextResponse.json({ error: "Amount must be a positive number" }, { status: 400 });
  }

  const authUser = await authorizeForBranch(branchId);
  if (!authUser) return NextResponse.json({ error: "No access to this branch" }, { status: 403 });

  const d = date ? new Date(date) : new Date();
  d.setUTCHours(0, 0, 0, 0);

  const expense = await prisma.expense.create({
    data: { branchId, title, amount: numAmount, category: category || "shop", note: note || null, createdAt: d },
  });
  return NextResponse.json(expense);
}

// DELETE: remove expense
export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });

  // Verify expense belongs to user's branch
  const existing = await prisma.expense.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Expense not found" }, { status: 404 });
  if (existing.branchId) {
    const authUser = await authorizeForBranch(existing.branchId);
    if (!authUser) return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
  }

  await prisma.expense.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
