-- 1. Alter users.crmRole column type from enum to TEXT to allow custom user-defined CRM roles
ALTER TABLE "users" ALTER COLUMN "crmRole" TYPE TEXT;

-- 2. Create crm_role_definitions table
CREATE TABLE IF NOT EXISTS "crm_role_definitions" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "description" TEXT,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "crm_role_definitions_pkey" PRIMARY KEY ("id")
);

-- 3. Add Foreign Key for tenantId
DO $$ BEGIN
  ALTER TABLE "crm_role_definitions" ADD CONSTRAINT "crm_role_definitions_tenantId_fkey" 
  FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- 4. Create Indexes
CREATE UNIQUE INDEX IF NOT EXISTS "crm_role_definitions_tenantId_code_key" ON "crm_role_definitions"("tenantId", "code");
CREATE INDEX IF NOT EXISTS "crm_role_definitions_tenantId_level_idx" ON "crm_role_definitions"("tenantId", "level");

-- 5. Seed standard 6-tier default roles for all existing tenants if not already present
INSERT INTO "crm_role_definitions" ("id", "tenantId", "code", "name", "level", "description", "isSystem", "isActive", "createdAt", "updatedAt")
SELECT 
  gen_random_uuid()::text,
  t.id,
  r.code,
  r.name,
  r.level,
  r.description,
  true,
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "tenants" t
CROSS JOIN (
  VALUES 
    ('GM', 'General Manager', 1, 'Head of State / Apex State Sales Leader'),
    ('RM', 'Regional Manager', 2, 'Head of Region / Districts under State GM'),
    ('SM', 'Sales Manager', 3, 'Regional Sales Manager under RM'),
    ('COORDINATOR', 'Sales Coordinator', 4, 'Coordinates field operations and dealer communication between SM and ASM'),
    ('ASM', 'Area Sales Manager', 5, 'District / Area Sales Leader under Coordinator/SM'),
    ('EXECUTIVE', 'Sales Executive', 6, 'Field Sales Representative under Area Sales Manager')
) AS r(code, name, level, description)
WHERE NOT EXISTS (
  SELECT 1 FROM "crm_role_definitions" crd 
  WHERE crd."tenantId" = t.id AND crd."code" = r.code
);
