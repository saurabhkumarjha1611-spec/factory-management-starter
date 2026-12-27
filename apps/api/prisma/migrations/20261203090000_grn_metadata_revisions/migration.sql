CREATE TABLE "GrnRevision" (
 "id" TEXT PRIMARY KEY, "receiptId" TEXT NOT NULL REFERENCES "GoodsReceipt"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "number" INTEGER NOT NULL, "status" TEXT NOT NULL DEFAULT 'PENDING',
 "oldInvoice" TEXT, "oldNotes" TEXT, "newInvoice" TEXT, "newNotes" TEXT,
 "reason" TEXT NOT NULL, "createdById" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "effectiveAt" TIMESTAMP(3) NOT NULL, "decidedById" TEXT, "decidedAt" TIMESTAMP(3), "rejectionReason" TEXT,
 CONSTRAINT "GrnRevision_receiptId_number_key" UNIQUE ("receiptId", "number")
);
