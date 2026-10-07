-- Rename tables
ALTER TABLE "supplier_catalog_categories" RENAME TO "sales_supplier_catalog_categories";
ALTER TABLE "supplier_catalogs" RENAME TO "sales_supplier_catalogs";

-- Rename Primary Keys
ALTER TABLE "sales_supplier_catalog_categories" RENAME CONSTRAINT "supplier_catalog_categories_pkey" TO "sales_supplier_catalog_categories_pkey";
ALTER TABLE "sales_supplier_catalogs" RENAME CONSTRAINT "supplier_catalogs_pkey" TO "sales_supplier_catalogs_pkey";

-- Rename Foreign Keys
ALTER TABLE "sales_supplier_catalogs" RENAME CONSTRAINT "supplier_catalogs_categoryId_fkey" TO "sales_supplier_catalogs_categoryId_fkey";
ALTER TABLE "sales_supplier_catalogs" RENAME CONSTRAINT "supplier_catalogs_uploadedById_fkey" TO "sales_supplier_catalogs_uploadedById_fkey";

-- Add missing Foreign Keys for tenantId
ALTER TABLE "sales_supplier_catalog_categories" ADD CONSTRAINT "sales_supplier_catalog_categories_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sales_supplier_catalogs" ADD CONSTRAINT "sales_supplier_catalogs_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Create missing indexes that were omitted in the initial manual migration
CREATE INDEX "sales_supplier_catalog_categories_tenantId_idx" ON "sales_supplier_catalog_categories"("tenantId");
CREATE INDEX "sales_supplier_catalogs_tenantId_idx" ON "sales_supplier_catalogs"("tenantId");
CREATE INDEX "sales_supplier_catalogs_categoryId_idx" ON "sales_supplier_catalogs"("categoryId");
