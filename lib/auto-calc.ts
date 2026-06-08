import { prisma } from "./db";

// ─── Types ───────────────────────────────────────────────────────────────────

export type StockCalcParams = {
  openingStock: number;
  purchasedStock: number;
  soldStock: number;
  homeDlvStock: number;
  usedForProduction: number;
  personalUse: number;
  damagedStock: number;
};

// ─── Pure Calculation Functions (3.1 & 3.2) ──────────────────────────────────

/**
 * Calculate closing stock from the conservation formula.
 * closing = opening + purchased - sold - homeDlv - usedForProduction - personalUse - damaged
 */
export function calculateClosingStock(params: StockCalcParams): number {
  return (
    params.openingStock +
    params.purchasedStock -
    params.soldStock -
    params.homeDlvStock -
    params.usedForProduction -
    params.personalUse -
    params.damagedStock
  );
}

/**
 * Calculate revenue: soldQty × sellPrice
 */
export function calculateRevenue(soldQty: number, sellPrice: number): number {
  return soldQty * sellPrice;
}

// ─── Fuzzy Product Name Matching ─────────────────────────────────────────────

/**
 * Check if a customer's dailyItem text matches a product name.
 * Handles cases like "1L Milk" matching "Milk 1 Liter", "Milk" matching "Milk 1 Liter", etc.
 * Uses: exact match, contains, or keyword overlap (all significant words present in both).
 */
function matchesProductName(dailyItem: string, productName: string): boolean {
  const a = dailyItem.toLowerCase().trim();
  const b = productName.toLowerCase().trim();
  // Exact match
  if (a === b) return true;
  // One contains the other
  if (a.includes(b) || b.includes(a)) return true;
  // Keyword overlap: extract significant words, check if all words from the shorter
  // string appear in the longer string's words
  const stopWords = new Set(["per", "the", "a", "an", "of", "for", "and", "or"]);
  const expandWord = (w: string): string[] => {
    // Expand "1l" -> ["1liter", "1litre", "1l", "1lt", "1ltr"], "250g" -> ["250gram", ...], etc.
    // Only return compound forms (num+unit) — NOT bare single-char units
    const unitMap: Record<string, string[]> = {
      l: ["liter", "litre", "lt", "ltr"],
      g: ["gram", "grams", "gm", "gms"],
      kg: ["kg", "kgs", "kilogram"],
      ml: ["ml", "mls", "milliliter"],
    };
    const m = w.match(/^(\d+)(l|lt|ltr|liter|litre|g|gm|gms|gram|kg|kgs|ml|mls)$/i);
    if (m) {
      const num = m[1];
      const unit = m[2].toLowerCase().replace(/^(lt|ltr|liter|litre)$/, "l").replace(/^(gm|gms|gram|grams)$/, "g").replace(/^(kgs)$/, "kg").replace(/^(mls)$/, "ml");
      const expansions = unitMap[unit] || [unit];
      // Return the original word + compound forms (e.g. "1liter") + full unit words (>= 2 chars only)
      return [w, ...expansions.map(u => num + u), ...expansions.filter(u => u.length >= 2)];
    }
    return [w];
  };
  const wordsA = a.split(/[\s\-_/()]+/).filter(w => w.length >= 1 && !stopWords.has(w));
  const wordsB = b.split(/[\s\-_/()]+/).filter(w => w.length >= 1 && !stopWords.has(w));
  if (wordsA.length === 0 || wordsB.length === 0) return false;
  const expandedA = new Set(wordsA.flatMap(expandWord));
  const expandedB = new Set(wordsB.flatMap(expandWord));
  // Check: all significant words (len >= 2) from the shorter set have a match in the expanded longer set
  const sigA = wordsA.filter(w => w.length >= 2);
  const sigB = wordsB.filter(w => w.length >= 2);
  const shorter = sigA.length <= sigB.length ? sigA : sigB;
  const longerExpanded = sigA.length <= sigB.length ? expandedB : expandedA;
  if (shorter.length === 0) return false;
  const matchCount = shorter.filter(sw => {
    const swExpanded = expandWord(sw);
    // Only use exact set membership — no substring matching to avoid false positives
    return swExpanded.some(swe => longerExpanded.has(swe));
  }).length;
  return matchCount >= shorter.length;
}

// ─── syncDailyLedger (3.3) ───────────────────────────────────────────────────

/**
 * Aggregates vendor entries, sales, deliveries; computes all fields;
 * upserts DailyLedger; syncs Stock table.
 */
