import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, authorizeForBranch } from "@/lib/auth";
import { syncDailyLedger, cascadeForward } from "@/lib/auto-calc";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const branchId = searchParams.get("branchId");
  const productId = searchParams.get("productId");
  const dateParam = searchParams.get("date");
  const monthParam = searchParams.get("month");

  // Month mode: return ALL entries for a branch for the entire month
  if (branchId && monthParam && !dateParam && !productId) {
    const authUser = await authorizeForBranch(branchId);
    if (!authUser) return NextResponse.json({ error: "No access" }, { status: 403 });
    const start = new Date(`${monthParam}-01`); start.setUTCHours(0, 0, 0, 0);
    const end = new Date(start); end.setUTCMonth(end.getUTCMonth() + 1);
    const entries = await prisma.dailyLedger.findMany({
      where: { branchId, date: { gte: start, lt: end } },
      orderBy: { date: "asc" },
    });
    return NextResponse.json({ entries });
  }

  // Bulk mode: ALL products for this branch+date
  if (branchId && !productId && dateParam) {
    const authUser = await authorizeForBranch(branchId);
    if (!authUser) return NextResponse.json({ error: "No access" }, { status: 403 });
    const targetDate = new Date(dateParam);
    targetDate.setUTCHours(0, 0, 0, 0);
    const entries = await prisma.dailyLedger.findMany({
      where: { branchId, date: targetDate },
      include: { product: true },
      orderBy: { product: { name: "asc" } },
    });
    return NextResponse.json({ entries });
  }

  if (!branchId || !productId) {
    return NextResponse.json({ error: "Missing branchId or productId" }, { status: 400 });
  }

  const authUser = await authorizeForBranch(branchId);
  if (!authUser) return NextResponse.json({ error: "No access" }, { status: 403 });

  const targetDate = dateParam ? new Date(dateParam) : new Date();
  targetDate.setUTCHours(0, 0, 0, 0);

  try {
    const todayLedger = await prisma.dailyLedger.findFirst({
      where: { branchId, productId, date: targetDate },
    });
    if (todayLedger) return NextResponse.json({ ledger: todayLedger });

    const lastLedger = await prisma.dailyLedger.findFirst({
      where: { branchId, productId, date: { lt: targetDate } },
      orderBy: { date: "desc" },
    });
    return NextResponse.json({ ledger: null, previousClosingStock: lastLedger?.closingStock ?? 0 });
  } catch (error) {
    console.error("Daily Ledger GET Error:", error);
    return NextResponse.json({ error: "Failed to fetch ledger" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const { branchId, productId, date, personalUse, damagedStock, usedForProduction, purchasedStock, soldStock, note, cashGiven, onlineGiven } = body;

    // Special case: save cashGiven/onlineGiven across all entries for this branch+date
    if (branchId && date && (cashGiven !== undefined || onlineGiven !== undefined) && !productId) {
      const dlUser = await authorizeForBranch(branchId);
      if (!dlUser) return NextResponse.json({ error: "No access" }, { status: 403 });
      const targetDate = new Date(date);
      targetDate.setUTCHours(0, 0, 0, 0);
      const cashVal = cashGiven !== undefined ? Number(cashGiven) || 0 : undefined;
      const onlineVal = onlineGiven !== undefined ? Number(onlineGiven) || 0 : undefined;

      // Check if any entries exist for this date
      const existing = await prisma.dailyLedger.findMany({
        where: { branchId, date: targetDate },
      });

      if (existing.length > 0) {
        // Update all existing entries
        const data: Record<string, number> = {};
        if (cashVal !== undefined) data.cashGiven = cashVal;
        if (onlineVal !== undefined) data.onlineGiven = onlineVal;
        await prisma.dailyLedger.updateMany({
          where: { branchId, date: targetDate },
          data,
        });
      } else {
        // No entries yet — create a stub on the first active product
        const firstProduct = await prisma.product.findFirst({ where: { isActive: true }, orderBy: { name: "asc" } });
        if (firstProduct) {
          await prisma.dailyLedger.create({
            data: {
              date: targetDate,
              branchId,
              productId: firstProduct.id,
              cashGiven: cashVal ?? 0,
              onlineGiven: onlineVal ?? 0,
            },
          });
        }
      }
      return NextResponse.json({ success: true });
    }

    if (!branchId || !productId || !date) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const dlUser = await authorizeForBranch(branchId);
    if (!dlUser) return NextResponse.json({ error: "No access" }, { status: 403 });

    const targetDate = new Date(date);
    targetDate.setUTCHours(0, 0, 0, 0);

    const numericInputs: Array<[string, unknown]> = [
      ["personalUse", personalUse],
      ["damagedStock", damagedStock],
      ["usedForProduction", usedForProduction],
      ["purchasedStock", purchasedStock],
      ["soldStock", soldStock],
      ["cashGiven", cashGiven],
      ["onlineGiven", onlineGiven],
    ];
    for (const [field, value] of numericInputs) {
      if (value === undefined || value === null || value === "") continue;
      const n = Number(value);
      if (!Number.isFinite(n) || n < 0) {
        return NextResponse.json({ error: `${field} must be a non-negative number` }, { status: 400 });
      }
    }

    const dayStart = new Date(targetDate);
    const dayEnd = new Date(targetDate);
    dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);

    if (soldStock !== undefined) {
      // Only block if the user is actually trying to CHANGE soldStock from what's in the DB
      const existingCheck = await prisma.dailyLedger.findFirst({
        where: { date: targetDate, branchId, productId },
        select: { soldStock: true },
      });
      const currentSold = existingCheck?.soldStock ?? 0;
      if (Number(soldStock) !== currentSold) {
        const salesCount = await prisma.sale.count({
          where: {
            branchId,
            createdAt: { gte: dayStart, lt: dayEnd },
            items: { some: { productId } },
          },
        });
        if (salesCount > 0) {
          return NextResponse.json(
            { error: "soldStock is transaction-driven for this date. Please edit sales records instead." },
            { status: 400 }
          );
        }
      }
    }

    if (purchasedStock !== undefined) {
      // Only block if the user is actually trying to CHANGE purchasedStock from what's in the DB
      const existingCheck = await prisma.dailyLedger.findFirst({
        where: { date: targetDate, branchId, productId },
        select: { purchasedStock: true },
      });
      const currentPurchased = existingCheck?.purchasedStock ?? 0;
      if (Number(purchasedStock) !== currentPurchased) {
        const suppliers = await prisma.supplier.findMany({
          where: { branchId },
          select: { id: true },
        });
        const supplierIds = suppliers.map((s) => s.id);
        const product = await prisma.product.findUnique({ where: { id: productId }, select: { name: true } });

        const vendorCount = supplierIds.length
          ? await prisma.vendorEntry.count({
              where: {
                supplierId: { in: supplierIds },
                date: targetDate,
                OR: [{ productId }, ...(product ? [{ item: product.name }] : [])],
              },
            })
          : 0;

        if (vendorCount > 0) {
          return NextResponse.json(
            { error: "purchasedStock is transaction-driven for this date. Please edit vendor entries instead." },
            { status: 400 }
          );
        }
      }
    }

    // Keep day-level cash/online values consistent across all product rows.
    const dayLevelEntry = await prisma.dailyLedger.findFirst({
      where: { date: targetDate, branchId },
      select: { cashGiven: true, onlineGiven: true },
    });

    // Update only manual fields on the existing ledger (or create a stub)
    const existing = await prisma.dailyLedger.findFirst({
      where: { date: targetDate, branchId, productId },
    });

    if (existing) {
      await prisma.dailyLedger.update({
        where: { id: existing.id },
        data: {
          personalUse: personalUse !== undefined ? Number(personalUse) : existing.personalUse,
          damagedStock: damagedStock !== undefined ? Number(damagedStock) : existing.damagedStock,
          usedForProduction: usedForProduction !== undefined ? Number(usedForProduction) : existing.usedForProduction,
          purchasedStock: purchasedStock !== undefined ? Number(purchasedStock) : existing.purchasedStock,
          soldStock: soldStock !== undefined ? Number(soldStock) : existing.soldStock,
          note: note !== undefined ? (note || null) : existing.note,
        },
      });
    } else {
      // Create a minimal entry so syncDailyLedger can pick up manual fields
      await prisma.dailyLedger.create({
        data: {
          date: targetDate,
          branchId,
          productId,
          personalUse: Number(personalUse) || 0,
          damagedStock: Number(damagedStock) || 0,
          usedForProduction: Number(usedForProduction) || 0,
          purchasedStock: Number(purchasedStock) || 0,
          soldStock: Number(soldStock) || 0,
          cashGiven: dayLevelEntry?.cashGiven ?? 0,
          onlineGiven: dayLevelEntry?.onlineGiven ?? 0,
          note: note || null,
        },
      });
    }

    // Recompute everything via the auto-calc engine
    const ledger = await syncDailyLedger(branchId, productId, targetDate);

    // Cascade forward to update all future entries
    await cascadeForward(branchId, productId, targetDate);

    // If milk production changed, re-sync next day's homemade curd +NEW.
    if (usedForProduction !== undefined) {
      const currentProduct = await prisma.product.findUnique({
        where: { id: productId },
        select: { name: true, category: true },
      });
      const isMilkProduct =
        currentProduct?.category === "milk" &&
        (currentProduct?.name || "").toLowerCase().includes("milk");

      if (isMilkProduct) {
        const homemadeCurd = await prisma.product.findFirst({
          where: {
            isActive: true,
            name: { contains: "curd", mode: "insensitive" },
            AND: [
              {
                OR: [
                  { name: { contains: "homemade", mode: "insensitive" } },
                  { name: { contains: "home made", mode: "insensitive" } },
                ],
              },
            ],
          },
          select: { id: true },
        });

        if (homemadeCurd) {
          const nextDate = new Date(targetDate);
          nextDate.setUTCDate(nextDate.getUTCDate() + 1);
          await syncDailyLedger(branchId, homemadeCurd.id, nextDate);
          await cascadeForward(branchId, homemadeCurd.id, nextDate);
        }
      }
    }

    return NextResponse.json(ledger);
  } catch (error) {
    console.error("Daily Ledger POST Error:", error);
    return NextResponse.json({ error: "Failed to save ledger" }, { status: 500 });
  }
}
