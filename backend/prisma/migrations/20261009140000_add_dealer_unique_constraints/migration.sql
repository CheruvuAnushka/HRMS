-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "dealers_tenantId_phone_key" ON "dealers"("tenantId", "phone");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "dealers_tenantId_gstin_key" ON "dealers"("tenantId", "gstin");
