CREATE TYPE "ItemKind" AS ENUM ('RAW_MATERIAL','PACKAGING','CONSUMABLE','SEMI_FINISHED','FINISHED_GOOD','SERVICE');
CREATE TABLE "ItemMaster" (
 "id" TEXT NOT NULL, "code" TEXT NOT NULL, "name" TEXT NOT NULL,
 "description" TEXT, "kind" "ItemKind" NOT NULL, "groupName" TEXT,
 "inventoryItem" BOOLEAN NOT NULL DEFAULT true, "purchaseItem" BOOLEAN NOT NULL DEFAULT true,
 "salesItem" BOOLEAN NOT NULL DEFAULT false, "inventoryUom" TEXT NOT NULL,
 "purchaseUom" TEXT, "salesUom" TEXT, "preferredSupplierId" TEXT,
 "defaultWarehouseId" TEXT, "minStock" DECIMAL(16,4) NOT NULL DEFAULT 0,
 "reorderPoint" DECIMAL(16,4) NOT NULL DEFAULT 0, "leadTimeDays" INTEGER NOT NULL DEFAULT 0,
 "hsnSac" TEXT, "barcode" TEXT, "active" BOOLEAN NOT NULL DEFAULT true,
 "legacyRawMaterialId" TEXT, "legacyProductId" TEXT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "ItemMaster_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "ItemUom" (
 "id" TEXT NOT NULL, "itemId" TEXT NOT NULL, "unitName" TEXT NOT NULL,
 "factorToBase" DECIMAL(18,6) NOT NULL,
 CONSTRAINT "ItemUom_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ItemMaster_code_key" ON "ItemMaster"("code");
CREATE UNIQUE INDEX "ItemMaster_legacyRawMaterialId_key" ON "ItemMaster"("legacyRawMaterialId");
CREATE UNIQUE INDEX "ItemMaster_legacyProductId_key" ON "ItemMaster"("legacyProductId");
CREATE INDEX "ItemMaster_name_idx" ON "ItemMaster"("name");
CREATE INDEX "ItemMaster_kind_active_idx" ON "ItemMaster"("kind","active");
CREATE UNIQUE INDEX "ItemUom_itemId_unitName_key" ON "ItemUom"("itemId","unitName");
ALTER TABLE "ItemUom" ADD CONSTRAINT "ItemUom_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "ItemMaster"("id") ON DELETE CASCADE ON UPDATE CASCADE;
