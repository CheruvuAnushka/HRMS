-- 1. Normalize empty or whitespace-only GSTINs to NULL so they do not collide
UPDATE "dealers"
SET "gstin" = NULL
WHERE "gstin" IS NOT NULL AND TRIM("gstin") = '';

-- 2. Deduplicate existing phones across dealers in each tenant before creating unique index
-- Keeps the earliest registered dealer with the original phone, and appends '-dup-<id>' to subsequent duplicates
WITH ranked_dealers AS (
  SELECT id,
         ROW_NUMBER() OVER (
           PARTITION BY "tenantId", "phone" 
           ORDER BY "createdAt" ASC, id ASC
         ) as rn
  FROM "dealers"
  WHERE "phone" IS NOT NULL AND TRIM("phone") != ''
)
UPDATE "dealers" d
SET "phone" = d."phone" || '-dup-' || SUBSTRING(d.id FROM 1 FOR 6)
FROM ranked_dealers r
WHERE d.id = r.id AND r.rn > 1;

-- 3. Deduplicate existing GSTINs across dealers in each tenant before creating unique index
-- Keeps the earliest registered dealer with the original GSTIN, and appends '-DUP-<id>' to subsequent duplicates
WITH ranked_gstins AS (
  SELECT id,
         ROW_NUMBER() OVER (
           PARTITION BY "tenantId", UPPER(TRIM("gstin")) 
           ORDER BY "createdAt" ASC, id ASC
         ) as rn
  FROM "dealers"
  WHERE "gstin" IS NOT NULL AND TRIM("gstin") != ''
)
UPDATE "dealers" d
SET "gstin" = d."gstin" || '-DUP-' || SUBSTRING(d.id FROM 1 FOR 6)
FROM ranked_gstins r
WHERE d.id = r.id AND r.rn > 1;

-- 4. Create Unique Indexes
CREATE UNIQUE INDEX IF NOT EXISTS "dealers_tenantId_phone_key" ON "dealers"("tenantId", "phone");
CREATE UNIQUE INDEX IF NOT EXISTS "dealers_tenantId_gstin_key" ON "dealers"("tenantId", "gstin");
