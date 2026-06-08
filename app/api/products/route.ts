import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, authorizeForBranch } from "@/lib/auth";
import { syncDailyLedger, cascadeForward } from "@/lib/auto-calc";

// GET: product list — if branchId is provided, return BranchProduct data with pricing
export async function GET(req: NextRequest) {
  const branchId = req.nextUrl.searchParams.get("branchId");

  if (branchId) {
    // Verify branch access when branchId is provided
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const authUser = await authorizeForBranch(branchId);
    if (!authUser) return NextResponse.json({ error: "No access to this branch" }, { status: 403 });

    // Return branch-specific products with pricing
    const bps = await prisma.branchProduct.findMany({
      where: { branchId, isEnabled: true },
      include: { product: { select: { id: true, name: true, unit: true, category: true, image: true } } },
      orderBy: { product: { name: "asc" } },
    });
    return NextResponse.json(bps);
  }

  // Default: public product list for homepage
  const products = await prisma.product.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, unit: true, price: true, category: true, image: true },
  });
  return NextResponse.json(products);
}

// Add new product (any authenticated user)
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { name, unit, price, costPrice, category } = await req.json();
  if (!name || !unit || !category) return NextResponse.json({ error: "Name, unit and category required" }, { status: 400 });

  const product = await prisma.product.create({
    data: { name, unit, price: Number(price) || 0, costPrice: Number(costPrice) || 0, category },
  });

  // Create stock entries and BranchProduct records for all branches
  const branches = await prisma.branch.findMany();
  for (const b of branches) {
    await prisma.stock.create({ data: { branchId: b.id, productId: product.id, quantity: 0, minAlert: 3 } });
    await prisma.branchProduct.create({
      data: { branchId: b.id, productId: product.id, isEnabled: true, sellPrice: Number(price) || 0, costPrice: Number(costPrice) || 0 },
    });
  }

  return NextResponse.json(product);
}

// Edit product name/unit/category/price (admin only)
export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "admin") return NextResponse.json({ error: "Admin only" }, { status: 403 });

  const { id, name, unit, price, costPrice, category, isActive, image } = await req.json();
  if (!id) return NextResponse.json({ error: "Product ID required" }, { status: 400 });

  const data: Record<string, unknown> = {};
  if (name !== undefined) data.name = name;
  if (unit !== undefined) data.unit = unit;
  if (price !== undefined) data.price = Number(price);
  if (costPrice !== undefined) data.costPrice = Number(costPrice);
  if (category !== undefined) data.category = category;
  if (isActive !== undefined) data.isActive = isActive;
  if (image !== undefined) data.image = image;

  const product = await prisma.product.update({ where: { id }, data });

  // If price or costPrice changed, cascade to all BranchProducts and re-sync all ledger entries
  if (price !== undefined || costPrice !== undefined) {
    const bpData: Record<string, number> = {};
    if (price !== undefined) bpData.sellPrice = Number(price);
    if (costPrice !== undefined) bpData.costPrice = Number(costPrice);

    // 1. Update all BranchProduct records
    await prisma.branchProduct.updateMany({
      where: { productId: id },
      data: bpData,
    });

    // 2. Re-sync all daily ledger entries for this product across all branches
    // Get all unique branch+date combos that have ledger entries for this product
    const ledgerEntries = await prisma.dailyLedger.findMany({
      where: { productId: id },
      select: { branchId: true, date: true },
      distinct: ["branchId", "date"],
      orderBy: { date: "asc" },
    });

    // Group by branch, find earliest date per branch
    const branchEarliestDate: Record<string, Date> = {};
    for (const entry of ledgerEntries) {
      if (!branchEarliestDate[entry.branchId] || entry.date < branchEarliestDate[entry.branchId]) {
        branchEarliestDate[entry.branchId] = entry.date;
      }
    }

    // Re-sync from earliest date per branch and cascade forward
    for (const [branchId, earliestDate] of Object.entries(branchEarliestDate)) {
      await syncDailyLedger(branchId, id, earliestDate);
      await cascadeForward(branchId, id, earliestDate);
    }
  }

  return NextResponse.json(product);
}
