-- CreateTable
CREATE TABLE IF NOT EXISTS "office_locations" (
    "id" TEXT NOT NULL,
    "officeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "geofenceRadius" INTEGER NOT NULL DEFAULT 500,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "office_locations_pkey" PRIMARY KEY ("id")
);

-- Safely copy existing lat/long from offices to office_locations
DO $$ 
BEGIN 
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='offices' AND column_name='latitude') THEN 
    EXECUTE 'INSERT INTO "office_locations" ("id", "officeId", "name", "latitude", "longitude", "geofenceRadius", "createdAt", "updatedAt") SELECT md5(random()::text || clock_timestamp()::text)::uuid::text, "id", "name", "latitude", "longitude", "geofenceRadius", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP FROM "offices" WHERE "latitude" IS NOT NULL AND "longitude" IS NOT NULL ON CONFLICT DO NOTHING';
  END IF;
END $$;

-- CreateTable for M2M Holiday
CREATE TABLE IF NOT EXISTS "_CompanyToHolidayGroup" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL
);

-- Safely handle holiday groups companyId migration
DO $$ 
BEGIN 
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='holiday_groups' AND column_name='companyId') THEN 
    EXECUTE 'INSERT INTO "_CompanyToHolidayGroup" ("A", "B") SELECT "companyId", "id" FROM "holiday_groups" WHERE "companyId" IS NOT NULL ON CONFLICT DO NOTHING';
    EXECUTE 'ALTER TABLE "holiday_groups" DROP CONSTRAINT IF EXISTS "holiday_groups_companyId_fkey"';
    EXECUTE 'DROP INDEX IF EXISTS "holiday_groups_companyId_idx"';
    EXECUTE 'ALTER TABLE "holiday_groups" DROP COLUMN IF EXISTS "companyId"';
  END IF;
END $$;

-- Add indexes and constraints
CREATE INDEX IF NOT EXISTS "office_locations_officeId_idx" ON "office_locations"("officeId");
CREATE UNIQUE INDEX IF NOT EXISTS "_CompanyToHolidayGroup_AB_unique" ON "_CompanyToHolidayGroup"("A", "B");
CREATE INDEX IF NOT EXISTS "_CompanyToHolidayGroup_B_index" ON "_CompanyToHolidayGroup"("B");

ALTER TABLE "office_locations" DROP CONSTRAINT IF EXISTS "office_locations_officeId_fkey";
ALTER TABLE "office_locations" ADD CONSTRAINT "office_locations_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES "offices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "_CompanyToHolidayGroup" DROP CONSTRAINT IF EXISTS "_CompanyToHolidayGroup_A_fkey";
ALTER TABLE "_CompanyToHolidayGroup" ADD CONSTRAINT "_CompanyToHolidayGroup_A_fkey" FOREIGN KEY ("A") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "_CompanyToHolidayGroup" DROP CONSTRAINT IF EXISTS "_CompanyToHolidayGroup_B_fkey";
ALTER TABLE "_CompanyToHolidayGroup" ADD CONSTRAINT "_CompanyToHolidayGroup_B_fkey" FOREIGN KEY ("B") REFERENCES "holiday_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
