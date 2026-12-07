import { api } from "./api";
import type {
  AdminOrderRecord,
  AdminOrderStatusFilter,
  AdminOrdersResponse,
  AdminPaymentStatusFilter,
} from "../types/adminOrders";
import type { OrderStatus, PaymentStatus } from "../types/order";

export function fetchAdminOrders(params?: {
  page?: number;
  limit?: number;
  status?: AdminOrderStatusFilter;
  paymentStatus?: AdminPaymentStatusFilter;
  search?: string;
}): Promise<AdminOrdersResponse> {
  const qs = new URLSearchParams();
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  if (params?.status) qs.set("status", params.status);
  if (params?.paymentStatus) qs.set("paymentStatus", params.paymentStatus);
  if (params?.search?.trim()) qs.set("search", params.search.trim());
  const query = qs.toString();
  return api.get<AdminOrdersResponse>(`/admin/orders${query ? `?${query}` : ""}`);
}

export function fetchAdminOrderDetail(orderNumber: string): Promise<{ order: AdminOrderRecord }> {
  return api.get<{ order: AdminOrderRecord }>(`/admin/orders/${encodeURIComponent(orderNumber)}`);
}

export function updateAdminOrderStatus(
  orderNumber: string,
  payload: {
    status: OrderStatus;
    note?: string;
    rejectionReason?: string;
    cancellationReason?: string;
    estimatedDeliveryText?: string;
    internalNotes?: string;
    markAsPaid?: boolean;
  }
): Promise<{ message: string; order: AdminOrderRecord }> {
  return api.patch<{ message: string; order: AdminOrderRecord }>(
    `/admin/orders/${encodeURIComponent(orderNumber)}/status`,
    payload
  );
}

export function saveAdminOrderNotes(
  orderNumber: string,
  internalNotes: string
): Promise<{ message: string; order: AdminOrderRecord }> {
  return api.patch<{ message: string; order: AdminOrderRecord }>(
    `/admin/orders/${encodeURIComponent(orderNumber)}/notes`,
    { internalNotes }
  );
}

export function updateAdminOrderPaymentStatus(
  orderNumber: string,
  payload: { paymentStatus: PaymentStatus; note?: string }
): Promise<{ message: string; order: AdminOrderRecord }> {
  return api.patch<{ message: string; order: AdminOrderRecord }>(
    `/admin/orders/${encodeURIComponent(orderNumber)}/payment-status`,
    payload
  );
}

export function resolveAdminCancellationRequest(
  orderNumber: string,
  payload: { action: "APPROVE" | "DECLINE"; resolutionNote?: string; markRefunded?: boolean }
): Promise<{ message: string; order: AdminOrderRecord }> {
  return api.post<{ message: string; order: AdminOrderRecord }>(
    `/admin/orders/${encodeURIComponent(orderNumber)}/cancellation-request`,
    payload
  );
}
