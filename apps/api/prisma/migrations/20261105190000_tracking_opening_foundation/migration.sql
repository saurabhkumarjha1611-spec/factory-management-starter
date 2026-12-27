CREATE TYPE "ItemTrackingMethod" AS ENUM ('NONE', 'BATCH', 'SERIAL');
ALTER TABLE "ItemMaster" ADD COLUMN "trackingMethod" "ItemTrackingMethod" NOT NULL DEFAULT 'NONE';
CREATE TABLE "OpeningTrackingAllocation" (
  "id" TEXT NOT NULL,
  "itemId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "trackingKey" TEXT NOT NULL,
  "quantityBase" DECIMAL(16,4) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OpeningTrackingAllocation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "OpeningTrackingAllocation_itemId_warehouseId_trackingKey_key" ON "OpeningTrackingAllocation"("itemId", "warehouseId", "trackingKey");
CREATE INDEX "OpeningTrackingAllocation_itemId_warehouseId_idx" ON "OpeningTrackingAllocation"("itemId", "warehouseId");
ALTER TABLE "OpeningTrackingAllocation" ADD CONSTRAINT "OpeningTrackingAllocation_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "ItemMaster"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OpeningTrackingAllocation" ADD CONSTRAINT "OpeningTrackingAllocation_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
