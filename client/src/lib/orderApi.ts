import { api } from "./api";
import type { OrderRecord, PlaceOrderPayload, PlaceOrderResponse } from "../types/order";

export function placeOrder(payload: PlaceOrderPayload): Promise<PlaceOrderResponse> {
  return api.post<PlaceOrderResponse>("/orders", payload, {
    headers: {
      "Idempotency-Key": payload.idempotencyKey,
    },
  });
}

export function fetchOrderConfirmation(orderNumber: string): Promise<{ order: OrderRecord }> {
  return api.get<{ order: OrderRecord }>(`/orders/${encodeURIComponent(orderNumber)}`);
}
