-- Stage 3B.3: Preserve resource quantity calculation modes on BOM and production order snapshots.
CREATE TYPE "ResourceQuantityMode" AS ENUM ('FIXED', 'PROPORTIONAL');
ALTER TABLE "BomComponent" ADD COLUMN "resourceQuantityMode" "ResourceQuantityMode" NOT NULL DEFAULT 'FIXED';
ALTER TABLE "ProductionOrderLine" ADD COLUMN "resourceQuantityMode" "ResourceQuantityMode" NOT NULL DEFAULT 'FIXED';
-- Existing resource lines become fixed; correct existing production-order quantities.
UPDATE "ProductionOrderLine" SET "requiredQuantity" = "quantityPerBom" WHERE "rowType" = 'RESOURCE';
