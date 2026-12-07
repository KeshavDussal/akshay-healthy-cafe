import { NotificationAudience, NotificationChannel, OrderStatus, Prisma } from "@prisma/client";
import type { NormalizedDeliveryConfig } from "./deliverySettings.js";
import {
  buildRichOrderStatusCopy,
  dispatchNotification,
  mapOrderStatusToEventType,
} from "./notifications.js";

export interface OrderStatusStep {
  status: OrderStatus;
  label: string;
  description: string;
}

export const DELIVERY_PROGRESSION_STEPS: OrderStatusStep[] = [
  { status: OrderStatus.PLACED, label: "Order Placed", description: "Received by kitchen" },
  { status: OrderStatus.ACCEPTED, label: "Accepted", description: "Confirmed by kitchen" },
  {
    status: OrderStatus.PREPARING,
    label: "Preparing Fresh",
    description: "Cooked fresh to order",
  },
  {
    status: OrderStatus.READY_FOR_DELIVERY,
    label: "Packed & Ready",
    description: "Sealed for dispatch",
  },
  {
    status: OrderStatus.OUT_FOR_DELIVERY,
    label: "Out for Delivery",
    description: "Rider on the way",
  },
  { status: OrderStatus.DELIVERED, label: "Delivered", description: "Enjoy your healthy meal!" },
];

export const PICKUP_PROGRESSION_STEPS: OrderStatusStep[] = [
  { status: OrderStatus.PLACED, label: "Order Placed", description: "Received by kitchen" },
  { status: OrderStatus.ACCEPTED, label: "Accepted", description: "Confirmed by kitchen" },
  {
    status: OrderStatus.PREPARING,
    label: "Preparing Fresh",
    description: "Cooked fresh to order",
  },
  {
    status: OrderStatus.READY_FOR_DELIVERY,
    label: "Ready for Pickup",
    description: "Ready at kitchen counter",
  },
  { status: OrderStatus.DELIVERED, label: "Picked Up", description: "Completed" },
];

export function getNotificationCopyForStatus(
  status: OrderStatus,
  orderNumber: string
): { title: string; message: string } {
  switch (status) {
    case OrderStatus.PLACED:
      return {
        title: `Order ${orderNumber} Placed`,
        message: `Your order ${orderNumber} has been received by Akshav Healthy Cafe.`,
      };
    case OrderStatus.ACCEPTED:
      return {
        title: `Order ${orderNumber} Accepted`,
        message: `Our kitchen accepted order ${orderNumber} and queued your batch.`,
      };
    case OrderStatus.PREPARING:
      return {
        title: `Preparing Order ${orderNumber}`,
        message: `Your fresh ingredients are being prepared right now.`,
      };
    case OrderStatus.READY_FOR_DELIVERY:
      return {
        title: `Order ${orderNumber} Ready`,
        message: `Order ${orderNumber} is freshly packed and ready for dispatch or pickup.`,
      };
    case OrderStatus.OUT_FOR_DELIVERY:
      return {
        title: `Order ${orderNumber} Out for Delivery`,
        message: `Your healthy meal is on its way to you now.`,
      };
    case OrderStatus.DELIVERED:
      return {
        title: `Order ${orderNumber} Delivered`,
        message: `Order ${orderNumber} has been completed. Wishing you clean nourishment!`,
      };
    case OrderStatus.CANCELLED:
      return {
        title: `Order ${orderNumber} Cancelled`,
        message: `Order ${orderNumber} has been cancelled.`,
      };
    case OrderStatus.REJECTED:
      return {
        title: `Order ${orderNumber} Rejected`,
        message: `Kitchen was unable to fulfill order ${orderNumber}. Please contact us on WhatsApp if needed.`,
      };
  }
}

export function buildWhatsappOrderUrl(
  whatsappNumber: string,
  orderNumber: string,
  cafeName: string
): string {
  const digits = whatsappNumber.replace(/\D/g, "") || "917972413759";
  const text = encodeURIComponent(
    `Hello ${cafeName}, I have a question about my order ${orderNumber}.`
  );
  return `https://wa.me/${digits}?text=${text}`;
}

export function evaluateCancellationEligibility(
  orderStatus: OrderStatus,
  config: NormalizedDeliveryConfig
): { canCancel: boolean; reason: string } {
  if (!config.allowOrderCancellation) {
    return {
      canCancel: false,
      reason: "Order cancellation is currently disabled by the kitchen.",
    };
  }

  if (orderStatus === OrderStatus.CANCELLED || orderStatus === OrderStatus.REJECTED) {
    return {
      canCancel: false,
      reason: `Order is already ${orderStatus.toLowerCase()}.`,
    };
  }

  if (orderStatus === OrderStatus.DELIVERED) {
    return {
      canCancel: false,
      reason: "Delivered orders cannot be cancelled.",
    };
  }

  if (!config.cancellableStatuses.includes(orderStatus)) {
    return {
      canCancel: false,
      reason: `Cancellation is only allowed while order is ${config.cancellableStatuses.join(" or ")} (current: ${orderStatus}).`,
    };
  }

  return {
    canCancel: true,
    reason: `Eligible for cancellation while status is ${config.cancellableStatuses.join(" or ")}.`,
  };
}

export async function recordOrderStatusTransition(
  tx: Prisma.TransactionClient,
  params: {
    orderId: string;
    orderNumber: string;
    userId: string;
    status: OrderStatus;
    fulfillmentType?: string | null;
    customerPhone?: string | null;
    note?: string;
  }
) {
  const richCopy = buildRichOrderStatusCopy({
    status: params.status,
    orderNumber: params.orderNumber,
    fulfillmentType: params.fulfillmentType,
    note: params.note,
  });

  await tx.orderStatusHistory.create({
    data: {
      orderId: params.orderId,
      status: params.status,
      note: params.note ?? richCopy.message,
    },
  });

  await dispatchNotification({
    db: tx,
    eventType: mapOrderStatusToEventType(params.status),
    audience: NotificationAudience.CUSTOMER,
    channels: [NotificationChannel.IN_APP, NotificationChannel.WHATSAPP],
    recipientUserId: params.userId,
    recipientPhone: params.customerPhone,
    orderId: params.orderId,
    orderNumber: params.orderNumber,
    status: params.status,
    title: richCopy.title,
    message: richCopy.message,
    templateName: richCopy.templateName,
    templateParams: [params.orderNumber, params.status],
  });
}
