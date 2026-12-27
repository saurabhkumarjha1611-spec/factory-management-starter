-- Add receipt-line purchasing rate and valuation without altering historical stock quantities.
-- Existing receipts receive zero rate/value because their original purchase prices are unknown.
ALTER TABLE "GoodsReceiptLine"
  ADD COLUMN "unitRate" DECIMAL(18,4) NOT NULL DEFAULT 0,
  ADD COLUMN "lineValue" DECIMAL(18,4) NOT NULL DEFAULT 0,
  ADD COLUMN "baseUnitRate" DECIMAL(18,6) NOT NULL DEFAULT 0;
