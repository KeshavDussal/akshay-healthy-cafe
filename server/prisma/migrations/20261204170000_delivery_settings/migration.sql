-- AlterTable DeliveryConfig
ALTER TABLE "DeliveryConfig"
ADD COLUMN "closureReason" TEXT,
ADD COLUMN "deliverySlots" JSONB,
ADD COLUMN "isDeliveryEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "isPickupEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "operatingDays" TEXT[] DEFAULT ARRAY['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']::TEXT[],
ADD COLUMN "pickupAddress" TEXT,
ADD COLUMN "servicePincodes" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- Populate sensible default PIN codes & pickup address on existing row
UPDATE "DeliveryConfig"
SET
  "servicePincodes" = ARRAY['560038', '560034', '560102', '560041', '560001']::TEXT[],
  "pickupAddress" = 'Akshav Home Kitchen, 12th Main Road, HAL 2nd Stage, Indiranagar, Bengaluru 560038'
WHERE "id" = 'default';

-- AlterTable CheckoutSession
ALTER TABLE "CheckoutSession"
ADD COLUMN "fulfillmentType" TEXT NOT NULL DEFAULT 'DELIVERY';
