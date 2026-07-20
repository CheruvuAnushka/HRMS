-- Migration: shift_dept_multi_company_leave_type_enhancements
-- Date: 20260718100000
-- Description: 
--   1. Shift: companyId (FK) -> many-to-many _CompanyToShift join table (data backfilled)
--   2. Department: companyId (FK) -> many-to-many _CompanyToDepartment join table (data backfilled)
--   3. LeaveType: add requiresAllocation (bool, default true) and linkedLeaveTypeId (comp-off credit)

-- ─── STEP 1: Create new join tables ──────────────────────────────────────────

CREATE TABLE "_CompanyToShift" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL
);

CREATE TABLE "_CompanyToDepartment" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL
);

-- ─── STEP 2: Backfill existing companyId data into join tables ────────────────

-- Backfill Shifts: for every shift that has a companyId, insert a row
INSERT INTO "_CompanyToShift" ("A", "B")
SELECT "companyId", "id"
FROM "shifts"
WHERE "companyId" IS NOT NULL;

-- Backfill Departments: for every department that has a companyId, insert a row
INSERT INTO "_CompanyToDepartment" ("A", "B")
SELECT "companyId", "id"
FROM "departments"
WHERE "companyId" IS NOT NULL;

-- ─── STEP 3: Add indexes to join tables ──────────────────────────────────────

CREATE UNIQUE INDEX "_CompanyToShift_AB_unique" ON "_CompanyToShift"("A", "B");
CREATE INDEX "_CompanyToShift_B_index" ON "_CompanyToShift"("B");

CREATE UNIQUE INDEX "_CompanyToDepartment_AB_unique" ON "_CompanyToDepartment"("A", "B");
CREATE INDEX "_CompanyToDepartment_B_index" ON "_CompanyToDepartment"("B");

-- ─── STEP 4: Drop old FK constraints ─────────────────────────────────────────

ALTER TABLE "departments" DROP CONSTRAINT IF EXISTS "departments_companyId_fkey";
ALTER TABLE "shifts" DROP CONSTRAINT IF EXISTS "shifts_companyId_fkey";

-- ─── STEP 5: Drop old indexes on companyId ────────────────────────────────────

DROP INDEX IF EXISTS "departments_companyId_idx";

-- ─── STEP 6: Drop old companyId columns ──────────────────────────────────────

ALTER TABLE "departments" DROP COLUMN "companyId";
ALTER TABLE "shifts" DROP COLUMN "companyId";

-- ─── STEP 7: Add FK constraints to join tables ───────────────────────────────

ALTER TABLE "_CompanyToShift"
    ADD CONSTRAINT "_CompanyToShift_A_fkey"
    FOREIGN KEY ("A") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "_CompanyToShift"
    ADD CONSTRAINT "_CompanyToShift_B_fkey"
    FOREIGN KEY ("B") REFERENCES "shifts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "_CompanyToDepartment"
    ADD CONSTRAINT "_CompanyToDepartment_A_fkey"
    FOREIGN KEY ("A") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "_CompanyToDepartment"
    ADD CONSTRAINT "_CompanyToDepartment_B_fkey"
    FOREIGN KEY ("B") REFERENCES "departments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ─── STEP 8: LeaveType enhancements ──────────────────────────────────────────

ALTER TABLE "leave_types"
    ADD COLUMN "requiresAllocation" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "linkedLeaveTypeId" TEXT;

ALTER TABLE "leave_types"
    ADD CONSTRAINT "leave_types_linkedLeaveTypeId_fkey"
    FOREIGN KEY ("linkedLeaveTypeId") REFERENCES "leave_types"("id") ON DELETE SET NULL ON UPDATE CASCADE;
