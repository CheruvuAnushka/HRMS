-- AlterTable
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "allowedOfficeIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "sales_module_config" ADD COLUMN IF NOT EXISTS "gstApiKey" TEXT;
ALTER TABLE "sales_module_config" ADD COLUMN IF NOT EXISTS "gstApiUrl" TEXT;
