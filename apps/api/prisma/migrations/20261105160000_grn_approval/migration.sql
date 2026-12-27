CREATE TYPE "GrnStatus" AS ENUM ('PENDING_QC','PENDING_APPROVAL','APPROVED','REJECTED');
ALTER TABLE "GoodsReceipt" ADD COLUMN "status" "GrnStatus" NOT NULL DEFAULT 'PENDING_APPROVAL', ADD COLUMN "qcRequired" BOOLEAN NOT NULL DEFAULT false, ADD COLUMN "createdById" TEXT, ADD COLUMN "inspectedById" TEXT, ADD COLUMN "approvedById" TEXT, ADD COLUMN "approvedAt" TIMESTAMP(3), ADD COLUMN "rejectedReason" TEXT, ADD COLUMN "postedAt" TIMESTAMP(3);
-- Stop if old receipts exist: the reset should have removed all of them.
DO $$ BEGIN IF EXISTS(SELECT 1 FROM "GoodsReceipt") THEN RAISE EXCEPTION 'GoodsReceipt contains rows: reset/reconcile legacy receipts before applying this migration'; END IF; END $$;
