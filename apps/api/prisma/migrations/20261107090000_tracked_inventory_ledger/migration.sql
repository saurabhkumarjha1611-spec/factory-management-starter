CREATE TABLE "TrackedInventoryLedger" (
  "id" TEXT NOT NULL,
  "itemId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "trackingKey" TEXT NOT NULL,
  "movementType" TEXT NOT NULL,
  "quantityBase" DECIMAL(16,4) NOT NULL,
  "sourceType" TEXT NOT NULL,
  "sourceId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TrackedInventoryLedger_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TrackedInventoryLedger_sourceType_sourceId_trackingKey_key" ON "TrackedInventoryLedger"("sourceType","sourceId","trackingKey");
CREATE INDEX "TrackedInventoryLedger_itemId_warehouseId_trackingKey_createdAt_idx" ON "TrackedInventoryLedger"("itemId","warehouseId","trackingKey","createdAt");
-- Opening allocations represent EXISTING stock. Never create InventoryMovement rows here.
INSERT INTO "TrackedInventoryLedger" ("id","itemId","warehouseId","trackingKey","movementType","quantityBase","sourceType","sourceId","createdAt")
SELECT 'opening:' || o."id",o."itemId",o."warehouseId",o."trackingKey",'OPENING',o."quantityBase",'OPENING_ALLOCATION',o."id",o."createdAt"
FROM "OpeningTrackingAllocation" o
WHERE o."quantityBase" > 0
ON CONFLICT ("sourceType","sourceId","trackingKey") DO NOTHING;
-- Backfill already-approved GRN provenance; no additional warehouse stock is posted.
INSERT INTO "TrackedInventoryLedger" ("id","itemId","warehouseId","trackingKey","movementType","quantityBase","sourceType","sourceId","createdAt")
SELECT 'grn:' || p."id",p."itemId",p."warehouseId",p."trackingKey",'GRN_IN',p."quantityBase",'POSTED_GRN',p."lineId",p."createdAt"
FROM "PostedGrnTracking" p
WHERE p."quantityBase" > 0
ON CONFLICT ("sourceType","sourceId","trackingKey") DO NOTHING;
