-- AlterTable: add stock tracking to sales_product_catalog
ALTER TABLE "sales_product_catalog"
ADD COLUMN IF NOT EXISTS "stockQuantity" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "minStockLevel" DOUBLE PRECISION DEFAULT 0;

-- AlterTable: add dispatch fields to users
ALTER TABLE "users"
ADD COLUMN IF NOT EXISTS "isDispatchUser" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "isDispatchOnly" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "dispatchRole" TEXT,
ADD COLUMN IF NOT EXISTS "dispatchReportsToId" TEXT,
ADD COLUMN IF NOT EXISTS "canManageStock" BOOLEAN NOT NULL DEFAULT false;

-- AddForeignKey for users.dispatchReportsToId
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_dispatchReportsToId_fkey'
  ) THEN
    ALTER TABLE "users"
    ADD CONSTRAINT "users_dispatchReportsToId_fkey"
    FOREIGN KEY ("dispatchReportsToId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "users_dispatchReportsToId_idx" ON "users"("dispatchReportsToId");

-- CreateEnum: StockChangeType
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'StockChangeType') THEN
    CREATE TYPE "StockChangeType" AS ENUM ('DISPATCH', 'MANUAL_ADD', 'MANUAL_DEDUCT', 'RETURN', 'ADJUSTMENT');
  END IF;
END $$;

-- CreateEnum: DispatchOrderStatus
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'DispatchOrderStatus') THEN
    CREATE TYPE "DispatchOrderStatus" AS ENUM ('PENDING', 'PREPARING', 'READY_FOR_DISPATCH', 'DISPATCHED', 'DELIVERED', 'CANCELLED');
  END IF;
END $$;

-- CreateTable: dispatch_role_definitions
CREATE TABLE IF NOT EXISTS "dispatch_role_definitions" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
  "tenantId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "level" INTEGER NOT NULL,
  "description" TEXT,
  "isSystem" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "dispatch_role_definitions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "dispatch_role_definitions_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "dispatch_role_definitions_tenantId_code_key" ON "dispatch_role_definitions"("tenantId", "code");
CREATE INDEX IF NOT EXISTS "dispatch_role_definitions_tenantId_level_idx" ON "dispatch_role_definitions"("tenantId", "level");

