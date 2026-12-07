-- CreateEnum
CREATE TYPE "SubscriptionType" AS ENUM ('WEEKLY_SNACK', 'MONTHLY_SNACK', 'WEEKLY_BREAKFAST');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('ACTIVE', 'PAUSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SubscriptionDeliveryStatus" AS ENUM ('SCHEDULED', 'DELIVERED', 'SKIPPED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SubscriptionMandateStatus" AS ENUM ('NONE', 'MANUAL_RENEWAL_ONLY', 'AUTHORIZED_FUTURE');

-- CreateTable
CREATE TABLE "SubscriptionPackage" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "type" "SubscriptionType" NOT NULL,
    "badgeText" TEXT,
    "description" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "compareAtPrice" INTEGER,
    "durationDays" INTEGER NOT NULL,
    "deliveriesPerCycle" INTEGER NOT NULL,
    "includedItems" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "defaultDeliveryDays" TEXT[] DEFAULT ARRAY['MON', 'WED', 'FRI']::TEXT[],
    "defaultDeliverySlot" TEXT NOT NULL DEFAULT 'MORNING_08_10',
    "imageUrl" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SubscriptionPackage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerSubscription" (
    "id" TEXT NOT NULL,
    "subscriptionNumber" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'ACTIVE',
    "fulfillmentType" TEXT NOT NULL DEFAULT 'DELIVERY',
    "addressId" TEXT,
    "addressSnapshot" JSONB,
    "pickupAddressSnapshot" TEXT,
    "deliveryDays" TEXT[] DEFAULT ARRAY['MON', 'WED', 'FRI']::TEXT[],
    "deliverySlot" TEXT NOT NULL DEFAULT 'MORNING_08_10',
    "deliverySlotLabel" TEXT NOT NULL,
    "deliveryInstructions" TEXT,
    "pricePerCycle" INTEGER NOT NULL,
    "durationDays" INTEGER NOT NULL,
    "currentPeriodStart" TIMESTAMP(3) NOT NULL,
    "nextRenewalDate" TIMESTAMP(3) NOT NULL,
    "pausedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "cancellationReason" TEXT,
    "autoRenew" BOOLEAN NOT NULL DEFAULT false,
    "mandateStatus" "SubscriptionMandateStatus" NOT NULL DEFAULT 'MANUAL_RENEWAL_ONLY',
    "mandateAuthorized" BOOLEAN NOT NULL DEFAULT false,
    "preferredPaymentMethod" "PaymentMethod" NOT NULL DEFAULT 'UPI_ON_DELIVERY',
    "lastReminderSentAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomerSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubscriptionPayment" (
    "id" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "cycleNumber" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "paymentMethod" "PaymentMethod" NOT NULL,
    "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "billingMode" TEXT NOT NULL DEFAULT 'MANUAL_RENEWAL',
    "mandateAuthorized" BOOLEAN NOT NULL DEFAULT false,
    "billingPeriodStart" TIMESTAMP(3) NOT NULL,
    "billingPeriodEnd" TIMESTAMP(3) NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "paidAt" TIMESTAMP(3),
    "referenceNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SubscriptionPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubscriptionDelivery" (
    "id" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "scheduledDate" TIMESTAMP(3) NOT NULL,
    "dayCode" TEXT NOT NULL,
    "slotId" TEXT NOT NULL,
    "slotLabel" TEXT NOT NULL,
    "status" "SubscriptionDeliveryStatus" NOT NULL DEFAULT 'SCHEDULED',
    "note" TEXT,
    "deliveredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SubscriptionDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubscriptionReminderLog" (
    "id" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "channel" TEXT NOT NULL DEFAULT 'IN_APP',
    "message" TEXT NOT NULL,
    "renewalDateSnapshot" TIMESTAMP(3) NOT NULL,
    "sentByAdminId" TEXT,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubscriptionReminderLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SubscriptionPackage_slug_key" ON "SubscriptionPackage"("slug");

-- CreateIndex
CREATE INDEX "SubscriptionPackage_isActive_sortOrder_idx" ON "SubscriptionPackage"("isActive", "sortOrder");

-- CreateIndex
CREATE INDEX "SubscriptionPackage_type_idx" ON "SubscriptionPackage"("type");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerSubscription_subscriptionNumber_key" ON "CustomerSubscription"("subscriptionNumber");

-- CreateIndex
CREATE INDEX "CustomerSubscription_userId_status_idx" ON "CustomerSubscription"("userId", "status");

-- CreateIndex
CREATE INDEX "CustomerSubscription_status_nextRenewalDate_idx" ON "CustomerSubscription"("status", "nextRenewalDate");

-- CreateIndex
CREATE INDEX "SubscriptionPayment_subscriptionId_cycleNumber_idx" ON "SubscriptionPayment"("subscriptionId", "cycleNumber");

-- CreateIndex
CREATE INDEX "SubscriptionPayment_userId_createdAt_idx" ON "SubscriptionPayment"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "SubscriptionPayment_paymentStatus_idx" ON "SubscriptionPayment"("paymentStatus");

-- CreateIndex
CREATE INDEX "SubscriptionDelivery_subscriptionId_scheduledDate_idx" ON "SubscriptionDelivery"("subscriptionId", "scheduledDate");

-- CreateIndex
CREATE INDEX "SubscriptionDelivery_status_scheduledDate_idx" ON "SubscriptionDelivery"("status", "scheduledDate");

-- CreateIndex
CREATE INDEX "SubscriptionReminderLog_subscriptionId_sentAt_idx" ON "SubscriptionReminderLog"("subscriptionId", "sentAt");

-- CreateIndex
CREATE INDEX "SubscriptionReminderLog_userId_sentAt_idx" ON "SubscriptionReminderLog"("userId", "sentAt");

-- AddForeignKey
ALTER TABLE "CustomerSubscription" ADD CONSTRAINT "CustomerSubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerSubscription" ADD CONSTRAINT "CustomerSubscription_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "SubscriptionPackage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerSubscription" ADD CONSTRAINT "CustomerSubscription_addressId_fkey" FOREIGN KEY ("addressId") REFERENCES "Address"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionPayment" ADD CONSTRAINT "SubscriptionPayment_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "CustomerSubscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionPayment" ADD CONSTRAINT "SubscriptionPayment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionDelivery" ADD CONSTRAINT "SubscriptionDelivery_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "CustomerSubscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionReminderLog" ADD CONSTRAINT "SubscriptionReminderLog_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "CustomerSubscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionReminderLog" ADD CONSTRAINT "SubscriptionReminderLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
