CREATE TABLE "ProductionQcSpecification" (
 "id" TEXT PRIMARY KEY, "code" TEXT NOT NULL, "revision" INTEGER NOT NULL CHECK ("revision">0), "name" TEXT NOT NULL, "kind" "ItemKind" NOT NULL, "parameters" JSONB NOT NULL, "createdBy" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "ProductionQcSpecification_code_revision_key" UNIQUE ("code","revision")
);
CREATE TABLE "ProductionQcConfig" (
 "itemId" TEXT PRIMARY KEY REFERENCES "ItemMaster"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "specificationId" TEXT NOT NULL REFERENCES "ProductionQcSpecification"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "method" TEXT NOT NULL, "approvalRequired" BOOLEAN NOT NULL DEFAULT true, "updatedBy" TEXT NOT NULL, "updatedAt" TIMESTAMP(3) NOT NULL
);
