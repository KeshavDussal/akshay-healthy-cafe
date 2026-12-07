import { api } from "./api";
import type { PaymentMethod, PaymentStatus } from "../types/order";
import type {
  AdminPackagePayload,
  AdminSubscriptionOverviewResponse,
  CreateSubscriptionPayload,
  CustomerSubscriptionRecord,
  MySubscriptionsResponse,
  PublicPackagesResponse,
  SubscriptionDeliveryStatus,
  SubscriptionPackageRecord,
  SubscriptionPaymentRecord,
  SubscriptionType,
} from "../types/subscriptions";

// ============================================================================
// Customer & Public Subscription APIs
// ============================================================================

export function fetchPublicSubscriptionPackages(): Promise<PublicPackagesResponse> {
  return api.get<PublicPackagesResponse>("/subscriptions/packages");
}

export function fetchMySubscriptions(): Promise<MySubscriptionsResponse> {
  return api.get<MySubscriptionsResponse>("/subscriptions/my");
}

export function createCustomerSubscription(
  payload: CreateSubscriptionPayload
): Promise<{ message: string; subscription: CustomerSubscriptionRecord }> {
  return api.post<{ message: string; subscription: CustomerSubscriptionRecord }>(
    "/subscriptions",
    payload
  );
}

export function pauseCustomerSubscription(
  id: string
): Promise<{ message: string; subscription: CustomerSubscriptionRecord }> {
  return api.post<{ message: string; subscription: CustomerSubscriptionRecord }>(
    `/subscriptions/${encodeURIComponent(id)}/pause`,
    {}
  );
}

export function resumeCustomerSubscription(
  id: string
): Promise<{ message: string; subscription: CustomerSubscriptionRecord }> {
  return api.post<{ message: string; subscription: CustomerSubscriptionRecord }>(
    `/subscriptions/${encodeURIComponent(id)}/resume`,
    {}
  );
}

export function cancelCustomerSubscription(
  id: string,
  reason?: string
): Promise<{ message: string; subscription: CustomerSubscriptionRecord }> {
  return api.post<{ message: string; subscription: CustomerSubscriptionRecord }>(
    `/subscriptions/${encodeURIComponent(id)}/cancel`,
    reason ? { reason } : {}
  );
}

export function updateCustomerSubscriptionSchedule(
  id: string,
  payload: {
    deliveryDays: string[];
    deliverySlot: string;
    fulfillmentType?: "DELIVERY" | "PICKUP";
    addressId?: string | null;
    deliveryInstructions?: string | null;
    preferredPaymentMethod?: PaymentMethod;
  }
): Promise<{ message: string; subscription: CustomerSubscriptionRecord }> {
  return api.patch<{ message: string; subscription: CustomerSubscriptionRecord }>(
    `/subscriptions/${encodeURIComponent(id)}/schedule`,
    payload
  );
}

export function updateCustomerDeliveryDrop(
  subscriptionId: string,
  deliveryId: string,
  action: "SKIP" | "RESTORE"
): Promise<{ message: string; subscription: CustomerSubscriptionRecord }> {
  return api.patch<{ message: string; subscription: CustomerSubscriptionRecord }>(
    `/subscriptions/${encodeURIComponent(subscriptionId)}/deliveries/${encodeURIComponent(deliveryId)}`,
    { action }
  );
}

export function renewCustomerSubscription(
  id: string,
  paymentMethod?: PaymentMethod
): Promise<{ message: string; subscription: CustomerSubscriptionRecord }> {
  return api.post<{ message: string; subscription: CustomerSubscriptionRecord }>(
    `/subscriptions/${encodeURIComponent(id)}/renew`,
    {
      paymentMethod,
      autoRenew: false,
      confirmManualRenewal: true,
    }
  );
}

// ============================================================================
// Admin Subscription Management APIs
// ============================================================================

export function fetchAdminSubscriptionOverview(params?: {
  search?: string;
  status?: "ALL" | "ACTIVE" | "PAUSED" | "CANCELLED";
  type?: "ALL" | SubscriptionType;
  dueSoon?: boolean;
  paymentStatus?: "ALL" | PaymentStatus;
}): Promise<AdminSubscriptionOverviewResponse> {
  const qs = new URLSearchParams();
  if (params?.search?.trim()) qs.set("search", params.search.trim());
  if (params?.status && params.status !== "ALL") qs.set("status", params.status);
  if (params?.type && params.type !== "ALL") qs.set("type", params.type);
  if (params?.dueSoon) qs.set("dueSoon", "true");
  if (params?.paymentStatus && params.paymentStatus !== "ALL") {
    qs.set("paymentStatus", params.paymentStatus);
  }
  const query = qs.toString();
  return api.get<AdminSubscriptionOverviewResponse>(
    `/admin/subscriptions/overview${query ? `?${query}` : ""}`
  );
}

