ALTER TYPE "InventoryMovementType" ADD VALUE 'PRODUCTION_RECEIPT';
CREATE TABLE "ProductionReceipt" (
 "id" TEXT PRIMARY KEY, "receiptNumber" TEXT NOT NULL UNIQUE, "orderId" TEXT NOT NULL REFERENCES "ProductionOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "itemId" TEXT NOT NULL, "itemCode" TEXT NOT NULL, "itemName" TEXT NOT NULL, "warehouseId" TEXT NOT NULL, "warehouseCode" TEXT NOT NULL, "unit" TEXT NOT NULL,
 "quantityBase" DECIMAL(16,4) NOT NULL CHECK ("quantityBase">0), "postingDate" TIMESTAMP(3) NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "actorId" TEXT, "actorName" TEXT, "notes" TEXT
);
CREATE INDEX "ProductionReceipt_orderId_createdAt_idx" ON "ProductionReceipt"("orderId","createdAt");
CREATE TABLE "ProductionReceiptAllocation" (
 "id" TEXT PRIMARY KEY, "receiptId" TEXT NOT NULL REFERENCES "ProductionReceipt"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "trackingKey" TEXT NOT NULL, "quantityBase" DECIMAL(16,4) NOT NULL CHECK ("quantityBase">0), "manufacturedAt" TIMESTAMP(3) NOT NULL, "expiresAt" TIMESTAMP(3), UNIQUE("receiptId","trackingKey")
);
