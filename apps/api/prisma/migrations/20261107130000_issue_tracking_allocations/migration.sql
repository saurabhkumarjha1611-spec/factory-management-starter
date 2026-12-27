CREATE TABLE "MaterialIssueTrackingAllocation" (
 "id" TEXT NOT NULL, "issueLineId" TEXT NOT NULL, "trackingKey" TEXT NOT NULL,
 "quantityBase" DECIMAL(16,4) NOT NULL, "returnedBaseQty" DECIMAL(16,4) NOT NULL DEFAULT 0,
 CONSTRAINT "MaterialIssueTrackingAllocation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "MaterialIssueTrackingAllocation_issueLineId_trackingKey_key" ON "MaterialIssueTrackingAllocation"("issueLineId","trackingKey");
ALTER TABLE "MaterialIssueTrackingAllocation" ADD CONSTRAINT "MaterialIssueTrackingAllocation_issueLineId_fkey" FOREIGN KEY ("issueLineId") REFERENCES "MaterialIssueLine"("id") ON DELETE CASCADE ON UPDATE CASCADE;
