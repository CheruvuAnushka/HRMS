-- AlterEnum
ALTER TYPE "CrmRole" ADD VALUE IF NOT EXISTS 'COORDINATOR';

-- AlterTable
ALTER TABLE "dealers" ADD COLUMN IF NOT EXISTS "coordinatorId" TEXT;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "dealers" ADD CONSTRAINT "dealers_coordinatorId_fkey" FOREIGN KEY ("coordinatorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "dealers_coordinatorId_idx" ON "dealers"("coordinatorId");
