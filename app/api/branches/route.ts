import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") return NextResponse.json({ error: "Admin only" }, { status: 401 });

  const { name, address, phone, shopName, email, cloneFromBranchId } = await req.json();
  if (!name) return NextResponse.json({ error: "Name required" }, { status: 400 });

  const branch = await prisma.$transaction(async (tx) => {
    const createdBranch = await tx.branch.create({
      data: { name, address: address || "", phone: phone || "", shopName: shopName || name, email: email || "" },
    });

    // Find source branch to clone pricing from (explicit param > first active branch)
    let sourceBranchId = cloneFromBranchId || null;
    if (!sourceBranchId) {
      const firstBranch = await tx.branch.findFirst({
        where: { isActive: true, id: { not: createdBranch.id } },
        orderBy: { createdAt: "asc" },
      });
      sourceBranchId = firstBranch?.id || null;
    }

    // Load source branch products for pricing reference
    const sourceBranchProducts = sourceBranchId
      ? await tx.branchProduct.findMany({ where: { branchId: sourceBranchId } })
      : [];
    const sourcePriceMap = new Map(sourceBranchProducts.map(bp => [bp.productId, bp]));

    const products = await tx.product.findMany({ where: { isActive: true } });
    if (products.length > 0) {
      await tx.stock.createMany({
        data: products.map((p) => ({
          branchId: createdBranch.id,
          productId: p.id,
          quantity: 0,
          minAlert: 3,
        })),
        skipDuplicates: true,
      });

      await tx.branchProduct.createMany({
        data: products.map((p) => {
          const source = sourcePriceMap.get(p.id);
          return {
            branchId: createdBranch.id,
            productId: p.id,
            isEnabled: source?.isEnabled ?? true,
            sellPrice: source?.sellPrice ?? p.price,
            costPrice: source?.costPrice ?? p.costPrice,
          };
        }),
        skipDuplicates: true,
      });
    }

    return createdBranch;
  });

  return NextResponse.json(branch);
}

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") return NextResponse.json({ error: "Admin only" }, { status: 401 });

  const { id, name, address, phone, isActive, shopName, email, logo } = await req.json();
  if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });

  const data: Record<string, unknown> = {};
  if (name !== undefined) data.name = name;
  if (address !== undefined) data.address = address;
  if (phone !== undefined) data.phone = phone;
  if (isActive !== undefined) data.isActive = isActive;
  if (shopName !== undefined) data.shopName = shopName;
  if (email !== undefined) data.email = email;
  if (logo !== undefined) data.logo = logo;

  const branch = await prisma.branch.update({ where: { id }, data });
  return NextResponse.json(branch);
}

export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") return NextResponse.json({ error: "Admin only" }, { status: 401 });

  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });

  // Check if it's the main branch
  const branch = await prisma.branch.findUnique({ where: { id } });
  if (branch?.isMain) return NextResponse.json({ error: "Cannot delete main branch" }, { status: 400 });

  await prisma.$transaction(async (tx) => {
    await tx.saleItem.deleteMany({ where: { sale: { branchId: id } } });
    await tx.sale.deleteMany({ where: { branchId: id } });
    await tx.delivery.deleteMany({ where: { branchId: id } });
    await tx.customerDelivery.deleteMany({ where: { customer: { branchId: id } } });
    await tx.customerPayment.deleteMany({ where: { customer: { branchId: id } } });
    await tx.ledgerEntry.deleteMany({ where: { customer: { branchId: id } } });
    await tx.customer.deleteMany({ where: { branchId: id } });
    await tx.vendorPayment.deleteMany({ where: { supplier: { branchId: id } } });
    await tx.vendorEntry.deleteMany({ where: { supplier: { branchId: id } } });
    await tx.ledgerEntry.deleteMany({ where: { supplier: { branchId: id } } });
    await tx.supplier.deleteMany({ where: { branchId: id } });
    await tx.expense.deleteMany({ where: { branchId: id } });
    await tx.branchProduct.deleteMany({ where: { branchId: id } });
    await tx.dailyLedger.deleteMany({ where: { branchId: id } });
    await tx.stockLog.deleteMany({ where: { branchId: id } });
    await tx.stock.deleteMany({ where: { branchId: id } });
    await tx.admin.updateMany({ where: { branchId: id }, data: { branchId: null } });
    await tx.branch.delete({ where: { id } });
  });

  return NextResponse.json({ success: true });
}
