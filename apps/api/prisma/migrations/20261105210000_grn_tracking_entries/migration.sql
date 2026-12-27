CREATE TABLE "GrnTrackingEntry" (
  "id" TEXT NOT NULL,
  "lineId" TEXT NOT NULL,
  "trackingKey" TEXT NOT NULL,
  "receivedBaseQty" DECIMAL(16,4) NOT NULL,
  "acceptedBaseQty" DECIMAL(16,4) NOT NULL DEFAULT 0,
  CONSTRAINT "GrnTrackingEntry_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "GrnTrackingEntry_lineId_trackingKey_key" ON "GrnTrackingEntry"("lineId", "trackingKey");
ALTER TABLE "GrnTrackingEntry" ADD CONSTRAINT "GrnTrackingEntry_lineId_fkey" FOREIGN KEY ("lineId") REFERENCES "GoodsReceiptLine"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE TABLE "PostedGrnTracking" (
  "id" TEXT NOT NULL,
  "lineId" TEXT NOT NULL,
  "itemId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "trackingKey" TEXT NOT NULL,
  "quantityBase" DECIMAL(16,4) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PostedGrnTracking_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PostedGrnTracking_lineId_trackingKey_key" ON "PostedGrnTracking"("lineId", "trackingKey");
CREATE INDEX "PostedGrnTracking_itemId_warehouseId_trackingKey_idx" ON "PostedGrnTracking"("itemId", "warehouseId", "trackingKey");
