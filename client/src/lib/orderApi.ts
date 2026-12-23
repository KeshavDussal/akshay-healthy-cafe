import { api } from "./api";
import type {
  CancelOrderResponse,
  OrderHistoryFilter,
  OrderNotificationsResponse,
  OrderTrackingRecord,
  PaginatedOrdersResponse,
  PlaceOrderPayload,
  PlaceOrderResponse,
  RateOrderResponse,
  ReorderResponse,
} from "../types/order";

export function placeOrder(payload: PlaceOrderPayload): Promise<PlaceOrderResponse> {
  return api.post<PlaceOrderResponse>("/orders", payload, {
    headers: {
      "Idempotency-Key": payload.idempotencyKey,
    },
  });
}

export function fetchOrderConfirmation(
  orderNumber: string
): Promise<{ order: OrderTrackingRecord }> {
  return api.get<{ order: OrderTrackingRecord }>(`/orders/${encodeURIComponent(orderNumber)}`);
}

export function fetchMyOrders(params?: {
  page?: number;
  limit?: number;
  filter?: OrderHistoryFilter;
}): Promise<PaginatedOrdersResponse> {
  const qs = new URLSearchParams();
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  if (params?.filter) qs.set("filter", params.filter);
  const query = qs.toString();
  return api.get<PaginatedOrdersResponse>(`/orders${query ? `?${query}` : ""}`);
}

export function fetchOrderDetails(orderNumber: string): Promise<{ order: OrderTrackingRecord }> {
  return api.get<{ order: OrderTrackingRecord }>(`/orders/${encodeURIComponent(orderNumber)}`);
}

export function cancelMyOrder(orderNumber: string, reason?: string): Promise<CancelOrderResponse> {
  return api.post<CancelOrderResponse>(`/orders/${encodeURIComponent(orderNumber)}/cancel`, {
    reason: reason?.trim() || undefined,
  });
}

export function requestOrderCancellation(
  orderNumber: string,
  reason: string
): Promise<CancelOrderResponse> {
  return api.post<CancelOrderResponse>(
    `/orders/${encodeURIComponent(orderNumber)}/request-cancellation`,
    {
      reason: reason.trim(),
    }
  );
}

export function reorderPastOrder(orderNumber: string): Promise<ReorderResponse> {
  return api.post<ReorderResponse>(`/orders/${encodeURIComponent(orderNumber)}/reorder`, {});
}

export function rateDeliveredOrder(
  orderNumber: string,
  payload: { rating: number; comment?: string | null }
): Promise<RateOrderResponse> {
  return api.post<RateOrderResponse>(`/orders/${encodeURIComponent(orderNumber)}/rating`, payload);
}

export function fetchOrderNotifications(): Promise<OrderNotificationsResponse> {
  return api.get<OrderNotificationsResponse>("/orders/notifications");
}

export function markAllNotificationsRead(): Promise<{ message: string }> {
  return api.patch<{ message: string }>("/orders/notifications/read-all", {});
}

export function markNotificationRead(id: string): Promise<{ notification: { id: string } }> {
  return api.patch<{ notification: { id: string } }>(
    `/orders/notifications/${encodeURIComponent(id)}/read`,
    {}
  );
}
