-- AlterTable
ALTER TABLE "attendances" ADD COLUMN     "totalTimerSec" INTEGER DEFAULT 0;

-- AlterTable
ALTER TABLE "employees" ADD COLUMN     "allowMultipleCheckIn" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "holidayGroupId" TEXT;

-- AlterTable
ALTER TABLE "holidays" ADD COLUMN     "holidayGroupId" TEXT;

-- AlterTable
ALTER TABLE "shifts" ADD COLUMN     "companyId" TEXT,
ADD COLUMN     "workingDays" INTEGER[] DEFAULT ARRAY[1, 2, 3, 4, 5]::INTEGER[];

-- AlterTable
ALTER TABLE "travel_requests" ADD COLUMN     "attachmentUrl" TEXT,
ADD COLUMN     "description" TEXT;

-- CreateTable
CREATE TABLE "holiday_groups" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "holiday_groups_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "holiday_groups_tenantId_idx" ON "holiday_groups"("tenantId");

-- CreateIndex
CREATE INDEX "holiday_groups_companyId_idx" ON "holiday_groups"("companyId");

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_holidayGroupId_fkey" FOREIGN KEY ("holidayGroupId") REFERENCES "holiday_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shifts" ADD CONSTRAINT "shifts_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "holiday_groups" ADD CONSTRAINT "holiday_groups_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "holidays" ADD CONSTRAINT "holidays_holidayGroupId_fkey" FOREIGN KEY ("holidayGroupId") REFERENCES "holiday_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;
