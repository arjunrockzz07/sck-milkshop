import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, authorizeForBranch } from "@/lib/auth";
import { syncDailyLedger, cascadeForward } from "@/lib/auto-calc";

function getMonthRange(month: string) {
  const start = new Date(`${month}-01`);
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  return { start, end };
}

function getDayRange(date: string) {
  const start = new Date(date);
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  return { start, end };
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { branchId, month, date } = await req.json();
  if (!branchId || (!month && !date)) {
    return NextResponse.json({ error: "branchId and month or date required" }, { status: 400 });
  }

  let branchIds: string[] = [];
  if (branchId === "all") {
    if (user.role !== "admin") {
      return NextResponse.json({ error: "Only admin can recalculate all branches" }, { status: 403 });
    }
    const branches = await prisma.branch.findMany({ where: { isActive: true }, select: { id: true } });
    branchIds = branches.map((b) => b.id);
  } else {
    const authUser = await authorizeForBranch(branchId);
    if (!authUser) return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
    branchIds = [branchId];
  }

  const { start, end } = date ? getDayRange(date) : getMonthRange(month);
  const products = await prisma.product.findMany({ where: { isActive: true }, select: { id: true } });

  let synced = 0;
  let cascaded = 0;
  const errors: string[] = [];

  for (const bid of branchIds) {
    for (const p of products) {
      const pid = p.id;
      try {
        // Recompute each day in month from source data.
        const d = new Date(start);
        while (d < end) {
          await syncDailyLedger(bid, pid, d);
          synced++;
          d.setUTCDate(d.getUTCDate() + 1);
        }

        // Propagate corrected closing stock into any future dates beyond the range.
        const lastDay = new Date(end);
        lastDay.setUTCDate(lastDay.getUTCDate() - 1);
        await cascadeForward(bid, pid, lastDay);
        cascaded++;
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        errors.push(`${bid}:${pid} -> ${msg}`);
      }
    }
  }

  return NextResponse.json({
    success: errors.length === 0,
    branchIds,
    month: month || null,
    date: date || null,
    synced,
    cascaded,
    errorCount: errors.length,
    errors: errors.slice(0, 20),
  });
}
