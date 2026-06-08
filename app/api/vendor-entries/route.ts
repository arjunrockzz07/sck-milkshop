import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { syncDailyLedger, cascadeForward, findProductByName } from "@/lib/auto-calc";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supplierId = req.nextUrl.searchParams.get("supplierId");
  const month = req.nextUrl.searchParams.get("month");
  if (!supplierId || !month) return NextResponse.json({ error: "supplierId and month required" }, { status: 400 });

  // Verify supplier belongs to user's branch
  const supplier = await prisma.supplier.findUnique({ where: { id: supplierId } });
  if (!supplier) return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
  if (user.role !== "admin" && supplier.branchId !== user.branchId) {
    return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
  }

  const start = new Date(`${month}-01`); start.setUTCHours(0, 0, 0, 0);
  const end = new Date(start); end.setUTCMonth(end.getUTCMonth() + 1);

  const entries = await prisma.vendorEntry.findMany({
    where: { supplierId, date: { gte: start, lt: end } },
    include: { product: { select: { id: true, name: true } } },
    orderBy: { date: "asc" },
  });
  const payments = await prisma.vendorPayment.findMany({ where: { supplierId, date: { gte: start, lt: end } }, orderBy: { date: "asc" } });

  const totalBilled = entries.reduce((s, e) => s + e.total, 0);
  const totalPaid = payments.reduce((s, p) => s + p.amount, 0);

  return NextResponse.json({ entries, payments, totalBilled, totalPaid, remaining: totalBilled - totalPaid });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { supplierId, date, item, count, quantity, price, note, productId } = await req.json();

  const qty = Number(quantity ?? count);
  if (!supplierId || !date || !qty || qty <= 0 || !price) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }

  // Validate supplier exists and get branchId
  const supplier = await prisma.supplier.findUnique({ where: { id: supplierId } });
  if (!supplier) return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
  if (!supplier.branchId) return NextResponse.json({ error: "Supplier has no branch" }, { status: 400 });

  // Verify supplier belongs to user's branch
  if (user.role !== "admin" && supplier.branchId !== user.branchId) {
    return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
  }

  // Resolve productId: use provided productId, or look up by item name
  const resolvedProductId = productId || (item ? await findProductByName(item) : null);

  const d = new Date(date); d.setUTCHours(0, 0, 0, 0);
  const total = qty * Number(price);

  // All in one transaction: create entry, increment balance, sync ledger
  const entry = await prisma.$transaction(async (tx) => {
    const created = await tx.vendorEntry.create({
      data: {
        supplierId,
        date: d,
        item: item || null,
        productId: resolvedProductId || null,
        quantity: qty,
        price: Number(price),
        total,
        note: note || null,
      },
    });

    await tx.supplier.update({
      where: { id: supplierId },
      data: { balance: { increment: total } },
    });

    return created;
  });

  // Sync daily ledger outside transaction (it does its own DB calls)
  if (supplier.branchId && resolvedProductId) {
    await syncDailyLedger(supplier.branchId, resolvedProductId, d);
    await cascadeForward(supplier.branchId, resolvedProductId, d);
  }

  return NextResponse.json(entry);
}

export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, type } = await req.json();
  if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });

  if (type === "payment") {
    const payment = await prisma.vendorPayment.findUnique({ where: { id } });
    if (!payment) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const sup = await prisma.supplier.findUnique({ where: { id: payment.supplierId } });
    if (user.role !== "admin" && sup?.branchId !== user.branchId) {
      return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
    }
    // Atomic: delete payment + restore supplier balance
    await prisma.$transaction([
      prisma.vendorPayment.delete({ where: { id } }),
      prisma.supplier.update({ where: { id: payment.supplierId }, data: { balance: { increment: payment.amount } } }),
    ]);
  } else {
    const entry = await prisma.vendorEntry.findUnique({ where: { id } });
    if (!entry) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const entrySup = await prisma.supplier.findUnique({ where: { id: entry.supplierId } });
    if (user.role !== "admin" && entrySup?.branchId !== user.branchId) {
      return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
    }
    // Atomic: delete entry + decrement supplier balance
    await prisma.$transaction([
      prisma.vendorEntry.delete({ where: { id } }),
      prisma.supplier.update({ where: { id: entry.supplierId }, data: { balance: { decrement: entry.total } } }),
    ]);
    // Re-sync daily ledger and cascade forward
    if (entrySup?.branchId) {
      const pid = entry.productId || (entry.item ? await findProductByName(entry.item) : null);
      if (pid) {
        await syncDailyLedger(entrySup.branchId, pid, entry.date);
        await cascadeForward(entrySup.branchId, pid, entry.date);
      }
    }
  }
  return NextResponse.json({ success: true });
}

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, type, date, item, count, quantity, price, amount, note, productId } = await req.json();
  if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });

  if (type === "payment") {
    const old = await prisma.vendorPayment.findUnique({ where: { id } });
    if (!old) return NextResponse.json({ error: "Not found" }, { status: 404 });
    // Verify supplier belongs to user's branch
    const paymentSup = await prisma.supplier.findUnique({ where: { id: old.supplierId } });
    if (user.role !== "admin" && paymentSup?.branchId !== user.branchId) {
      return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
    }
    const d = new Date(date); d.setUTCHours(0, 0, 0, 0);
    const newAmt = Number(amount);
    if (isNaN(newAmt) || newAmt <= 0) {
      return NextResponse.json({ error: "Invalid amount" }, { status: 400 });
    }
    const diff = newAmt - old.amount;
    // Atomic: update payment + adjust supplier balance
    await prisma.$transaction(async (tx) => {
      await tx.vendorPayment.update({ where: { id }, data: { date: d, amount: newAmt, note: note || null } });
      if (diff !== 0) await tx.supplier.update({ where: { id: old.supplierId }, data: { balance: { decrement: diff } } });
    });
  } else {
    const old = await prisma.vendorEntry.findUnique({ where: { id } });
    if (!old) return NextResponse.json({ error: "Not found" }, { status: 404 });
    // Verify supplier belongs to user's branch
    const entrySup = await prisma.supplier.findUnique({ where: { id: old.supplierId } });
    if (user.role !== "admin" && entrySup?.branchId !== user.branchId) {
      return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
    }
    const d = new Date(date); d.setUTCHours(0, 0, 0, 0);
    const qty = Number(quantity ?? count);
    const priceNum = Number(price);
    if (!qty || qty <= 0 || isNaN(priceNum) || priceNum <= 0) {
      return NextResponse.json({ error: "Invalid quantity or price" }, { status: 400 });
    }
    const newTotal = qty * priceNum;
    const diff = newTotal - old.total;

    const resolvedProductId = productId || (item ? await findProductByName(item) : null) || old.productId;

    // Atomic: update entry + adjust supplier balance
    await prisma.$transaction(async (tx) => {
      await tx.vendorEntry.update({
        where: { id },
        data: { date: d, item: item || null, productId: resolvedProductId, quantity: qty, price: priceNum, total: newTotal },
      });
      if (diff !== 0) {
        await tx.supplier.update({ where: { id: old.supplierId }, data: { balance: { increment: diff } } });
      }
    });

    // Re-sync ledger for old and new dates
    const sup = await prisma.supplier.findUnique({ where: { id: old.supplierId } });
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
      // If product changed, re-sync old product's ledger to remove the old entry's contribution
      if (old.productId && old.productId !== resolvedProductId) {
        await syncDailyLedger(sup.branchId, old.productId, old.date);
        await cascadeForward(sup.branchId, old.productId, old.date);
      }
    }
  }
  return NextResponse.json({ success: true });
}
