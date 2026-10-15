-- Add isSalesOnly to users table
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "isSalesOnly" BOOLEAN NOT NULL DEFAULT false;

-- Add multi-tier sales hierarchy fields to dealers table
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
