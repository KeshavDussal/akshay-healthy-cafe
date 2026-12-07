-- Admin Order Management: internal kitchen preparation notes, explicit rejection reason,
-- and customer cancellation request tracking/resolution fields on Order.

ALTER TABLE "Order"
  ADD COLUMN IF NOT EXISTS "internalNotes" TEXT,
  ADD COLUMN IF NOT EXISTS "rejectionReason" TEXT,
  ADD COLUMN IF NOT EXISTS "cancellationRequestStatus" TEXT,
  ADD COLUMN IF NOT EXISTS "cancellationRequestReason" TEXT,
  ADD COLUMN IF NOT EXISTS "cancellationRequestedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "cancellationResolvedNote" TEXT;

CREATE INDEX IF NOT EXISTS "Order_cancellationRequestStatus_idx"
  ON "Order"("cancellationRequestStatus");
