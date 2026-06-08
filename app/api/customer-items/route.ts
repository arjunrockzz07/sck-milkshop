import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

// GET: list extra items for a customer
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const customerId = req.nextUrl.searchParams.get("customerId");
  if (!customerId) return NextResponse.json({ error: "customerId required" }, { status: 400 });

  const customer = await prisma.customer.findUnique({ where: { id: customerId } });
  if (!customer) return NextResponse.json({ error: "Customer not found" }, { status: 404 });
  if (user.role !== "admin" && customer.branchId !== user.branchId) {
    return NextResponse.json({ error: "No access" }, { status: 403 });
  }

  const items = await prisma.customerItem.findMany({
    where: { customerId },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json(items);
}

// POST: add an extra daily item to a customer
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { customerId, item, qty, price } = await req.json();
  if (!customerId || !item) return NextResponse.json({ error: "customerId and item required" }, { status: 400 });

  const customer = await prisma.customer.findUnique({ where: { id: customerId } });
  if (!customer) return NextResponse.json({ error: "Customer not found" }, { status: 404 });
  if (user.role !== "admin" && customer.branchId !== user.branchId) {
    return NextResponse.json({ error: "No access" }, { status: 403 });
  }

  const created = await prisma.customerItem.create({
    data: {
      customerId,
      item,
      qty: Number(qty) || 1,
      price: Number(price) || 0,
    },
  });

  return NextResponse.json(created);
}

// PATCH: update an extra item (qty, price, or toggle active)
export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, item, qty, price, isActive } = await req.json();
  if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });

  const existing = await prisma.customerItem.findUnique({
    where: { id },
    include: { customer: { select: { branchId: true } } },
  });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (user.role !== "admin" && existing.customer.branchId !== user.branchId) {
    return NextResponse.json({ error: "No access" }, { status: 403 });
  }

  const data: Record<string, unknown> = {};
  if (item !== undefined) data.item = item;
  if (qty !== undefined) data.qty = Number(qty);
  if (price !== undefined) data.price = Number(price);
  if (isActive !== undefined) data.isActive = isActive;

  const updated = await prisma.customerItem.update({ where: { id }, data });
  return NextResponse.json(updated);
}

// DELETE: remove an extra item
export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });

  const existing = await prisma.customerItem.findUnique({
    where: { id },
    include: { customer: { select: { branchId: true } } },
  });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (user.role !== "admin" && existing.customer.branchId !== user.branchId) {
    return NextResponse.json({ error: "No access" }, { status: 403 });
  }

  await prisma.customerItem.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
