CREATE TYPE "BomRevisionStatus" AS ENUM ('DRAFT','ACTIVE','ARCHIVED');
CREATE TYPE "BomIssueMethod" AS ENUM ('MANUAL','BACKFLUSH');
CREATE TABLE "BomHeader" (
 "id" TEXT NOT NULL, "finishedItemId" TEXT NOT NULL, "revision" INTEGER NOT NULL,
 "status" "BomRevisionStatus" NOT NULL DEFAULT 'DRAFT', "baseQuantity" DECIMAL(18,6) NOT NULL,
 "notes" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL, "activatedAt" TIMESTAMP(3),
 CONSTRAINT "BomHeader_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "BomComponent" (
 "id" TEXT NOT NULL, "bomId" TEXT NOT NULL, "itemId" TEXT NOT NULL,
 "quantity" DECIMAL(18,6) NOT NULL, "unitName" TEXT NOT NULL,
 "factorToBase" DECIMAL(18,6) NOT NULL, "issueMethod" "BomIssueMethod" NOT NULL DEFAULT 'MANUAL',
 "sequence" INTEGER NOT NULL, CONSTRAINT "BomComponent_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "BomHeader_finishedItemId_revision_key" ON "BomHeader"("finishedItemId","revision");
CREATE INDEX "BomHeader_finishedItemId_status_idx" ON "BomHeader"("finishedItemId","status");
CREATE UNIQUE INDEX "BomComponent_bomId_sequence_key" ON "BomComponent"("bomId","sequence");
CREATE INDEX "BomComponent_itemId_idx" ON "BomComponent"("itemId");
ALTER TABLE "BomHeader" ADD CONSTRAINT "BomHeader_finishedItemId_fkey" FOREIGN KEY ("finishedItemId") REFERENCES "ItemMaster"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BomComponent" ADD CONSTRAINT "BomComponent_bomId_fkey" FOREIGN KEY ("bomId") REFERENCES "BomHeader"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BomComponent" ADD CONSTRAINT "BomComponent_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "ItemMaster"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
