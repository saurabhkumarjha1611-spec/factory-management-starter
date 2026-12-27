CREATE TABLE "GenealogyReconciliation" (
 "id" TEXT NOT NULL PRIMARY KEY, "receiptId" TEXT NOT NULL REFERENCES "ProductionReceipt"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "status" TEXT NOT NULL DEFAULT 'PENDING' CHECK ("status" IN ('PENDING','APPROVED','REJECTED')),
 "issueLineIds" TEXT[] NOT NULL, "evidenceSnapshot" JSONB NOT NULL, "reason" TEXT NOT NULL,
 "effectiveAt" TIMESTAMP(3) NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "makerId" TEXT NOT NULL, "makerName" TEXT NOT NULL, "decidedAt" TIMESTAMP(3), "checkerId" TEXT, "checkerName" TEXT, "decisionReason" TEXT
);
CREATE INDEX "GenealogyReconciliation_receiptId_status_idx" ON "GenealogyReconciliation"("receiptId","status");
CREATE INDEX "GenealogyReconciliation_createdAt_idx" ON "GenealogyReconciliation"("createdAt");
CREATE UNIQUE INDEX "GenealogyReconciliation_one_pending" ON "GenealogyReconciliation"("receiptId") WHERE "status"='PENDING';