export function createAdminSubscriptionPackage(
  payload: AdminPackagePayload
): Promise<{ message: string; package: SubscriptionPackageRecord }> {
  return api.post<{ message: string; package: SubscriptionPackageRecord }>(
    "/admin/subscriptions/packages",
    payload
  );
}

export function updateAdminSubscriptionPackage(
  id: string,
  payload: Partial<AdminPackagePayload>
): Promise<{ message: string; package: SubscriptionPackageRecord }> {
  return api.patch<{ message: string; package: SubscriptionPackageRecord }>(
    `/admin/subscriptions/packages/${encodeURIComponent(id)}`,
    payload
  );
}

export function adminUpdateSubscriptionStatus(
  id: string,
  action: "PAUSE" | "RESUME" | "CANCEL",
  reason?: string
): Promise<{ message: string; subscription: CustomerSubscriptionRecord }> {
  return api.patch<{ message: string; subscription: CustomerSubscriptionRecord }>(
    `/admin/subscriptions/${encodeURIComponent(id)}/status`,
    { action, reason }
  );
}

export function adminUpdateRenewalDate(
  id: string,
  nextRenewalDate: string,
  notes?: string
): Promise<{ message: string; subscription: CustomerSubscriptionRecord }> {
  return api.patch<{ message: string; subscription: CustomerSubscriptionRecord }>(
    `/admin/subscriptions/${encodeURIComponent(id)}/renewal-date`,
    { nextRenewalDate, notes }
  );
}

export function adminUpdateSubscriptionSchedule(
  id: string,
  payload: {
    deliveryDays: string[];
    deliverySlot: string;
    deliveryInstructions?: string | null;
  }
): Promise<{ message: string; subscription: CustomerSubscriptionRecord }> {
  return api.patch<{ message: string; subscription: CustomerSubscriptionRecord }>(
    `/admin/subscriptions/${encodeURIComponent(id)}/schedule`,
    payload
  );
}

export function adminUpdateDeliveryStatus(
  deliveryId: string,
  status: SubscriptionDeliveryStatus,
  note?: string
): Promise<{ message: string }> {
  return api.patch<{ message: string }>(
    `/admin/subscriptions/deliveries/${encodeURIComponent(deliveryId)}`,
    { status, note }
  );
}

export function adminRecordSubscriptionPayment(
  id: string,
  payload: {
    amount?: number;
    paymentMethod: PaymentMethod;
    paymentStatus: "PENDING" | "PAID" | "FAILED";
    referenceNote?: string;
    extendCycle?: boolean;
  }
): Promise<{ message: string; payment: SubscriptionPaymentRecord }> {
  return api.post<{ message: string; payment: SubscriptionPaymentRecord }>(
    `/admin/subscriptions/${encodeURIComponent(id)}/payments`,
    payload
  );
}

export function adminUpdateSubscriptionPaymentStatus(
  paymentId: string,
  paymentStatus: PaymentStatus,
  referenceNote?: string
): Promise<{ message: string; payment: SubscriptionPaymentRecord }> {
  return api.patch<{ message: string; payment: SubscriptionPaymentRecord }>(
    `/admin/subscriptions/payments/${encodeURIComponent(paymentId)}`,
    { paymentStatus, referenceNote }
  );
}

export function adminSendRenewalReminder(
  id: string,
  payload?: { channel?: "IN_APP" | "WHATSAPP_PREP"; customMessage?: string }
): Promise<{ message: string }> {
  return api.post<{ message: string }>(
    `/admin/subscriptions/${encodeURIComponent(id)}/remind`,
    payload ?? {}
  );
}

export function adminSendDueRenewalReminders(): Promise<{
  message: string;
  sentCount: number;
  skippedRecentlyReminded: number;
}> {
  return api.post<{
    message: string;
    sentCount: number;
    skippedRecentlyReminded: number;
  }>("/admin/subscriptions/send-due-reminders", {});
}
