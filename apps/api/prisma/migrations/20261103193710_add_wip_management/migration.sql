-- CreateEnum
CREATE TYPE "WipMovementType" AS ENUM ('SEND', 'RECEIVE', 'REJECT');

-- CreateTable
CREATE TABLE "FinishingParty" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contact" TEXT,
    "phone" TEXT,
    "address" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FinishingParty_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WipTransaction" (
    "id" TEXT NOT NULL,
    "partyId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "type" "WipMovementType" NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "transactionDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "challanNo" TEXT,
    "referenceNo" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WipTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FinishingParty_code_key" ON "FinishingParty"("code");

-- CreateIndex
CREATE INDEX "WipTransaction_partyId_productId_transactionDate_idx" ON "WipTransaction"("partyId", "productId", "transactionDate");

-- CreateIndex
CREATE INDEX "WipTransaction_type_transactionDate_idx" ON "WipTransaction"("type", "transactionDate");

-- AddForeignKey
ALTER TABLE "WipTransaction" ADD CONSTRAINT "WipTransaction_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "FinishingParty"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WipTransaction" ADD CONSTRAINT "WipTransaction_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
