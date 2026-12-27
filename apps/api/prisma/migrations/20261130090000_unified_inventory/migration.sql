BEGIN;
ALTER TABLE "InventoryMovement" ADD COLUMN "itemId" TEXT;
ALTER TABLE "InventoryMovement" ALTER COLUMN "materialId" DROP NOT NULL;
ALTER TABLE "ProductionMaterialIssueLine" ALTER COLUMN "materialId" DROP NOT NULL;
UPDATE "InventoryMovement" m SET "itemId" = i.id FROM "ItemMaster" i WHERE m."materialId" = i."legacyRawMaterialId";
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "ItemMaster"(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_identity_check" CHECK ("itemId" IS NOT NULL OR "materialId" IS NOT NULL);
CREATE INDEX "InventoryMovement_itemId_warehouseId_createdAt_idx" ON "InventoryMovement"("itemId", "warehouseId", "createdAt");
-- Keep legacy writers compatible without duplicating movement rows.
CREATE FUNCTION sync_inventory_item_identity() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE mapped TEXT;
BEGIN
 IF NEW."materialId" IS NOT NULL THEN
   SELECT id INTO mapped FROM "ItemMaster" WHERE "legacyRawMaterialId" = NEW."materialId";
   IF NEW."itemId" IS NOT NULL AND NEW."itemId" IS DISTINCT FROM mapped THEN RAISE EXCEPTION 'Inventory item/material mismatch'; END IF;
   NEW."itemId" := mapped;
 ELSIF NEW."itemId" IS NOT NULL THEN
   SELECT "legacyRawMaterialId" INTO NEW."materialId" FROM "ItemMaster" WHERE id = NEW."itemId";
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER inventory_item_identity BEFORE INSERT OR UPDATE OF "materialId", "itemId" ON "InventoryMovement" FOR EACH ROW EXECUTE FUNCTION sync_inventory_item_identity();
COMMIT;
