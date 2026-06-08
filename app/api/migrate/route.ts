import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function POST() {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin only" }, { status: 401 });
  }

  const results: string[] = [];

  const run = async (sql: string, label: string) => {
    try {
      await prisma.$executeRawUnsafe(sql);
      results.push(`✅ ${label}`);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes("already exists") || msg.includes("duplicate")) {
        results.push(`⏭️ ${label} (already exists)`);
      } else {
        results.push(`❌ ${label}: ${msg.slice(0, 100)}`);
      }
    }
  };

  // Add missing columns to Sale
  await run(`ALTER TABLE "Sale" ADD COLUMN IF NOT EXISTS "invoiceSeq" INTEGER DEFAULT 0`, "Sale.invoiceSeq");
  await run(`ALTER TABLE "Sale" ADD COLUMN IF NOT EXISTS "createdById" TEXT`, "Sale.createdById");
  await run(`ALTER TABLE "Sale" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP`, "Sale.updatedAt");

  // Add missing columns to DailyLedger
  await run(`ALTER TABLE "DailyLedger" ADD COLUMN IF NOT EXISTS "revenue" DOUBLE PRECISION DEFAULT 0`, "DailyLedger.revenue");
  await run(`ALTER TABLE "DailyLedger" ADD COLUMN IF NOT EXISTS "costOfGoodsSold" DOUBLE PRECISION DEFAULT 0`, "DailyLedger.costOfGoodsSold");
  await run(`ALTER TABLE "DailyLedger" ADD COLUMN IF NOT EXISTS "purchasedStock" DOUBLE PRECISION DEFAULT 0`, "DailyLedger.purchasedStock");
  await run(`ALTER TABLE "DailyLedger" ADD COLUMN IF NOT EXISTS "damagedStock" DOUBLE PRECISION DEFAULT 0`, "DailyLedger.damagedStock");

  // Add cashGiven/onlineGiven columns for tracking daily cash handover
  await run(`ALTER TABLE "DailyLedger" ADD COLUMN IF NOT EXISTS "cashGiven" DOUBLE PRECISION DEFAULT 0`, "DailyLedger.cashGiven");
  await run(`ALTER TABLE "DailyLedger" ADD COLUMN IF NOT EXISTS "onlineGiven" DOUBLE PRECISION DEFAULT 0`, "DailyLedger.onlineGiven");

  // Rename old columns if they exist (newStock -> purchasedStock, miscStock -> damagedStock)
  await run(`ALTER TABLE "DailyLedger" RENAME COLUMN "newStock" TO "purchasedStock"`, "DailyLedger rename newStock");
  await run(`ALTER TABLE "DailyLedger" RENAME COLUMN "miscStock" TO "damagedStock"`, "DailyLedger rename miscStock");

  // Add missing columns to VendorEntry
  await run(`ALTER TABLE "VendorEntry" ADD COLUMN IF NOT EXISTS "productId" TEXT`, "VendorEntry.productId");
  await run(`ALTER TABLE "VendorEntry" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP`, "VendorEntry.updatedAt");
  // Rename count to quantity if needed
  await run(`ALTER TABLE "VendorEntry" RENAME COLUMN "count" TO "quantity"`, "VendorEntry rename count");

  // Make item column nullable
  await run(`ALTER TABLE "VendorEntry" ALTER COLUMN "item" DROP NOT NULL`, "VendorEntry item nullable");

  // Create BranchProduct table
  await run(`CREATE TABLE IF NOT EXISTS "BranchProduct" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
    "branchId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "sellPrice" DOUBLE PRECISION NOT NULL,
    "costPrice" DOUBLE PRECISION NOT NULL,
    CONSTRAINT "BranchProduct_pkey" PRIMARY KEY ("id")
  )`, "Create BranchProduct table");
  await run(`CREATE UNIQUE INDEX IF NOT EXISTS "BranchProduct_branchId_productId_key" ON "BranchProduct"("branchId", "productId")`, "BranchProduct unique index");

  // Create CustomerPayment table
  await run(`CREATE TABLE IF NOT EXISTS "CustomerPayment" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
    "date" DATE NOT NULL,
    "customerId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'cash',
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CustomerPayment_pkey" PRIMARY KEY ("id")
  )`, "Create CustomerPayment table");

  // Add sales relation to Admin
  await run(`ALTER TABLE "Sale" ADD CONSTRAINT "Sale_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "Admin"("id") ON DELETE SET NULL ON UPDATE CASCADE`, "Sale.createdById FK");

  // Seed BranchProduct records if empty
  const bpCount = await prisma.branchProduct.count();
  if (bpCount === 0) {
    const branches = await prisma.branch.findMany();
    const products = await prisma.product.findMany({ where: { isActive: true } });
    let created = 0;
    for (const b of branches) {
      for (const p of products) {
        try {
          await prisma.branchProduct.create({
            data: { branchId: b.id, productId: p.id, isEnabled: true, sellPrice: p.price, costPrice: p.costPrice },
          });
          created++;
        } catch { /* skip duplicates */ }
      }
    }
    results.push(`✅ Seeded ${created} BranchProduct records`);
  } else {
    results.push(`⏭️ BranchProduct already has ${bpCount} records`);
  }

  // Backfill: Create missing BranchProduct and Stock records for all branches
  try {
    const branches = await prisma.branch.findMany();
    const products = await prisma.product.findMany({ where: { isActive: true } });
    let bpCount = 0, stockCount = 0;
    for (const b of branches) {
      for (const p of products) {
        const existingBP = await prisma.branchProduct.findUnique({ where: { branchId_productId: { branchId: b.id, productId: p.id } } });
        if (!existingBP) {
          await prisma.branchProduct.create({ data: { branchId: b.id, productId: p.id, isEnabled: true, sellPrice: p.price, costPrice: p.costPrice } });
          bpCount++;
        }
        const existingStock = await prisma.stock.findUnique({ where: { branchId_productId: { branchId: b.id, productId: p.id } } });
        if (!existingStock) {
          await prisma.stock.create({ data: { branchId: b.id, productId: p.id, quantity: 0, minAlert: 3 } });
          stockCount++;
        }
      }
    }
    if (bpCount > 0 || stockCount > 0) results.push(`✅ Backfilled ${bpCount} BranchProduct + ${stockCount} Stock records`);
    else results.push(`⏭️ All BranchProduct/Stock records exist`);
  } catch (e: unknown) {
    results.push(`⚠️ Backfill error: ${e instanceof Error ? e.message : String(e)}`);
  }

  return NextResponse.json({ results });
}
