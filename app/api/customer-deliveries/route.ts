import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, authorizeForBranch } from "@/lib/auth";
import { syncDailyLedger, cascadeForward, findProductByName } from "@/lib/auto-calc";

// Helper: get all daily items for a customer (primary + extras from CustomerItem)
async function getCustomerItems(customerId: string, customer: { dailyItem: string; dailyQty: number; dailyPrice: number }) {
  const items: { item: string; qty: number; price: number }[] = [];

  // Primary item
  if (customer.dailyItem) {
    items.push({ item: customer.dailyItem, qty: customer.dailyQty, price: customer.dailyPrice });
  }

  // Extra items from CustomerItem table
  const extras = await prisma.customerItem.findMany({
    where: { customerId, isActive: true },
  });
  for (const e of extras) {
    items.push({ item: e.item, qty: e.qty, price: e.price });
  }

  return items;
}

// GET: fetch delivery calendar for a customer for a month, OR daily totals for a branch
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const branchId = req.nextUrl.searchParams.get("branchId");
  const dateParam = req.nextUrl.searchParams.get("date");

  // Branch + date mode: get total home deliveries for a single day across all branch customers
  if (branchId && dateParam) {
    const authUser = await authorizeForBranch(branchId);
    if (!authUser) return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
    const d = new Date(dateParam);
    d.setUTCHours(0, 0, 0, 0);
    const nextDay = new Date(d);
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);

    const branchCustomers = await prisma.customer.findMany({ where: { branchId }, select: { id: true } });
    const customerIds = branchCustomers.map(c => c.id);

    const deliveries = await prisma.customerDelivery.findMany({
      where: { customerId: { in: customerIds }, date: { gte: d, lt: nextDay }, delivered: true },
    });

    const totalQty = deliveries.reduce((s, dl) => s + dl.qty, 0);
    const totalAmount = deliveries.reduce((s, dl) => s + (dl.qty * dl.price), 0);

    return NextResponse.json({ totalQty, totalAmount, count: deliveries.length });
  }

  // Customer + month mode: return monthly calendar data with delivery status per day
  const customerId = req.nextUrl.searchParams.get("customerId");
  const month = req.nextUrl.searchParams.get("month"); // "2026-04"
  if (!customerId || !month) return NextResponse.json({ error: "customerId and month required" }, { status: 400 });

  const customer = await prisma.customer.findUnique({ where: { id: customerId } });
  if (!customer) return NextResponse.json({ error: "Customer not found" }, { status: 404 });
  if (user.role !== "admin" && customer.branchId !== user.branchId) {
    return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
  }

  const start = new Date(`${month}-01`);
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);

  const days = await prisma.customerDelivery.findMany({
    where: { customerId, date: { gte: start, lt: end } },
    orderBy: [{ date: "asc" }, { item: "asc" }],
  });

  const delivered = days.filter(d => d.delivered);
  const totalDelivered = delivered.reduce((s, d) => s + d.qty, 0);
  const totalAmount = delivered.reduce((s, d) => s + (d.qty * d.price), 0);

  // Get customer's extra items for display
  const customerItems = await prisma.customerItem.findMany({
    where: { customerId, isActive: true },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({
    days,
    totalDelivered,
    totalAmount,
    balance: customer?.balance ?? 0,
    advance: customer?.advance || 0,
    remaining: customer?.balance ?? 0,
    customerItems,
  });
}


// POST: toggle delivery for a date OR add an ad-hoc item
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { customerId, date, delivered, item: adHocItem, qty: adHocQty, price: adHocPrice } = body;
  if (!customerId || !date) return NextResponse.json({ error: "Missing fields" }, { status: 400 });

  const d = new Date(date); d.setUTCHours(0, 0, 0, 0);
  const customer = await prisma.customer.findUnique({ where: { id: customerId } });
  if (!customer) return NextResponse.json({ error: "Customer not found" }, { status: 404 });

  if (user.role !== "admin" && customer.branchId !== user.branchId) {
    return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
  }

  // MODE 1: Ad-hoc item addition (one-off item for a specific day)
  if (adHocItem) {
    const qty = Number(adHocQty) || 1;
    const price = Number(adHocPrice) || 0;
    const amount = qty * price;

    const entry = await prisma.customerDelivery.upsert({
      where: { date_customerId_item: { date: d, customerId, item: adHocItem } },
      update: { delivered: true, qty, price },
      create: { date: d, customerId, delivered: true, item: adHocItem, qty, price },
    });

    // Increment balance
    await prisma.customer.update({
      where: { id: customerId },
      data: { balance: { increment: amount } },
    });

    // Sync ledger for this product
    if (customer.branchId) {
      const productId = await findProductByName(adHocItem);
      if (productId) {
        await syncDailyLedger(customer.branchId, productId, d);
        await cascadeForward(customer.branchId, productId, d);
      }
    }

    return NextResponse.json(entry);
  }

  // MODE 2: Toggle all daily items for a date (calendar toggle)
  const isDelivered = delivered !== false;
  const allItems = await getCustomerItems(customerId, customer);

  // If customer has no items configured, use legacy single-item behavior
  if (allItems.length === 0) {
    return NextResponse.json({ error: "No items configured for this customer" }, { status: 400 });
  }

  const results = [];
  let totalBalanceChange = 0;
  const productIdsToSync = new Set<string>();

  for (const ci of allItems) {
    const existing = await prisma.customerDelivery.findUnique({
      where: { date_customerId_item: { date: d, customerId, item: ci.item } },
    });

    if (isDelivered) {
      const wasDelivered = existing?.delivered === true;
      const entry = await prisma.customerDelivery.upsert({
        where: { date_customerId_item: { date: d, customerId, item: ci.item } },
        update: wasDelivered
          ? { delivered: true }
          : { delivered: true, qty: ci.qty, price: ci.price },
        create: { date: d, customerId, delivered: true, item: ci.item, qty: ci.qty, price: ci.price },
      });
      results.push(entry);

      if (!wasDelivered) {
        totalBalanceChange += ci.qty * ci.price;
      }

      // Track product for ledger sync
      const pid = await findProductByName(ci.item);
      if (pid) productIdsToSync.add(pid);
    } else {
      // Undeliver
      const entry = await prisma.customerDelivery.upsert({
        where: { date_customerId_item: { date: d, customerId, item: ci.item } },
        update: { delivered: false },
        create: { date: d, customerId, delivered: false, item: ci.item, qty: ci.qty, price: ci.price },
      });
      results.push(entry);

      if (existing?.delivered === true) {
        totalBalanceChange -= existing.qty * existing.price;
      }

      const pid = await findProductByName(ci.item);
      if (pid) productIdsToSync.add(pid);
    }
  }

  // Update balance in one shot
  if (totalBalanceChange !== 0) {
    await prisma.customer.update({
      where: { id: customerId },
      data: { balance: { increment: totalBalanceChange } },
    });
  }

  // Sync ledger for all affected products
  if (customer.branchId) {
    for (const pid of productIdsToSync) {
      await syncDailyLedger(customer.branchId, pid, d);
      await cascadeForward(customer.branchId, pid, d);
    }
  }

  return NextResponse.json(results);
}

