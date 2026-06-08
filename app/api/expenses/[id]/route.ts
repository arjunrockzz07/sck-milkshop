import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, authorizeForBranch } from "@/lib/auth";

// PUT: Update an expense
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const existing = await prisma.expense.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Expense not found" }, { status: 404 });

  // Verify branch access
  if (existing.branchId) {
    const authUser = await authorizeForBranch(existing.branchId);
    if (!authUser) return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
  }

  const { title, amount, category, note, isPaid, dueDate, date } = await req.json();

  if (amount !== undefined) {
    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      return NextResponse.json({ error: "Amount must be a positive number" }, { status: 400 });
    }
  }

  const updated = await prisma.expense.update({
    where: { id },
    data: {
      ...(title !== undefined && { title }),
      ...(amount !== undefined && { amount: Number(amount) }),
      ...(category !== undefined && { category }),
      ...(note !== undefined && { note: note || null }),
      ...(isPaid !== undefined && { isPaid }),
      ...(date !== undefined && {
        createdAt: (() => {
          const d = new Date(date);
          d.setUTCHours(0, 0, 0, 0);
          return d;
        })(),
      }),
      ...(dueDate !== undefined && { dueDate: dueDate ? new Date(dueDate) : null }),
    },
  });

  return NextResponse.json(updated);
}

// DELETE: Remove an expense
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const existing = await prisma.expense.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Expense not found" }, { status: 404 });

  // Verify branch access
  if (existing.branchId) {
    const authUser = await authorizeForBranch(existing.branchId);
    if (!authUser) return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
  }

  await prisma.expense.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
