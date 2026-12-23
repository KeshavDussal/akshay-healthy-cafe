export type NotificationChannel = "IN_APP" | "WHATSAPP" | "EMAIL" | "SMS" | "PUSH";

export type NotificationAudience = "CUSTOMER" | "ADMIN";

export type NotificationEventType =
  | "ORDER_PLACED"
  | "ORDER_ACCEPTED"
  | "ORDER_PREPARING"
  | "ORDER_READY_FOR_DELIVERY"
  | "ORDER_OUT_FOR_DELIVERY"
  | "ORDER_DELIVERED"
  | "ORDER_CANCELLED"
  | "ORDER_REJECTED"
  | "PAYMENT_CONFIRMED"
  | "PAYMENT_REFUNDED"
  | "SUBSCRIPTION_RENEWAL_REMINDER"
  | "ADMIN_NEW_ORDER"
  | "PARTY_ORDER_UPDATE"
  | "LOYALTY_UPDATE"
  | "GENERAL";

export type NotificationDeliveryStatus = "SENT" | "FAILED" | "SKIPPED";

export interface CustomerNotificationItem {
  id: string;
  userId: string;
  orderId: string | null;
  orderNumber: string | null;
  subscriptionId: string | null;
  eventType: NotificationEventType;
  channel: NotificationChannel;
  title: string;
  message: string;
  status: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface CustomerNotificationsResponse {
  notifications: CustomerNotificationItem[];
  unreadCount: number;
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
  preferences: {
    whatsappOptIn: boolean;
    pushOptIn?: boolean;
  };
  channels: {
    inApp: boolean;
    whatsappConfigured: boolean;
    pushConfigured?: boolean;
  };
}

export interface PushConfigResponse {
  configured: boolean;
  publicKey: string | null;
  activeDeviceCount: number;
}

export interface AdminAlertItem {
  id: string;
  eventType: NotificationEventType;
  orderId: string | null;
  orderNumber: string | null;
  title: string;
  message: string;
  isRead: boolean;
  readAt: string | null;
  readByAdminId: string | null;
  createdAt: string;
}

export interface PublicNotificationProviderStatus {
  channel: NotificationChannel;
  providerKey: string;
  configured: boolean;
  mode: string;
  description: string;
}

export interface NotificationDeliveryLogItem {
  id: string;
  eventType: NotificationEventType;
  audience: NotificationAudience;
  channel: NotificationChannel;
  providerKey: string;
  recipientUserId: string | null;
  recipientPhone: string | null;
  orderId: string | null;
  orderNumber: string | null;
  subscriptionId: string | null;
  title: string;
  message: string;
  status: NotificationDeliveryStatus;
  externalMessageId: string | null;
  errorMessage: string | null;
  createdAt: string;
}

export interface AdminNotificationsOverviewResponse {
  unreadCount: number;
  alerts: AdminAlertItem[];
  providers: PublicNotificationProviderStatus[];
  deliveryLogs: NotificationDeliveryLogItem[];
}
