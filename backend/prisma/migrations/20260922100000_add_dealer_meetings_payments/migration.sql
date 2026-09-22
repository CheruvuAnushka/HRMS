-- AlterEnum
ALTER TYPE "QuotationStatus" ADD VALUE IF NOT EXISTS 'SUBMITTED';
ALTER TYPE "QuotationStatus" ADD VALUE IF NOT EXISTS 'DELIVERED';

-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "DealerMeetingStatus" AS ENUM ('SCHEDULED', 'COMPLETED', 'RESCHEDULED', 'CANCELLED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "PaymentMode" AS ENUM ('UPI', 'NEFT_RTGS', 'CHEQUE', 'CASH', 'OTHER');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- AlterTable sales_quotations: make leadId nullable, add dealerId
ALTER TABLE "sales_quotations" ALTER COLUMN "leadId" DROP NOT NULL;
ALTER TABLE "sales_quotations" ADD COLUMN IF NOT EXISTS "dealerId" TEXT;

-- CreateTable dealers
CREATE TABLE IF NOT EXISTS "dealers" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "contactPerson" TEXT,
  "phone" TEXT NOT NULL,
  "altPhone" TEXT,
  "email" TEXT,
  "gstin" TEXT,
  "address" TEXT,
  "state" TEXT NOT NULL,
  "district" TEXT NOT NULL,
  "area" TEXT,
  "pincode" TEXT,
  "category" TEXT DEFAULT 'Dealer',
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "notes" TEXT,
  "createdById" TEXT,
  "assignedToId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "dealers_pkey" PRIMARY KEY ("id")
);

-- CreateTable dealer_meetings
CREATE TABLE IF NOT EXISTS "dealer_meetings" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "dealerId" TEXT NOT NULL,
  "assignedToId" TEXT NOT NULL,
  "scheduledById" TEXT NOT NULL,
  "scheduledDate" TIMESTAMP(3) NOT NULL,
  "scheduledTime" TEXT,
  "agenda" TEXT,
  "remarks" TEXT,
  "status" "DealerMeetingStatus" NOT NULL DEFAULT 'SCHEDULED',
  "completedAt" TIMESTAMP(3),
  "completionLatitude" DOUBLE PRECISION,
  "completionLongitude" DOUBLE PRECISION,
  "completionAccuracy" DOUBLE PRECISION,
  "googleMapsLink" TEXT,
  "meetingNotes" TEXT,
  "outcome" TEXT,
  "followUpDate" TIMESTAMP(3),
  "followUpType" TEXT,
  "followUpNotes" TEXT,
  "followUpCompleted" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "dealer_meetings_pkey" PRIMARY KEY ("id")
);

-- CreateTable sales_quotation_payments
CREATE TABLE IF NOT EXISTS "sales_quotation_payments" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "quotationId" TEXT NOT NULL,
  "amount" DOUBLE PRECISION NOT NULL,
  "paymentDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "paymentMode" "PaymentMode" NOT NULL DEFAULT 'UPI',
  "referenceNumber" TEXT,
  "notes" TEXT,
  "receivedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "sales_quotation_payments_pkey" PRIMARY KEY ("id")
);

-- Indexes for dealers
CREATE INDEX IF NOT EXISTS "dealers_tenantId_idx" ON "dealers"("tenantId");
CREATE INDEX IF NOT EXISTS "dealers_state_district_idx" ON "dealers"("state", "district");
CREATE INDEX IF NOT EXISTS "dealers_area_idx" ON "dealers"("area");
CREATE INDEX IF NOT EXISTS "dealers_pincode_idx" ON "dealers"("pincode");
CREATE INDEX IF NOT EXISTS "dealers_phone_idx" ON "dealers"("phone");
CREATE INDEX IF NOT EXISTS "dealers_assignedToId_idx" ON "dealers"("assignedToId");

-- Indexes for dealer_meetings
CREATE INDEX IF NOT EXISTS "dealer_meetings_tenantId_idx" ON "dealer_meetings"("tenantId");
CREATE INDEX IF NOT EXISTS "dealer_meetings_dealerId_idx" ON "dealer_meetings"("dealerId");
CREATE INDEX IF NOT EXISTS "dealer_meetings_assignedToId_idx" ON "dealer_meetings"("assignedToId");
CREATE INDEX IF NOT EXISTS "dealer_meetings_scheduledDate_idx" ON "dealer_meetings"("scheduledDate");
CREATE INDEX IF NOT EXISTS "dealer_meetings_status_idx" ON "dealer_meetings"("status");

-- Indexes for sales_quotation_payments
CREATE INDEX IF NOT EXISTS "sales_quotation_payments_tenantId_idx" ON "sales_quotation_payments"("tenantId");
CREATE INDEX IF NOT EXISTS "sales_quotation_payments_quotationId_idx" ON "sales_quotation_payments"("quotationId");
CREATE INDEX IF NOT EXISTS "sales_quotation_payments_paymentDate_idx" ON "sales_quotation_payments"("paymentDate");

-- Index for quotation dealerId
CREATE INDEX IF NOT EXISTS "sales_quotations_dealerId_idx" ON "sales_quotations"("dealerId");

-- Foreign Keys
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'dealers_tenantId_fkey') THEN
    ALTER TABLE "dealers" ADD CONSTRAINT "dealers_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'dealers_createdById_fkey') THEN
    ALTER TABLE "dealers" ADD CONSTRAINT "dealers_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'dealers_assignedToId_fkey') THEN
    ALTER TABLE "dealers" ADD CONSTRAINT "dealers_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'dealer_meetings_tenantId_fkey') THEN
    ALTER TABLE "dealer_meetings" ADD CONSTRAINT "dealer_meetings_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'dealer_meetings_dealerId_fkey') THEN
    ALTER TABLE "dealer_meetings" ADD CONSTRAINT "dealer_meetings_dealerId_fkey" FOREIGN KEY ("dealerId") REFERENCES "dealers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'dealer_meetings_assignedToId_fkey') THEN
    ALTER TABLE "dealer_meetings" ADD CONSTRAINT "dealer_meetings_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'dealer_meetings_scheduledById_fkey') THEN
    ALTER TABLE "dealer_meetings" ADD CONSTRAINT "dealer_meetings_scheduledById_fkey" FOREIGN KEY ("scheduledById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sales_quotation_payments_tenantId_fkey') THEN
    ALTER TABLE "sales_quotation_payments" ADD CONSTRAINT "sales_quotation_payments_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sales_quotation_payments_quotationId_fkey') THEN
    ALTER TABLE "sales_quotation_payments" ADD CONSTRAINT "sales_quotation_payments_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "sales_quotations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sales_quotation_payments_receivedById_fkey') THEN
    ALTER TABLE "sales_quotation_payments" ADD CONSTRAINT "sales_quotation_payments_receivedById_fkey" FOREIGN KEY ("receivedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sales_quotations_dealerId_fkey') THEN
    ALTER TABLE "sales_quotations" ADD CONSTRAINT "sales_quotations_dealerId_fkey" FOREIGN KEY ("dealerId") REFERENCES "dealers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
