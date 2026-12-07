-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('IN_APP', 'WHATSAPP', 'EMAIL', 'SMS');

-- CreateEnum
CREATE TYPE "NotificationAudience" AS ENUM ('CUSTOMER', 'ADMIN');

-- CreateEnum
CREATE TYPE "NotificationEventType" AS ENUM (
  'ORDER_PLACED',
  'ORDER_ACCEPTED',
  'ORDER_PREPARING',
  'ORDER_READY_FOR_DELIVERY',
  'ORDER_OUT_FOR_DELIVERY',
  'ORDER_DELIVERED',
  'ORDER_CANCELLED',
  'ORDER_REJECTED',
  'PAYMENT_CONFIRMED',
  'PAYMENT_REFUNDED',
  'SUBSCRIPTION_RENEWAL_REMINDER',
  'ADMIN_NEW_ORDER',
  'PARTY_ORDER_UPDATE',
  'LOYALTY_UPDATE',
  'GENERAL'
);

-- CreateEnum
CREATE TYPE "NotificationDeliveryStatus" AS ENUM ('SENT', 'FAILED', 'SKIPPED');

-- AlterTable
ALTER TABLE "CustomerNotification"
  ADD COLUMN "subscriptionId" TEXT,
  ADD COLUMN "eventType" "NotificationEventType" NOT NULL DEFAULT 'GENERAL',
  ADD COLUMN "channel" "NotificationChannel" NOT NULL DEFAULT 'IN_APP',
  ADD COLUMN "metadata" JSONB;

-- CreateTable
CREATE TABLE "AdminNotification" (
  "id" TEXT NOT NULL,
  "eventType" "NotificationEventType" NOT NULL DEFAULT 'ADMIN_NEW_ORDER',
  "orderId" TEXT,
  "orderNumber" TEXT,
  "title" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "metadata" JSONB,
  "isRead" BOOLEAN NOT NULL DEFAULT false,
  "readAt" TIMESTAMP(3),
  "readByAdminId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "AdminNotification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationDeliveryLog" (
  "id" TEXT NOT NULL,
  "eventType" "NotificationEventType" NOT NULL,
  "audience" "NotificationAudience" NOT NULL,
  "channel" "NotificationChannel" NOT NULL,
  "providerKey" TEXT NOT NULL,
  "recipientUserId" TEXT,
  "recipientPhone" TEXT,
  "orderId" TEXT,
  "orderNumber" TEXT,
  "subscriptionId" TEXT,
  "title" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "status" "NotificationDeliveryStatus" NOT NULL,
  "externalMessageId" TEXT,
  "errorMessage" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "NotificationDeliveryLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AdminNotification_isRead_createdAt_idx" ON "AdminNotification"("isRead", "createdAt");
CREATE INDEX "AdminNotification_eventType_createdAt_idx" ON "AdminNotification"("eventType", "createdAt");
CREATE INDEX "NotificationDeliveryLog_channel_status_createdAt_idx" ON "NotificationDeliveryLog"("channel", "status", "createdAt");
CREATE INDEX "NotificationDeliveryLog_orderNumber_idx" ON "NotificationDeliveryLog"("orderNumber");
CREATE INDEX "NotificationDeliveryLog_recipientUserId_createdAt_idx" ON "NotificationDeliveryLog"("recipientUserId", "createdAt");
