-- CreateTable
CREATE TABLE "_CompanyToHolidayGroup" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL
);

-- Copy existing companyId relationships into the new M2M join table to prevent data loss
INSERT INTO "_CompanyToHolidayGroup" ("A", "B")
SELECT "companyId", "id" FROM "holiday_groups";

-- CreateTable
CREATE TABLE "office_locations" (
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

-- DropForeignKey
ALTER TABLE "holiday_groups" DROP CONSTRAINT "holiday_groups_companyId_fkey";

-- DropIndex
DROP INDEX "holiday_groups_companyId_idx";

-- AlterTable
ALTER TABLE "holiday_groups" DROP COLUMN "companyId";

-- CreateIndex
CREATE INDEX "office_locations_officeId_idx" ON "office_locations"("officeId");

-- CreateIndex
CREATE UNIQUE INDEX "_CompanyToHolidayGroup_AB_unique" ON "_CompanyToHolidayGroup"("A", "B");

-- CreateIndex
CREATE INDEX "_CompanyToHolidayGroup_B_index" ON "_CompanyToHolidayGroup"("B");

-- AddForeignKey
ALTER TABLE "office_locations" ADD CONSTRAINT "office_locations_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES "offices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_CompanyToHolidayGroup" ADD CONSTRAINT "_CompanyToHolidayGroup_A_fkey" FOREIGN KEY ("A") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_CompanyToHolidayGroup" ADD CONSTRAINT "_CompanyToHolidayGroup_B_fkey" FOREIGN KEY ("B") REFERENCES "holiday_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
