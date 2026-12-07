-- CreateEnum
CREATE TYPE "PartyOrderStatus" AS ENUM ('PENDING_REVIEW', 'QUOTED', 'APPROVED', 'CONVERTED', 'REJECTED', 'CANCELLED');

-- CreateTable
CREATE TABLE "PartyOrderRequest" (
    "id" TEXT NOT NULL,
    "requestNumber" TEXT NOT NULL,
    "userId" TEXT,
    "status" "PartyOrderStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "customerName" TEXT NOT NULL,
    "customerEmail" TEXT NOT NULL,
    "customerPhone" TEXT NOT NULL,
    "eventType" TEXT,
    "guestCount" INTEGER NOT NULL,
    "eventDate" TEXT NOT NULL,
    "eventTimeSlot" TEXT,
    "fulfillmentType" TEXT NOT NULL DEFAULT 'DELIVERY',
    "deliveryAddressJson" JSONB,
    "pickupAddressSnapshot" TEXT,
    "specialRequirements" TEXT,
    "indicativeSubtotal" INTEGER NOT NULL,
    "indicativeTotal" INTEGER NOT NULL,
    "customQuotedAmount" INTEGER,
    "customDeliveryFee" INTEGER NOT NULL DEFAULT 0,
    "finalQuotedTotal" INTEGER,
    "pricingNotes" TEXT,
    "adminNotes" TEXT,
    "rejectionReason" TEXT,
    "autoAccepted" BOOLEAN NOT NULL DEFAULT false,
    "approvedAt" TIMESTAMP(3),
    "rejectedAt" TIMESTAMP(3),
    "convertedOrderId" TEXT,
    "convertedOrderNumber" TEXT,
    "convertedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PartyOrderRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PartyOrderItem" (
    "id" TEXT NOT NULL,
    "partyOrderId" TEXT NOT NULL,
    "productId" TEXT,
    "productName" TEXT NOT NULL,
    "productSlug" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "dietType" "DietType" NOT NULL DEFAULT 'VEG',
    "variantId" TEXT,
    "variantLabel" TEXT,
    "quantity" INTEGER NOT NULL,
    "indicativeUnitPrice" INTEGER NOT NULL,
    "indicativeLineTotal" INTEGER NOT NULL,

    CONSTRAINT "PartyOrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PartyOrderRequest_requestNumber_key" ON "PartyOrderRequest"("requestNumber");

-- CreateIndex
CREATE UNIQUE INDEX "PartyOrderRequest_convertedOrderId_key" ON "PartyOrderRequest"("convertedOrderId");

-- CreateIndex
CREATE INDEX "PartyOrderRequest_userId_createdAt_idx" ON "PartyOrderRequest"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "PartyOrderRequest_status_eventDate_idx" ON "PartyOrderRequest"("status", "eventDate");

-- CreateIndex
CREATE INDEX "PartyOrderItem_partyOrderId_idx" ON "PartyOrderItem"("partyOrderId");

-- AddForeignKey
ALTER TABLE "PartyOrderRequest" ADD CONSTRAINT "PartyOrderRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartyOrderRequest" ADD CONSTRAINT "PartyOrderRequest_convertedOrderId_fkey" FOREIGN KEY ("convertedOrderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartyOrderItem" ADD CONSTRAINT "PartyOrderItem_partyOrderId_fkey" FOREIGN KEY ("partyOrderId") REFERENCES "PartyOrderRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
