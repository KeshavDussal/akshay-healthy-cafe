import { api } from "./api";
import type {
  AdminAlertItem,
  AdminNotificationsOverviewResponse,
  CustomerNotificationItem,
  CustomerNotificationsResponse,
} from "../types/notifications";

export function fetchCustomerNotifications(params?: {
  page?: number;
  limit?: number;
  filter?: "ALL" | "UNREAD";
}): Promise<CustomerNotificationsResponse> {
  const qs = new URLSearchParams();
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  if (params?.filter) qs.set("filter", params.filter);
  const queryStr = qs.toString();
  return api.get<CustomerNotificationsResponse>(`/notifications${queryStr ? `?${queryStr}` : ""}`);
}

export function markAllCustomerNotificationsRead(): Promise<{ message: string }> {
  return api.patch<{ message: string }>("/notifications/read-all");
}

export function markCustomerNotificationRead(
  id: string
): Promise<{ notification: CustomerNotificationItem }> {
  return api.patch<{ notification: CustomerNotificationItem }>(
    `/notifications/${encodeURIComponent(id)}/read`
  );
}

export function updateCustomerNotificationPreferences(
  whatsappOptIn: boolean
): Promise<{ message: string; preferences: { whatsappOptIn: boolean } }> {
  return api.patch<{ message: string; preferences: { whatsappOptIn: boolean } }>(
    "/notifications/preferences",
    { whatsappOptIn }
  );
}

export function fetchAdminNotifications(params?: {
  channel?: string;
  status?: string;
  onlyUnread?: boolean;
}): Promise<AdminNotificationsOverviewResponse> {
  const qs = new URLSearchParams();
  if (params?.channel && params.channel !== "ALL") qs.set("channel", params.channel);
  if (params?.status && params.status !== "ALL") qs.set("status", params.status);
  if (params?.onlyUnread) qs.set("onlyUnread", "true");
  const queryStr = qs.toString();
  return api.get<AdminNotificationsOverviewResponse>(
    `/admin/notifications${queryStr ? `?${queryStr}` : ""}`
  );
}

export function markAllAdminNotificationsRead(): Promise<{ message: string }> {
  return api.patch<{ message: string }>("/admin/notifications/read-all");
}

export function markAdminNotificationRead(id: string): Promise<{ alert: AdminAlertItem }> {
  return api.patch<{ alert: AdminAlertItem }>(
    `/admin/notifications/${encodeURIComponent(id)}/read`
  );
}
