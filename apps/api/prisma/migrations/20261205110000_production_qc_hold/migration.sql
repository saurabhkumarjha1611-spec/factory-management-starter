CREATE TABLE "ProductionQcInspection" (
 "id" TEXT NOT NULL PRIMARY KEY,
 "receiptId" TEXT NOT NULL UNIQUE REFERENCES "ProductionReceipt"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "specificationSnapshot" JSONB NOT NULL,
 "method" TEXT NOT NULL,
 "approvalRequired" BOOLEAN NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'PENDING',
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ProductionQcInspection_status_createdAt_idx" ON "ProductionQcInspection"("status", "createdAt");