-- CreateTable: dispatch_orders
CREATE TABLE IF NOT EXISTS "dispatch_orders" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
  "tenantId" TEXT NOT NULL,
  "quotationId" TEXT NOT NULL,
  "dealerId" TEXT,
  "orderNumber" TEXT NOT NULL,
  "status" "DispatchOrderStatus" NOT NULL DEFAULT 'PENDING',
  "assignedToId" TEXT,
  "coordinatorId" TEXT,
  "managerId" TEXT,
  "headId" TEXT,
  "dispatchedAt" TIMESTAMP(3),
  "deliveredAt" TIMESTAMP(3),
  "dispatchedThrough" TEXT,
  "transporterName" TEXT,
  "vehicleNumber" TEXT,
  "driverName" TEXT,
  "driverPhone" TEXT,
  "trackingNumber" TEXT,
  "shippingAddress" TEXT,
  "destination" TEXT,
  "invoiceNumber" TEXT,
  "invoiceDate" TIMESTAMP(3),
  "invoiceUrl" TEXT,
  "deliveryNoteNumber" TEXT,
  "deliveryNoteUrl" TEXT,
  "deliveryChallanNumber" TEXT,
  "deliveryChallanUrl" TEXT,
  "eWayBillNumber" TEXT,
  "eWayBillUrl" TEXT,
  "dispatchNotes" TEXT,
  "isStockDeducted" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "dispatch_orders_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "dispatch_orders_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "dispatch_orders_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "sales_quotations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "dispatch_orders_dealerId_fkey" FOREIGN KEY ("dealerId") REFERENCES "dealers"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "dispatch_orders_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "dispatch_orders_coordinatorId_fkey" FOREIGN KEY ("coordinatorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "dispatch_orders_managerId_fkey" FOREIGN KEY ("managerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "dispatch_orders_headId_fkey" FOREIGN KEY ("headId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "dispatch_orders_quotationId_key" ON "dispatch_orders"("quotationId");
CREATE UNIQUE INDEX IF NOT EXISTS "dispatch_orders_orderNumber_key" ON "dispatch_orders"("orderNumber");
CREATE INDEX IF NOT EXISTS "dispatch_orders_tenantId_idx" ON "dispatch_orders"("tenantId");
CREATE INDEX IF NOT EXISTS "dispatch_orders_status_idx" ON "dispatch_orders"("status");
CREATE INDEX IF NOT EXISTS "dispatch_orders_assignedToId_idx" ON "dispatch_orders"("assignedToId");
CREATE INDEX IF NOT EXISTS "dispatch_orders_coordinatorId_idx" ON "dispatch_orders"("coordinatorId");
CREATE INDEX IF NOT EXISTS "dispatch_orders_managerId_idx" ON "dispatch_orders"("managerId");
CREATE INDEX IF NOT EXISTS "dispatch_orders_headId_idx" ON "dispatch_orders"("headId");
CREATE INDEX IF NOT EXISTS "dispatch_orders_dealerId_idx" ON "dispatch_orders"("dealerId");
CREATE INDEX IF NOT EXISTS "dispatch_orders_createdAt_idx" ON "dispatch_orders"("createdAt");

-- CreateTable: dispatch_order_items
CREATE TABLE IF NOT EXISTS "dispatch_order_items" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
  "dispatchOrderId" TEXT NOT NULL,
  "productId" TEXT,
  "description" TEXT NOT NULL,
  "orderedQuantity" DOUBLE PRECISION NOT NULL DEFAULT 1,
  "dispatchedQuantity" DOUBLE PRECISION NOT NULL DEFAULT 1,
  "unit" TEXT NOT NULL DEFAULT 'Nos',
  "unitRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "totalAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "dispatch_order_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "dispatch_order_items_dispatchOrderId_fkey" FOREIGN KEY ("dispatchOrderId") REFERENCES "dispatch_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "dispatch_order_items_productId_fkey" FOREIGN KEY ("productId") REFERENCES "sales_product_catalog"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "dispatch_order_items_dispatchOrderId_idx" ON "dispatch_order_items"("dispatchOrderId");
CREATE INDEX IF NOT EXISTS "dispatch_order_items_productId_idx" ON "dispatch_order_items"("productId");

-- CreateTable: item_stock_movements
CREATE TABLE IF NOT EXISTS "item_stock_movements" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
  "tenantId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "dispatchOrderId" TEXT,
  "changeType" "StockChangeType" NOT NULL,
  "quantity" DOUBLE PRECISION NOT NULL,
  "previousStock" DOUBLE PRECISION NOT NULL,
  "newStock" DOUBLE PRECISION NOT NULL,
  "reason" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "item_stock_movements_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "item_stock_movements_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "item_stock_movements_productId_fkey" FOREIGN KEY ("productId") REFERENCES "sales_product_catalog"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "item_stock_movements_dispatchOrderId_fkey" FOREIGN KEY ("dispatchOrderId") REFERENCES "dispatch_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "item_stock_movements_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "item_stock_movements_tenantId_idx" ON "item_stock_movements"("tenantId");
CREATE INDEX IF NOT EXISTS "item_stock_movements_productId_idx" ON "item_stock_movements"("productId");
CREATE INDEX IF NOT EXISTS "item_stock_movements_dispatchOrderId_idx" ON "item_stock_movements"("dispatchOrderId");
CREATE INDEX IF NOT EXISTS "item_stock_movements_createdById_idx" ON "item_stock_movements"("createdById");
CREATE INDEX IF NOT EXISTS "item_stock_movements_createdAt_idx" ON "item_stock_movements"("createdAt");

-- Seed default dispatch roles for all existing tenants
INSERT INTO "dispatch_role_definitions" ("id", "tenantId", "code", "name", "level", "description", "isSystem", "isActive", "createdAt", "updatedAt")
SELECT 
  gen_random_uuid(),
  t.id,
  r.code,
  r.name,
  r.level,
  r.description,
  true,
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "tenants" t
CROSS JOIN (
  VALUES 
    ('DISPATCH_HEAD', 'Dispatch Head', 1, 'Head of Logistics & Warehouse Operations'),
    ('DISPATCH_MANAGER', 'Dispatch Manager', 2, 'Warehouse & Regional Fulfillment Manager'),
    ('DISPATCH_COORDINATOR', 'Dispatch Coordinator', 3, 'Dispatch & Challan Inward/Outward Coordinator'),
    ('DISPATCH_EXECUTIVE', 'Dispatch Executive', 4, 'Warehouse Packaging & Dispatch Floor Executive'),
    ('DELIVERY_AGENT', 'Delivery Agent / Driver', 5, 'Fleet Driver & On-Site Delivery Personnel')
) AS r(code, name, level, description)
ON CONFLICT ("tenantId", "code") DO NOTHING;
