CREATE TYPE "MaterialIssueStatus" AS ENUM ('PENDING_APPROVAL', 'POSTED', 'REJECTED');
ALTER TABLE "MaterialIssue"
  ADD COLUMN "approvalRequired" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "status" "MaterialIssueStatus" NOT NULL DEFAULT 'POSTED',
  ADD COLUMN "createdById" TEXT,
  ADD COLUMN "approvedById" TEXT,
  ADD COLUMN "approvedAt" TIMESTAMP(3),
  ADD COLUMN "postedAt" TIMESTAMP(3),
  ADD COLUMN "rejectedReason" TEXT;
-- Historical issues have already posted their stock movements.
UPDATE "MaterialIssue" SET "postedAt" = "createdAt" WHERE "postedAt" IS NULL;
