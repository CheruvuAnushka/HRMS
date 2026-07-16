-- CreateTable
CREATE TABLE IF NOT EXISTS "_CompanyToHolidayGroup" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL
);

-- Copy existing companyId relationships into the new M2M join table to prevent data loss
INSERT INTO "_CompanyToHolidayGroup" ("A", "B")
SELECT "companyId", "id" FROM "holiday_groups"
WHERE "companyId" IS NOT NULL
ON CONFLICT DO NOTHING;
