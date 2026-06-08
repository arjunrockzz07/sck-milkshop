-- Migration: Add isActive column to Customer table
ALTER TABLE "Customer" ADD COLUMN IF NOT EXISTS "isActive" BOOLEAN DEFAULT true;

-- Fix half-liter delivery pricing (85 -> 90 for 0.5L)
UPDATE "CustomerDelivery" SET price = 90 WHERE qty = 0.5 AND price = 85;

-- Fix customer balances to match actual deliveries - payments
UPDATE "Customer" SET balance = sub.calc FROM (
  SELECT c.id, 
    COALESCE((SELECT SUM(qty*price) FROM "CustomerDelivery" WHERE "customerId"=c.id AND delivered=true), 0) -
    COALESCE((SELECT SUM(amount) FROM "CustomerPayment" WHERE "customerId"=c.id), 0) as calc
  FROM "Customer" c
) sub WHERE "Customer".id = sub.id;

-- Fix floating point garbage in ledger
UPDATE "DailyLedger" SET
  "openingStock" = round("openingStock"::numeric, 2)::float,
  "purchasedStock" = round("purchasedStock"::numeric, 2)::float,
  "soldStock" = round("soldStock"::numeric, 2)::float,
  "homeDlvStock" = round("homeDlvStock"::numeric, 2)::float,
  "usedForProduction" = round("usedForProduction"::numeric, 2)::float,
  "personalUse" = round("personalUse"::numeric, 2)::float,
  "damagedStock" = round("damagedStock"::numeric, 2)::float,
  "closingStock" = round((("openingStock" + "purchasedStock" - "soldStock" - "homeDlvStock" - "usedForProduction" - "personalUse" - "damagedStock")::numeric), 2)::float,
  "saleAmount" = round("saleAmount"::numeric, 2)::float,
  "revenue" = round("revenue"::numeric, 2)::float,
  "costOfGoodsSold" = round("costOfGoodsSold"::numeric, 2)::float;

-- Fix supplier balances near zero
UPDATE "Supplier" SET balance = 0 WHERE ABS(balance) < 0.01;

-- Migration: Multi-item customer deliveries
-- Add item column to CustomerDelivery (nullable for backward compat with existing records)
ALTER TABLE "CustomerDelivery" ADD COLUMN IF NOT EXISTS "item" TEXT;

-- Drop old unique constraint and create new one with item
ALTER TABLE "CustomerDelivery" DROP CONSTRAINT IF EXISTS "CustomerDelivery_date_customerId_key";
ALTER TABLE "CustomerDelivery" ADD CONSTRAINT "CustomerDelivery_date_customerId_item_key" UNIQUE ("date", "customerId", "item");

-- Create index on customerId for performance
CREATE INDEX IF NOT EXISTS "CustomerDelivery_customerId_idx" ON "CustomerDelivery" ("customerId");

-- Backfill: set item from customer's dailyItem for existing records
UPDATE "CustomerDelivery" cd SET item = c."dailyItem" FROM "Customer" c WHERE cd."customerId" = c.id AND cd.item IS NULL AND c."dailyItem" != '';

-- Create CustomerItem table for multi-item subscriptions
CREATE TABLE IF NOT EXISTS "CustomerItem" (
  "id" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "item" TEXT NOT NULL,
  "qty" FLOAT NOT NULL DEFAULT 1,
  "price" FLOAT NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CustomerItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CustomerItem_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "CustomerItem_customerId_idx" ON "CustomerItem" ("customerId");
