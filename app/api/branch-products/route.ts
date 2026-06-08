import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, authorizeForBranch } from "@/lib/auth";
import { syncDailyLedger, cascadeForward } from "@/lib/auto-calc";

// GET: List products for a branch with BranchProduct pricing and enabled status
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const branchId = req.nextUrl.searchParams.get("branchId");
  if (!branchId) return NextResponse.json({ error: "branchId required" }, { status: 400 });

  const authUser = await authorizeForBranch(branchId);
  if (!authUser) return NextResponse.json({ error: "No access to this branch" }, { status: 403 });

  const branchProducts = await prisma.branchProduct.findMany({
    where: { branchId },
    include: {
      product: { select: { id: true, name: true, unit: true, category: true, image: true, price: true, costPrice: true } },
    },
    orderBy: { product: { name: "asc" } },
  });

  return NextResponse.json(branchProducts);
}

// POST: Create or update a BranchProduct record (any authenticated user with branch access)
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { branchId, productId, isEnabled, sellPrice, costPrice } = await req.json();

  if (!branchId || !productId) {
    return NextResponse.json({ error: "branchId and productId required" }, { status: 400 });
  }

  // Verify user has access to this branch
  const authUser = await authorizeForBranch(branchId);
  if (!authUser) return NextResponse.json({ error: "No access to this branch" }, { status: 403 });

  const sell = Number(sellPrice);
  const cost = Number(costPrice);

  if (isNaN(sell) || sell < 0) {
    return NextResponse.json({ error: "sellPrice must be >= 0" }, { status: 400 });
  }
  if (isNaN(cost) || cost < 0) {
    return NextResponse.json({ error: "costPrice must be >= 0" }, { status: 400 });
  }

  // Validate branch and product exist
  const branch = await prisma.branch.findUnique({ where: { id: branchId } });
  if (!branch) return NextResponse.json({ error: "Branch not found" }, { status: 404 });

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) return NextResponse.json({ error: "Product not found" }, { status: 404 });

  const existing = await prisma.branchProduct.findUnique({
    where: { branchId_productId: { branchId, productId } },
    select: { sellPrice: true, costPrice: true },
  });

  const bp = await prisma.branchProduct.upsert({
    where: { branchId_productId: { branchId, productId } },
    update: {
      isEnabled: isEnabled !== undefined ? isEnabled : true,
      sellPrice: sell,
      costPrice: cost,
    },
    create: {
      branchId,
      productId,
      isEnabled: isEnabled !== undefined ? isEnabled : true,
      sellPrice: sell,
      costPrice: cost,
    },
  });

  if (existing && (existing.sellPrice !== sell || existing.costPrice !== cost)) {
    const earliest = await prisma.dailyLedger.findFirst({
      where: { branchId, productId },
      orderBy: { date: "asc" },
      select: { date: true },
    });
    if (earliest) {
      await syncDailyLedger(branchId, productId, earliest.date);
      await cascadeForward(branchId, productId, earliest.date);
    }
  }

  return NextResponse.json(bp);
}

// PATCH: Update an existing BranchProduct (partial update, any authenticated user with branch access)
// Supports single update or bulk update (array of items)
export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();

  // Bulk update: { branchId, items: [{ productId, sellPrice, costPrice }] }
  if (body.items && Array.isArray(body.items) && body.branchId) {
    // Verify user has access to this branch
    const authUser = await authorizeForBranch(body.branchId);
    if (!authUser) return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
    const results = [];
    for (const item of body.items) {
      const data: Record<string, unknown> = {};
      if (item.sellPrice !== undefined) {
        const sell = Number(item.sellPrice);
        if (isNaN(sell) || sell < 0) continue;
        data.sellPrice = sell;
      }
      if (item.costPrice !== undefined) {
        const cost = Number(item.costPrice);
        if (isNaN(cost) || cost < 0) continue;
        data.costPrice = cost;
      }
      if (item.isEnabled !== undefined) data.isEnabled = item.isEnabled;
      if (Object.keys(data).length === 0) continue;
      try {
        const updated = await prisma.branchProduct.update({
          where: { branchId_productId: { branchId: body.branchId, productId: item.productId } },
          data,
        });
        results.push(updated);
        // Re-sync ledger if price changed
        if (item.sellPrice !== undefined || item.costPrice !== undefined) {
          const earliest = await prisma.dailyLedger.findFirst({
            where: { branchId: body.branchId, productId: item.productId },
            orderBy: { date: "asc" },
            select: { date: true },
          });
          if (earliest) {
            await syncDailyLedger(body.branchId, item.productId, earliest.date);
            await cascadeForward(body.branchId, item.productId, earliest.date);
          }
        }
      } catch { /* skip if not found */ }
    }
    return NextResponse.json({ updated: results.length });
  }

  // Single update
  const { id, branchId, productId, isEnabled, sellPrice, costPrice } = body;

  // Support lookup by id or by branchId+productId
  let existing;
  if (id) {
    existing = await prisma.branchProduct.findUnique({ where: { id } });
  } else if (branchId && productId) {
    existing = await prisma.branchProduct.findUnique({
      where: { branchId_productId: { branchId, productId } },
    });
  }

  if (!existing) return NextResponse.json({ error: "BranchProduct not found" }, { status: 404 });

  // Verify user has access to this branch
  const singleAuthUser = await authorizeForBranch(existing.branchId);
  if (!singleAuthUser) return NextResponse.json({ error: "No access to this branch" }, { status: 403 });

  const data: Record<string, unknown> = {};

  if (isEnabled !== undefined) data.isEnabled = isEnabled;

  if (sellPrice !== undefined) {
    const sell = Number(sellPrice);
    if (isNaN(sell) || sell < 0) {
      return NextResponse.json({ error: "sellPrice must be >= 0" }, { status: 400 });
    }
    data.sellPrice = sell;
  }

  if (costPrice !== undefined) {
    const cost = Number(costPrice);
    if (isNaN(cost) || cost < 0) {
      return NextResponse.json({ error: "costPrice must be >= 0" }, { status: 400 });
    }
    data.costPrice = cost;
  }

  const updated = await prisma.branchProduct.update({
    where: { id: existing.id },
    data,
  });

  // Re-sync ledger if price changed
  if (sellPrice !== undefined || costPrice !== undefined) {
    const earliest = await prisma.dailyLedger.findFirst({
      where: { branchId: existing.branchId, productId: existing.productId },
      orderBy: { date: "asc" },
      select: { date: true },
    });
    if (earliest) {
      await syncDailyLedger(existing.branchId, existing.productId, earliest.date);
      await cascadeForward(existing.branchId, existing.productId, earliest.date);
    }
  }

  return NextResponse.json(updated);
}
