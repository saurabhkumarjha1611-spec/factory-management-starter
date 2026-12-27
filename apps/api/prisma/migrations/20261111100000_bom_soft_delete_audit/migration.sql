ALTER TABLE "BomHeader" ADD COLUMN "deletedAt" TIMESTAMP(3), ADD COLUMN "deletedById" TEXT, ADD COLUMN "deletedByName" TEXT, ADD COLUMN "deletionReason" TEXT;
CREATE INDEX "BomHeader_deletedAt_idx" ON "BomHeader"("deletedAt");