// DELETE: remove delivery entries for a date (all items or specific item)
export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { customerId, date, item } = await req.json();
  if (!customerId || !date) return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  const d = new Date(date); d.setUTCHours(0, 0, 0, 0);

  const customer = await prisma.customer.findUnique({ where: { id: customerId } });
  if (!customer) return NextResponse.json({ error: "Customer not found" }, { status: 404 });
  if (user.role !== "admin" && customer.branchId !== user.branchId) {
    return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
  }

  // Find entries to delete (specific item or all for this date)
  const where = item
    ? { customerId, date: d, item }
    : { customerId, date: d };

  const existing = await prisma.customerDelivery.findMany({ where });

  // Calculate balance reversal for delivered items
  const deliveredEntries = existing.filter(e => e.delivered);
  const totalToReverse = deliveredEntries.reduce((s, e) => s + (e.qty * e.price), 0);

  await prisma.$transaction(async (tx) => {
    if (totalToReverse > 0) {
      await tx.customer.update({
        where: { id: customerId },
        data: { balance: { decrement: totalToReverse } },
      });
    }
    await tx.customerDelivery.deleteMany({ where });
  });

  // Re-sync daily ledger for all affected products
  if (customer.branchId) {
    const itemNames = new Set(deliveredEntries.map(e => e.item).filter(Boolean));
    // Also add the customer's dailyItem for legacy records without item field
    if (customer.dailyItem) itemNames.add(customer.dailyItem);
    for (const itemName of itemNames) {
      const productId = await findProductByName(itemName as string);
      if (productId) {
        await syncDailyLedger(customer.branchId, productId, d);
        await cascadeForward(customer.branchId, productId, d);
      }
    }
  }

  return NextResponse.json({ success: true });
}
