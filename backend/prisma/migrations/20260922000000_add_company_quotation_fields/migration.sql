-- AlterTable
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "logoUrl" TEXT,
ADD COLUMN IF NOT EXISTS "email" TEXT,
ADD COLUMN IF NOT EXISTS "phone" TEXT,
ADD COLUMN IF NOT EXISTS "website" TEXT,
ADD COLUMN IF NOT EXISTS "gstin" TEXT,
ADD COLUMN IF NOT EXISTS "panNumber" TEXT,
ADD COLUMN IF NOT EXISTS "cinNumber" TEXT,
ADD COLUMN IF NOT EXISTS "godownAddress" TEXT,
ADD COLUMN IF NOT EXISTS "stateCode" TEXT DEFAULT '08',
ADD COLUMN IF NOT EXISTS "stateName" TEXT DEFAULT 'Rajasthan',
ADD COLUMN IF NOT EXISTS "bankDetails" JSONB,
ADD COLUMN IF NOT EXISTS "defaultTerms" TEXT;

-- AlterTable
ALTER TABLE "sales_quotations" ADD COLUMN IF NOT EXISTS "companyId" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "sales_quotations_companyId_idx" ON "sales_quotations"("companyId");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'sales_quotations_companyId_fkey'
  ) THEN
    ALTER TABLE "sales_quotations" ADD CONSTRAINT "sales_quotations_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
