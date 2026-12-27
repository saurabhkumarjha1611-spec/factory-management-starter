CREATE TABLE "FefoOverrideAudit" (
 "id" TEXT PRIMARY KEY, "document" TEXT NOT NULL, "lineReference" TEXT NOT NULL,
 "itemId" TEXT NOT NULL, "warehouseId" TEXT NOT NULL, "actorId" TEXT NOT NULL,
 "actorName" TEXT NOT NULL, "reason" TEXT NOT NULL, "recommended" JSONB NOT NULL,
 "selected" JSONB NOT NULL, "effectiveAt" TIMESTAMP(3) NOT NULL,
 "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "FefoOverrideAudit_recordedAt_idx" ON "FefoOverrideAudit"("recordedAt");
