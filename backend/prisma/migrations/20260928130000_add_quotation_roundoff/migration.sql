-- AlterTable: Add roundOff column to sales_quotations
ALTER TABLE "sales_quotations" ADD COLUMN IF NOT EXISTS "roundOff" DOUBLE PRECISION DEFAULT 0;
