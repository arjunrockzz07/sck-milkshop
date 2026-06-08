import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Staff can only see their branch's customers
  const where = user.role === "admin" ? {} : { branchId: user.branchId };
  const customers = await prisma.customer.findMany({ where, orderBy: { name: "asc" } });
  return NextResponse.json(customers);
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { name, phone, address, dailyItem, dailyQty, dailyPrice, advance, branchId } = await req.json();
  if (!name) return NextResponse.json({ error: "Name required" }, { status: 400 });

  // Staff can only create customers for their own branch
  if (user.role !== "admin" && branchId && branchId !== user.branchId) {
    return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
  }

  const customer = await prisma.customer.create({
    data: { name, phone: phone || null, address: address || null, dailyItem: dailyItem || "", dailyQty: Number(dailyQty) || 1, dailyPrice: Number(dailyPrice) || 0, advance: Number(advance) || 0, branchId: branchId || null },
  });
  return NextResponse.json(customer);
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, name, phone, dailyItem, dailyQty, dailyPrice, advance, isActive } = await req.json();
  if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });

  // Verify customer belongs to user's branch
  const existing = await prisma.customer.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Customer not found" }, { status: 404 });
  if (user.role !== "admin" && existing.branchId !== user.branchId) {
    return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
  }

  // Track if dailyItem is changing (affects which product's homeDlvStock gets counted)
  const oldDailyItem = existing.dailyItem;
  const dailyItemChanging = dailyItem !== undefined && dailyItem !== oldDailyItem;

  const data: Record<string, unknown> = {};
  if (name !== undefined) data.name = name;
  if (phone !== undefined) data.phone = phone || null;
  if (dailyItem !== undefined) data.dailyItem = dailyItem;
  if (dailyQty !== undefined) data.dailyQty = Number(dailyQty);
  if (dailyPrice !== undefined) data.dailyPrice = Number(dailyPrice);
  if (advance !== undefined) data.advance = Number(advance);
  if (isActive !== undefined) data.isActive = isActive;

  const customer = await prisma.customer.update({ where: { id }, data });

  // If dailyItem changed, re-sync ledger for both old and new products
  // so homeDlvStock moves from the old product to the new one
  if (dailyItemChanging && existing.branchId) {
    const { findProductByName, syncDailyLedger, cascadeForward } = await import("@/lib/auto-calc");

    // Get all delivered dates for this customer
    const deliveredRecords = await prisma.customerDelivery.findMany({
      where: { customerId: id, delivered: true },
      select: { date: true },
      orderBy: { date: "asc" },
    });

    if (deliveredRecords.length > 0) {
      const earliestDate = deliveredRecords[0].date;

      // Re-sync old product (remove homeDlvStock from it)
      if (oldDailyItem) {
        const oldProductId = await findProductByName(oldDailyItem);
        if (oldProductId) {
          await syncDailyLedger(existing.branchId, oldProductId, earliestDate);
          await cascadeForward(existing.branchId, oldProductId, earliestDate);
        }
      }

      // Re-sync new product (add homeDlvStock to it)
      if (dailyItem) {
        const newProductId = await findProductByName(dailyItem);
        if (newProductId) {
          await syncDailyLedger(existing.branchId, newProductId, earliestDate);
          await cascadeForward(existing.branchId, newProductId, earliestDate);
        }
      }
    }
  }

  return NextResponse.json(customer);
}

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });

  // Verify customer belongs to user's branch
  const existing = await prisma.customer.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Customer not found" }, { status: 404 });
  if (user.role !== "admin" && existing.branchId !== user.branchId) {
    return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
  }

  // Collect delivery dates before deleting, so we can re-sync the ledger
  const deliveredRecords = await prisma.customerDelivery.findMany({
    where: { customerId: id, delivered: true },
    select: { date: true },
  });
  const branchId = existing.branchId;
  const dailyItem = existing.dailyItem;

  await prisma.customerPayment.deleteMany({ where: { customerId: id } });
  await prisma.customerDelivery.deleteMany({ where: { customerId: id } });
  await prisma.delivery.deleteMany({ where: { customerId: id } });
  await prisma.ledgerEntry.deleteMany({ where: { customerId: id } });
  // Nullify customer reference on sales (credit balance already tracked on customer, no reversal needed since customer is being deleted)
  await prisma.sale.updateMany({ where: { customerId: id }, data: { customerId: null, isCredit: false } });
  await prisma.customer.delete({ where: { id } });

  // Re-sync daily ledger for affected dates to remove the deleted customer's homeDlvStock
  if (branchId && dailyItem && deliveredRecords.length > 0) {
    const { findProductByName, syncDailyLedger, cascadeForward } = await import("@/lib/auto-calc");
    const productId = await findProductByName(dailyItem);
    if (productId) {
      // Get unique dates sorted ascending
      const uniqueDates = [...new Set(deliveredRecords.map((r) => r.date.toISOString().slice(0, 10)))]
        .sort()
        .map((ds) => { const dt = new Date(ds); dt.setUTCHours(0, 0, 0, 0); return dt; });

      if (uniqueDates.length > 0) {
        // Sync the earliest affected date and cascade forward
        await syncDailyLedger(branchId, productId, uniqueDates[0]);
        await cascadeForward(branchId, productId, uniqueDates[0]);
      }
    }
  }

  return NextResponse.json({ success: true });
}