export async function syncDailyLedger(
  branchId: string,
  productId: string,
  date: Date,
  options?: { useManualSoldFallback?: boolean }
) {
  const useManualSoldFallback = options?.useManualSoldFallback ?? true;

  // Step 1: Normalize date to midnight UTC
  const d = new Date(date);
  d.setUTCHours(0, 0, 0, 0);

  // Step 2: Get opening stock from previous day's closing (or 0)
  // Cap at 0 — stock can never physically be negative. A negative closing
  // from the previous day means more was consumed than available (data entry
  // gap), but the next day starts fresh from 0, not from a deficit.
  const prevLedger = await prisma.dailyLedger.findFirst({
    where: { branchId, productId, date: { lt: d } },
    orderBy: { date: "desc" },
  });
  const openingStock = Math.max(0, Math.round((prevLedger?.closingStock ?? 0) * 100) / 100);

  // Step 3: Aggregate purchasedStock from VendorEntry records
  const product = await prisma.product.findUnique({ where: { id: productId } });
  const suppliers = await prisma.supplier.findMany({
    where: { OR: [{ branchId }, { branchId: null }] },
    select: { id: true },
  });
  const supplierIds = suppliers.map((s) => s.id);

  const vendorEntries = supplierIds.length > 0
    ? await prisma.vendorEntry.findMany({
        where: {
          supplierId: { in: supplierIds },
          date: d,
          OR: [
            { productId: productId },
            ...(product ? [{ item: product.name }] : []),
          ],
        },
      })
    : [];
  const purchasedStockFromVendors = vendorEntries.reduce((sum, e) => sum + e.quantity, 0);

  // For homemade curd, today's +NEW should come from previous day's milk production.
  let purchasedStockFromProduction = 0;
  const productName = product?.name?.toLowerCase() || "";
  const isHomemadeCurd =
    productName.includes("curd") &&
    (productName.includes("homemade") || productName.includes("home made"));

  if (isHomemadeCurd) {
    const prevDate = new Date(d);
    prevDate.setUTCDate(prevDate.getUTCDate() - 1);

    const milkProducts = await prisma.product.findMany({
      where: {
        isActive: true,
        category: "milk",
        name: { contains: "milk", mode: "insensitive" },
      },
      select: { id: true },
    });

    if (milkProducts.length > 0) {
      const prevMilkLedgers = await prisma.dailyLedger.findMany({
        where: {
          branchId,
          date: prevDate,
          productId: { in: milkProducts.map((p) => p.id) },
        },
        select: { usedForProduction: true },
      });
      purchasedStockFromProduction = prevMilkLedgers.reduce(
        (sum, l) => sum + (l.usedForProduction || 0),
        0
      );
    }
  }

  const purchasedStockFromSources =
    purchasedStockFromVendors + purchasedStockFromProduction;

  // Read existing ledger record once (used for manual fallback values)
  const existing = await prisma.dailyLedger.findFirst({
    where: { branchId, productId, date: d },
  });
  const manualPurchasedStock = existing?.purchasedStock ?? 0;

  // Step 4: Aggregate soldStock from SaleItem records
  const dayStart = new Date(d);
  const dayEnd = new Date(d);
  dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);

  const sales = await prisma.sale.findMany({
    where: {
      branchId,
      createdAt: { gte: dayStart, lt: dayEnd },
    },
    include: {
      items: { where: { productId } },
    },
  });
  const salesSoldStock = sales
    .flatMap((s) => s.items)
    .reduce((sum, item) => sum + item.quantity, 0);

  // Purchased stock logic:
  // - Homemade curd: always use source-calculated value (vendor + production)
  // - Other products: use source-calculated value only when sources exist,
  //   otherwise preserve the manual value from the existing ledger record
  const purchasedStock = isHomemadeCurd
    ? purchasedStockFromSources
    : purchasedStockFromSources > 0
      ? purchasedStockFromSources
      : manualPurchasedStock;

  // Sold stock logic:
  // - If there are actual sale transactions, always use the transaction total
  // - If useManualSoldFallback is false (called from sale create/edit/delete),
  //   always use the transaction total (even if 0) to avoid stale manual values
  // - Otherwise preserve the manual value from the existing ledger record
  const manualSoldStock = existing?.soldStock ?? 0;
  const soldStock =
    salesSoldStock > 0 || !useManualSoldFallback
      ? salesSoldStock
      : manualSoldStock;

  // Step 5: Aggregate homeDlvStock from CustomerDelivery records
  // Query ALL branch customers who have deliveries on this date, then filter
  // by product match. This avoids missing deliveries when customer dailyItem changes.
  const branchCustomerIds = await prisma.customer.findMany({
    where: { branchId },
    select: { id: true },
  });
  const allBranchCustomerIds = branchCustomerIds.map((c) => c.id);

  let homeDlvStock = 0;
  if (allBranchCustomerIds.length > 0 && product) {
    // Get all delivered entries for this date from branch customers
    const deliveries = await prisma.customerDelivery.findMany({
      where: {
        customerId: { in: allBranchCustomerIds },
        date: d,
        delivered: true,
      },
      include: { customer: { select: { dailyItem: true } } },
    });
    // Count deliveries whose item (or customer's dailyItem as fallback) matches this product
    homeDlvStock = deliveries
      .filter((del) => {
        const itemName = del.item || del.customer.dailyItem;
        return itemName && matchesProductName(itemName, product.name);
      })
      .reduce((sum, del) => sum + del.qty, 0);
  }

  // Step 6: Keep manual entries from existing ledger
  const personalUse = existing?.personalUse ?? 0;
  const damagedStock = existing?.damagedStock ?? 0;
  const usedForProduction = existing?.usedForProduction ?? 0;

  // Step 7: Calculate closing stock — rounded to 2 decimal places, no floor
  const closingStock = Math.round(calculateClosingStock({
    openingStock,
    purchasedStock,
    soldStock,
    homeDlvStock,
    usedForProduction,
    personalUse,
    damagedStock,
  }) * 100) / 100;

  // Step 8: Calculate revenue and COGS using BranchProduct prices (with fallback)
  const branchProduct = await prisma.branchProduct.findUnique({
    where: { branchId_productId: { branchId, productId } },
  });
  const sellPrice = branchProduct?.sellPrice ?? product?.price ?? 0;
  const costPrice = branchProduct?.costPrice ?? product?.costPrice ?? 0;

  const revenue = Math.round(soldStock * sellPrice * 100) / 100;
  const costOfGoodsSold = Math.round(soldStock * costPrice * 100) / 100;

  // Step 8b: Recalculate saleAmount from actual sale totals for this product
  const saleItemTotals = sales
    .flatMap((s) => s.items)
    .reduce((sum, item) => sum + item.total, 0);
  // Use sale item totals when sales exist, otherwise fall back to revenue formula
  const computedSaleAmount = saleItemTotals > 0 ? saleItemTotals : (soldStock > 0 ? revenue : 0);

  // Step 9: Upsert the DailyLedger record
  const ledger = await prisma.dailyLedger.upsert({
    where: { date_branchId_productId: { date: d, branchId, productId } },
    update: {
      openingStock,
      purchasedStock,
      soldStock,
      homeDlvStock,
      closingStock,
      saleAmount: computedSaleAmount,
      revenue,
      costOfGoodsSold,
    },
    create: {
      date: d,
      branchId,
      productId,
      openingStock,
      purchasedStock,
      soldStock,
      homeDlvStock,
      personalUse,
      damagedStock,
      usedForProduction,
      closingStock,
      saleAmount: computedSaleAmount,
      revenue,
      costOfGoodsSold,
    },
  });

  // Step 10: Sync Stock table to match latest day's closing stock.
  // Only update if this is the most recent ledger entry for this branch+product,
  // to avoid overwriting current stock with a past day's closing.
  const latestLedger = await prisma.dailyLedger.findFirst({
    where: { branchId, productId },
    orderBy: { date: "desc" },
    select: { date: true, closingStock: true },
  });
  if (latestLedger && latestLedger.date.getTime() <= d.getTime()) {
    await prisma.stock.upsert({
      where: { branchId_productId: { branchId, productId } },
      update: { quantity: closingStock },
      create: { branchId, productId, quantity: closingStock, minAlert: 5 },
    });
  }

  return ledger;
}

