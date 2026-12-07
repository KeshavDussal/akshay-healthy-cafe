import { OrderStatus } from "@prisma/client";
import { AppError } from "../middleware/errorHandler.js";

export function getAllowedNextStatuses(
  currentStatus: OrderStatus,
  fulfillmentType: string
): OrderStatus[] {
  const isPickup = fulfillmentType === "PICKUP";

  switch (currentStatus) {
    case OrderStatus.PLACED:
      return [OrderStatus.ACCEPTED, OrderStatus.REJECTED, OrderStatus.CANCELLED];
    case OrderStatus.ACCEPTED:
      return [OrderStatus.PREPARING, OrderStatus.REJECTED, OrderStatus.CANCELLED];
    case OrderStatus.PREPARING:
      return [OrderStatus.READY_FOR_DELIVERY, OrderStatus.CANCELLED];
    case OrderStatus.READY_FOR_DELIVERY:
      return isPickup
        ? [OrderStatus.DELIVERED, OrderStatus.CANCELLED]
        : [OrderStatus.OUT_FOR_DELIVERY, OrderStatus.CANCELLED];
    case OrderStatus.OUT_FOR_DELIVERY:
      return [OrderStatus.DELIVERED, OrderStatus.CANCELLED];
    case OrderStatus.DELIVERED:
    case OrderStatus.CANCELLED:
    case OrderStatus.REJECTED:
      return [];
  }
}

export function validateStatusTransition(
  currentStatus: OrderStatus,
  targetStatus: OrderStatus,
  fulfillmentType: string
): void {
  if (currentStatus === targetStatus) {
    throw new AppError(`Order is already in status ${currentStatus}.`, 400);
  }

  const allowed = getAllowedNextStatuses(currentStatus, fulfillmentType);
  if (!allowed.includes(targetStatus)) {
    const allowedText =
      allowed.length > 0 ? allowed.join(", ") : "none (order is in terminal state)";
    throw new AppError(
      `Invalid status transition from ${currentStatus} to ${targetStatus} for ${fulfillmentType} order. Allowed next statuses: ${allowedText}.`,
      409
    );
  }
}
