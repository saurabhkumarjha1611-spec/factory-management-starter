ALTER TABLE "ItemMaster" ADD COLUMN "shelfLifePolicy" JSONB;
CREATE TABLE "ItemShelfLifeAudit" (
 "id" TEXT PRIMARY KEY, "itemId" TEXT NOT NULL REFERENCES "ItemMaster"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "previous" JSONB NOT NULL, "revised" JSONB NOT NULL, "reason" TEXT NOT NULL,
 "actorId" TEXT NOT NULL, "actorName" TEXT NOT NULL, "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ItemShelfLifeAudit_itemId_recordedAt_idx" ON "ItemShelfLifeAudit"("itemId", "recordedAt");