// ─── cascadeForward (3.4) ────────────────────────────────────────────────────

/**
 * Re-syncs all future DailyLedger entries after fromDate by calling
 * syncDailyLedger for each one. This ensures purchasedStock, soldStock,
 * homeDlvStock, revenue, COGS, and saleAmount are all re-aggregated
 * from source data — not just opening/closing adjusted.
 */
export async function cascadeForward(
  branchId: string,
  productId: string,
  fromDate: Date
) {
  const d = new Date(fromDate);
  d.setUTCHours(0, 0, 0, 0);

  // Get all future entries in chronological order
  const futureEntries = await prisma.dailyLedger.findMany({
    where: { branchId, productId, date: { gt: d } },
    orderBy: { date: "asc" },
    select: { date: true },
  });

  // Re-sync each future day from source data (opening stock chains automatically
  // because each syncDailyLedger reads the previous day's closing)
  for (const entry of futureEntries) {
    await syncDailyLedger(branchId, productId, entry.date);
  }

  // Sync Stock to the latest closing value
  const latestLedger = await prisma.dailyLedger.findFirst({
    where: { branchId, productId },
    orderBy: { date: "desc" },
    select: { closingStock: true },
  });
  if (latestLedger) {
    await prisma.stock.upsert({
      where: { branchId_productId: { branchId, productId } },
      update: { quantity: latestLedger.closingStock },
      create: { branchId, productId, quantity: latestLedger.closingStock, minAlert: 5 },
    });
  }
}

// ─── Utility ─────────────────────────────────────────────────────────────────

/**
 * Find product ID by name (case-insensitive match).
 */
export async function findProductByName(
  name: string
): Promise<string | null> {
  // Try exact match first
  const exact = await prisma.product.findFirst({
    where: { name: { equals: name, mode: "insensitive" }, isActive: true },
  });
  if (exact) return exact.id;

  // Fuzzy match: load all active products and use matchesProductName
  const allProducts = await prisma.product.findMany({
    where: { isActive: true },
    select: { id: true, name: true },
  });
  const match = allProducts.find((p) => matchesProductName(name, p.name));
  return match?.id ?? null;
}
