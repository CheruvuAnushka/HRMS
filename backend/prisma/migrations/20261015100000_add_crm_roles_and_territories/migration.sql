-- 1. Create CrmRole Enum if not exists
DO $$ BEGIN
  CREATE TYPE "CrmRole" AS ENUM ('GM', 'RM', 'SM', 'ASM', 'EXECUTIVE');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- 2. Add CRM role and hierarchy fields to users table
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "crmRole" "CrmRole";
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "crmReportsToId" TEXT;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "isSalesOnly" BOOLEAN NOT NULL DEFAULT false;

DO $$ BEGIN
  ALTER TABLE "users" ADD CONSTRAINT "users_crmReportsToId_fkey" FOREIGN KEY ("crmReportsToId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- 3. Create crm_territory_assignments table
CREATE TABLE IF NOT EXISTS "crm_territory_assignments" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "district" TEXT,
    "area" TEXT,
    "pincode" TEXT,
    "assignedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "crm_territory_assignments_pkey" PRIMARY KEY ("id")
);

-- 4. Foreign Keys for crm_territory_assignments
DO $$ BEGIN
  ALTER TABLE "crm_territory_assignments" ADD CONSTRAINT "crm_territory_assignments_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "crm_territory_assignments" ADD CONSTRAINT "crm_territory_assignments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "crm_territory_assignments" ADD CONSTRAINT "crm_territory_assignments_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- 5. Indexes for crm_territory_assignments
CREATE INDEX IF NOT EXISTS "crm_territory_assignments_tenantId_state_idx" ON "crm_territory_assignments"("tenantId", "state");
CREATE INDEX IF NOT EXISTS "crm_territory_assignments_userId_idx" ON "crm_territory_assignments"("userId");

-- 6. Add multi-tier sales hierarchy fields to dealers table
ALTER TABLE "dealers" ADD COLUMN IF NOT EXISTS "gmId" TEXT;
ALTER TABLE "dealers" ADD COLUMN IF NOT EXISTS "rmId" TEXT;
ALTER TABLE "dealers" ADD COLUMN IF NOT EXISTS "smId" TEXT;
ALTER TABLE "dealers" ADD COLUMN IF NOT EXISTS "asmId" TEXT;

DO $$ BEGIN
  ALTER TABLE "dealers" ADD CONSTRAINT "dealers_gmId_fkey" FOREIGN KEY ("gmId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "dealers" ADD CONSTRAINT "dealers_rmId_fkey" FOREIGN KEY ("rmId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "dealers" ADD CONSTRAINT "dealers_smId_fkey" FOREIGN KEY ("smId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "dealers" ADD CONSTRAINT "dealers_asmId_fkey" FOREIGN KEY ("asmId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE INDEX IF NOT EXISTS "dealers_gmId_idx" ON "dealers"("gmId");
CREATE INDEX IF NOT EXISTS "dealers_rmId_idx" ON "dealers"("rmId");
CREATE INDEX IF NOT EXISTS "dealers_smId_idx" ON "dealers"("smId");
CREATE INDEX IF NOT EXISTS "dealers_asmId_idx" ON "dealers"("asmId");
