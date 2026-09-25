-- AlterTable: Add Office billing & quotation defaults
ALTER TABLE "offices" 
ADD COLUMN IF NOT EXISTS "logoUrl" TEXT,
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

-- AlterTable: Add User profile image URL
ALTER TABLE "users" 
ADD COLUMN IF NOT EXISTS "profileImageUrl" TEXT;

-- AlterTable: Add Employee PF & ESI numbers
ALTER TABLE "employees" 
ADD COLUMN IF NOT EXISTS "pfNumber" TEXT,
ADD COLUMN IF NOT EXISTS "esiNumber" TEXT;

-- AlterTable: Add solar specific fields to Product Catalog
ALTER TABLE "sales_product_catalog" 
ADD COLUMN IF NOT EXISTS "wattsPerPanel" DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS "ratePerWatt" DOUBLE PRECISION;

-- AlterTable: Add officeId to sales quotations
ALTER TABLE "sales_quotations" 
ADD COLUMN IF NOT EXISTS "officeId" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "sales_quotations_officeId_idx" ON "sales_quotations"("officeId");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'sales_quotations_officeId_fkey'
  ) THEN
    ALTER TABLE "sales_quotations" ADD CONSTRAINT "sales_quotations_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES "offices"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- AlterTable: Add solar specific fields to Quotation Line Items
ALTER TABLE "sales_quotation_line_items" 
ADD COLUMN IF NOT EXISTS "wattsPerPanel" DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS "ratePerWatt" DOUBLE PRECISION;
