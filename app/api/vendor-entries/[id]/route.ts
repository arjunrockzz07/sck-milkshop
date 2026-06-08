import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { syncDailyLedger, cascadeForward, findProductByName } from "@/lib/auto-calc";

// PUT: Edit a single vendor entry by ID
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const { date, item, quantity, price, note, productId } = await req.json();

  const old = await prisma.vendorEntry.findUnique({ where: { id } });
  if (!old) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Verify supplier belongs to user's branch
  const sup = await prisma.supplier.findUnique({ where: { id: old.supplierId } });
  if (user.role !== "admin" && sup?.branchId !== user.branchId) {
    return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
  }

  const qty = Number(quantity);
  if (!qty || qty <= 0 || !price) {
    return NextResponse.json({ error: "Invalid quantity or price" }, { status: 400 });
  }

  const d = new Date(date); d.setUTCHours(0, 0, 0, 0);
  const newTotal = qty * Number(price);
  const diff = newTotal - old.total;

  const resolvedProductId = productId || old.productId;

  // Update entry and adjust supplier balance in transaction
  await prisma.$transaction(async (tx) => {
    await tx.vendorEntry.update({
      where: { id },
      data: {
        date: d,
        item: item || null,
        productId: resolvedProductId,
        quantity: qty,
        price: Number(price),
        total: newTotal,
        note: note !== undefined ? (note || null) : old.note,
      },
    });

    if (diff !== 0) {
      await tx.supplier.update({
        where: { id: old.supplierId },
        data: { balance: { increment: diff } },
      });
    }
  });

  // Re-sync ledger and cascade forward
  if (sup?.branchId && resolvedProductId) {
    await syncDailyLedger(sup.branchId, resolvedProductId, d);
    await cascadeForward(sup.branchId, resolvedProductId, d);
    // If date changed, also re-sync old date
    if (old.date.getTime() !== d.getTime()) {
      const oldPid = old.productId || (old.item ? await findProductByName(old.item) : null);
      if (oldPid) {
        await syncDailyLedger(sup.branchId, oldPid, old.date);
        await cascadeForward(sup.branchId, oldPid, old.date);
      }
    }
  }

  return NextResponse.json({ success: true });
}

// DELETE: Delete a single vendor entry by ID, reverse stock and balance
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  const entry = await prisma.vendorEntry.findUnique({ where: { id } });
  if (!entry) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Verify supplier belongs to user's branch
  const entrySup = await prisma.supplier.findUnique({ where: { id: entry.supplierId } });
  if (user.role !== "admin" && entrySup?.branchId !== user.branchId) {
    return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
  }

  // Delete entry and reverse supplier balance in transaction
  await prisma.$transaction(async (tx) => {
    await tx.vendorEntry.delete({ where: { id } });
    await tx.supplier.update({
      where: { id: entry.supplierId },
      data: { balance: { decrement: entry.total } },
    });
  });

  // Re-sync ledger and cascade forward
  if (entrySup?.branchId) {
    const pid = entry.productId || (entry.item ? await findProductByName(entry.item) : null);
    if (pid) {
      await syncDailyLedger(entrySup.branchId, pid, entry.date);
      await cascadeForward(entrySup.branchId, pid, entry.date);
    }
  }

  return NextResponse.json({ success: true });
}
