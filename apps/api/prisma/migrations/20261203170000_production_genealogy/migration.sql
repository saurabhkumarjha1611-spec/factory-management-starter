CREATE TABLE "ProductionGenealogyLink" (
 "id" TEXT NOT NULL PRIMARY KEY,
 "receiptId" TEXT NOT NULL REFERENCES "ProductionReceipt"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "issueLineId" TEXT NOT NULL REFERENCES "ProductionMaterialIssueLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "evidence" TEXT NOT NULL CHECK ("evidence" IN ('RECEIPT_BACKFLUSH','ORDER_CANDIDATE')),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "ProductionGenealogyLink_receiptId_issueLineId_key" ON "ProductionGenealogyLink"("receiptId","issueLineId");
CREATE INDEX "ProductionGenealogyLink_issueLineId_idx" ON "ProductionGenealogyLink"("issueLineId");
