import { api } from "./api";
import type {
  AdminAlertItem,
  AdminNotificationsOverviewResponse,
  CustomerNotificationItem,
  CustomerNotificationsResponse,
  PushConfigResponse,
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

export function updateCustomerNotificationPreferences(payload: {
  whatsappOptIn?: boolean;
  pushOptIn?: boolean;
}): Promise<{ message: string; preferences: { whatsappOptIn: boolean; pushOptIn: boolean } }> {
  return api.patch<{
    message: string;
    preferences: { whatsappOptIn: boolean; pushOptIn: boolean };
  }>("/notifications/preferences", payload);
}

export function fetchPushConfig(): Promise<PushConfigResponse> {
  return api.get<PushConfigResponse>("/notifications/push/config");
}

export function subscribeWebPush(subscription: {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}): Promise<{ message: string }> {
  return api.post<{ message: string }>("/notifications/push/subscribe", subscription);
}

export function unsubscribeWebPush(endpoint?: string): Promise<{ message: string }> {
  return api.post<{ message: string }>("/notifications/push/unsubscribe", { endpoint });
}

export function sendTestWebPush(): Promise<{
  message: string;
  sentCount: number;
  failedCount: number;
}> {
  return api.post<{ message: string; sentCount: number; failedCount: number }>(
    "/notifications/push/test"
  );
}

export function broadcastAdminWebPush(payload: {
  title: string;
  message: string;
  url?: string;
}): Promise<{
  message: string;
  recipientCount: number;
  sentCount: number;
  failedCount: number;
}> {
  return api.post<{
    message: string;
    recipientCount: number;
    sentCount: number;
    failedCount: number;
  }>("/admin/notifications/broadcast-push", payload);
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
