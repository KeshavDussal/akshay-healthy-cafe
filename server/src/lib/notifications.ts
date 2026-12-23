import {
  NotificationAudience,
  NotificationChannel,
  NotificationDeliveryStatus,
  NotificationEventType,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  PrismaClient,
  RoleCode,
} from "@prisma/client";
import { buildRenewalReminderCopy } from "./subscriptions.js";
import { getVapidRuntimeConfig, sendWebPushMessage } from "./webPush.js";

export type NotificationDbClient = PrismaClient | Prisma.TransactionClient;

export interface NotificationDispatchPayload {
  eventType: NotificationEventType;
  audience: NotificationAudience;
  channel: NotificationChannel;
  recipientUserId?: string | null;
  recipientPhone?: string | null;
  recipientName?: string | null;
  orderId?: string | null;
  orderNumber?: string | null;
  subscriptionId?: string | null;
  status?: OrderStatus | null;
  title: string;
  message: string;
  templateName?: string;
  templateParams?: string[];
  metadata?: Record<string, unknown>;
}

export interface NotificationProviderResult {
  status: NotificationDeliveryStatus;
  providerKey: string;
  externalMessageId?: string | null;
  errorMessage?: string | null;
}

export interface PublicNotificationProviderStatus {
  channel: NotificationChannel;
  providerKey: string;
  configured: boolean;
  mode: string;
  description: string;
}

export interface NotificationProviderContext {
  db: NotificationDbClient;
  whatsappOptIn: boolean;
  pushOptIn: boolean;
}

export interface NotificationProviderAdapter {
  readonly channel: NotificationChannel;
  readonly providerKey: string;
  isConfigured(): boolean;
  getPublicStatus(): PublicNotificationProviderStatus;
  send(
    payload: NotificationDispatchPayload,
    ctx: NotificationProviderContext
  ): Promise<NotificationProviderResult>;
}

interface WhatsAppRuntimeConfig {
  mode: "META_CLOUD_API" | "WEBHOOK" | "NONE";
  accessToken: string | null;
  phoneNumberId: string | null;
  apiVersion: string;
  webhookUrl: string | null;
  webhookSecret: string | null;
  useTemplates: boolean;
  adminPhones: string[];
}

function getWhatsAppRuntimeConfig(): WhatsAppRuntimeConfig {
  const explicitProvider = (process.env.WHATSAPP_PROVIDER ?? "").trim().toUpperCase();
  const accessToken = (process.env.WHATSAPP_ACCESS_TOKEN ?? "").trim() || null;
  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID ?? "").trim() || null;
  const apiVersion = (process.env.WHATSAPP_API_VERSION ?? "v20.0").trim() || "v20.0";
  const webhookUrl = (process.env.WHATSAPP_WEBHOOK_URL ?? "").trim() || null;
  const webhookSecret = (process.env.WHATSAPP_WEBHOOK_SECRET ?? "").trim() || null;
  const useTemplates =
    (process.env.WHATSAPP_USE_TEMPLATES ?? "false").trim().toLowerCase() === "true";
  const adminPhones = (process.env.WHATSAPP_ADMIN_PHONES ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

  if (
    (explicitProvider === "META" || explicitProvider === "META_CLOUD_API" || !explicitProvider) &&
    accessToken &&
    phoneNumberId
  ) {
    return {
      mode: "META_CLOUD_API",
      accessToken,
      phoneNumberId,
      apiVersion,
      webhookUrl,
      webhookSecret,
      useTemplates,
      adminPhones,
    };
  }

  if ((explicitProvider === "WEBHOOK" || !explicitProvider) && webhookUrl) {
    return {
      mode: "WEBHOOK",
      accessToken,
      phoneNumberId,
      apiVersion,
      webhookUrl,
      webhookSecret,
      useTemplates,
      adminPhones,
    };
  }

  return {
    mode: "NONE",
    accessToken: null,
    phoneNumberId: null,
    apiVersion,
    webhookUrl: null,
    webhookSecret: null,
    useTemplates,
    adminPhones,
  };
}

export function normalizePhoneToE164Digits(rawPhone?: string | null): string | null {
  if (!rawPhone) return null;
  const digits = rawPhone.replace(/\D/g, "");
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return `91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits;
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return digits;
  }
  return null;
}

export function maskPhoneNumber(rawPhone?: string | null): string | null {
  if (!rawPhone) return null;
  const digits = rawPhone.replace(/\D/g, "");
  if (digits.length < 6) return "***";
  return `+${digits.slice(0, 2)}****${digits.slice(-4)}`;
}

// ----------------------------------------------------------------------------
// Built-in Provider 1: In-App Notification Provider (Customer + Admin Inboxes)
// ----------------------------------------------------------------------------

const inAppNotificationProvider: NotificationProviderAdapter = {
  channel: NotificationChannel.IN_APP,
  providerKey: "IN_APP_POSTGRES",
  isConfigured() {
    return true;
  },
  getPublicStatus() {
    return {
      channel: NotificationChannel.IN_APP,
      providerKey: "IN_APP_POSTGRES",
      configured: true,
      mode: "ACTIVE",
      description: "Primary real-time in-app inbox for customers and kitchen admins.",
    };
  },
  async send(payload, ctx) {
    if (payload.audience === NotificationAudience.ADMIN) {
      const hasAdminDelegate =
        typeof (ctx.db as Partial<PrismaClient>).adminNotification?.create === "function";
      if (!hasAdminDelegate) {
        return {
          status: NotificationDeliveryStatus.SKIPPED,
          providerKey: "IN_APP_POSTGRES",
          errorMessage: "Admin notification delegate not active.",
        };
      }

      const created = await ctx.db.adminNotification.create({
        data: {
          eventType: payload.eventType,
          orderId: payload.orderId ?? null,
          orderNumber: payload.orderNumber ?? null,
          title: payload.title,
          message: payload.message,
          metadata: (payload.metadata as Prisma.InputJsonValue | undefined) ?? undefined,
        },
      });

      return {
        status: NotificationDeliveryStatus.SENT,
        providerKey: "IN_APP_POSTGRES",
        externalMessageId: created?.id ?? null,
      };
    }

    if (!payload.recipientUserId) {
      return {
        status: NotificationDeliveryStatus.SKIPPED,
        providerKey: "IN_APP_POSTGRES",
        errorMessage: "Missing customer recipientUserId.",
      };
    }

    const hasCustomerDelegate =
      typeof (ctx.db as Partial<PrismaClient>).customerNotification?.create === "function";
    if (!hasCustomerDelegate) {
      return {
        status: NotificationDeliveryStatus.SKIPPED,
        providerKey: "IN_APP_POSTGRES",
        errorMessage: "Customer notification delegate not active.",
      };
    }

    const created = await ctx.db.customerNotification.create({
      data: {
        userId: payload.recipientUserId,
        orderId: payload.orderId ?? null,
        orderNumber: payload.orderNumber ?? null,
        subscriptionId: payload.subscriptionId ?? null,
        eventType: payload.eventType,
        channel: NotificationChannel.IN_APP,
        title: payload.title,
        message: payload.message,
        status: payload.status ?? null,
        metadata: (payload.metadata as Prisma.InputJsonValue | undefined) ?? undefined,
      },
    });

    return {
      status: NotificationDeliveryStatus.SENT,
      providerKey: "IN_APP_POSTGRES",
      externalMessageId: created?.id ?? null,
    };
  },
};

// ----------------------------------------------------------------------------
// Built-in Provider 2: WhatsApp Cloud API / Approved BSP Webhook Provider
// ----------------------------------------------------------------------------

const whatsappNotificationProvider: NotificationProviderAdapter = {
  channel: NotificationChannel.WHATSAPP,
  providerKey: "WHATSAPP_ADAPTER",
  isConfigured() {
    return getWhatsAppRuntimeConfig().mode !== "NONE";
  },
  getPublicStatus() {
    const cfg = getWhatsAppRuntimeConfig();
    if (cfg.mode === "META_CLOUD_API") {
      return {
        channel: NotificationChannel.WHATSAPP,
        providerKey: "WHATSAPP_META_CLOUD",
        configured: true,
        mode: "META_CLOUD_API",
        description: "Meta WhatsApp Cloud API provider connected via server credentials.",
      };
    }
    if (cfg.mode === "WEBHOOK") {
      return {
        channel: NotificationChannel.WHATSAPP,
        providerKey: "WHATSAPP_BSP_WEBHOOK",
        configured: true,
        mode: "WEBHOOK",
        description: "Approved WhatsApp BSP webhook gateway connected via server configuration.",
      };
    }
    return {
      channel: NotificationChannel.WHATSAPP,
      providerKey: "WHATSAPP_NOT_CONFIGURED",
      configured: false,
      mode: "STANDBY",
      description:
        "Standby: configure WHATSAPP_ACCESS_TOKEN & WHATSAPP_PHONE_NUMBER_ID (or WHATSAPP_WEBHOOK_URL) on the server when ready.",
    };
  },
  async send(payload, ctx) {
    const cfg = getWhatsAppRuntimeConfig();

    if (payload.audience === NotificationAudience.CUSTOMER && !ctx.whatsappOptIn) {
      return {
        status: NotificationDeliveryStatus.SKIPPED,
        providerKey: cfg.mode === "NONE" ? "WHATSAPP_NOT_CONFIGURED" : `WHATSAPP_${cfg.mode}`,
        errorMessage: "Customer opted out of WhatsApp updates.",
      };
    }

    if (cfg.mode === "NONE") {
      return {
        status: NotificationDeliveryStatus.SKIPPED,
        providerKey: "WHATSAPP_NOT_CONFIGURED",
        errorMessage: "No approved WhatsApp provider credentials configured.",
      };
    }

    const toDigits = normalizePhoneToE164Digits(payload.recipientPhone);
    if (!toDigits) {
      return {
        status: NotificationDeliveryStatus.SKIPPED,
        providerKey: `WHATSAPP_${cfg.mode}`,
        errorMessage: "Recipient mobile number is unavailable or invalid for WhatsApp.",
      };
    }

    if (cfg.mode === "META_CLOUD_API" && cfg.accessToken && cfg.phoneNumberId) {
      try {
        const endpoint = `https://graph.facebook.com/${cfg.apiVersion}/${cfg.phoneNumberId}/messages`;
        const body =
          cfg.useTemplates && payload.templateName
            ? {
                messaging_product: "whatsapp",
                recipient_type: "individual",
                to: toDigits,
                type: "template",
                template: {
                  name: payload.templateName,
                  language: { code: "en" },
                  ...(payload.templateParams && payload.templateParams.length > 0
                    ? {
                        components: [
                          {
                            type: "body",
                            parameters: payload.templateParams.map((text) => ({
                              type: "text",
                              text,
                            })),
                          },
                        ],
                      }
                    : {}),
                },
              }
            : {
                messaging_product: "whatsapp",
                recipient_type: "individual",
                to: toDigits,
                type: "text",
                text: {
                  preview_url: false,
                  body: `*${payload.title}*\n${payload.message}`,
                },
              };

        const response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${cfg.accessToken}`,
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(6000),
        });

        const parsed = (await response.json().catch(() => ({}))) as {
          messages?: Array<{ id?: string }>;
          error?: { message?: string };
        };

        if (!response.ok) {
          return {
            status: NotificationDeliveryStatus.FAILED,
            providerKey: "WHATSAPP_META_CLOUD",
            errorMessage: parsed.error?.message ?? `HTTP ${response.status}`,
          };
        }

        return {
          status: NotificationDeliveryStatus.SENT,
          providerKey: "WHATSAPP_META_CLOUD",
          externalMessageId: parsed.messages?.[0]?.id ?? null,
        };
      } catch (err: unknown) {
        return {
          status: NotificationDeliveryStatus.FAILED,
          providerKey: "WHATSAPP_META_CLOUD",
          errorMessage: err instanceof Error ? err.message : "WhatsApp Cloud API request failed.",
        };
      }
    }

    if (cfg.mode === "WEBHOOK" && cfg.webhookUrl) {
      try {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (cfg.webhookSecret) {
          headers["X-Webhook-Secret"] = cfg.webhookSecret;
        }

        const response = await fetch(cfg.webhookUrl, {
          method: "POST",
          headers,
          body: JSON.stringify({
            channel: "WHATSAPP",
            eventType: payload.eventType,
            to: toDigits,
            title: payload.title,
            message: payload.message,
            templateName: payload.templateName,
            templateParams: payload.templateParams,
            orderNumber: payload.orderNumber,
          }),
          signal: AbortSignal.timeout(6000),
        });

        const parsed = (await response.json().catch(() => ({}))) as {
          messageId?: string;
          id?: string;
          error?: string;
        };

        if (!response.ok) {
          return {
            status: NotificationDeliveryStatus.FAILED,
            providerKey: "WHATSAPP_BSP_WEBHOOK",
            errorMessage: parsed.error ?? `Webhook HTTP ${response.status}`,
          };
        }

        return {
          status: NotificationDeliveryStatus.SENT,
          providerKey: "WHATSAPP_BSP_WEBHOOK",
          externalMessageId: parsed.messageId ?? parsed.id ?? null,
        };
      } catch (err: unknown) {
        return {
          status: NotificationDeliveryStatus.FAILED,
          providerKey: "WHATSAPP_BSP_WEBHOOK",
          errorMessage: err instanceof Error ? err.message : "WhatsApp webhook request failed.",
        };
      }
    }

    return {
      status: NotificationDeliveryStatus.SKIPPED,
      providerKey: "WHATSAPP_NOT_CONFIGURED",
      errorMessage: "No approved WhatsApp provider configured.",
    };
  },
};

// ----------------------------------------------------------------------------
// Built-in Provider 3: PWA Web Push Provider (VAPID / RFC 8291)
// ----------------------------------------------------------------------------

function resolvePushDeepLink(payload: NotificationDispatchPayload): string {
  if (payload.metadata && typeof payload.metadata.url === "string" && payload.metadata.url.trim()) {
    return payload.metadata.url.trim();
  }
  if (payload.audience === NotificationAudience.ADMIN) {
    return payload.orderNumber ? "/admin/orders" : "/admin/notifications";
  }
  if (payload.orderNumber) {
    return `/orders/${encodeURIComponent(payload.orderNumber)}`;
  }
  if (payload.subscriptionId) {
    return "/subscriptions";
  }
  return "/account/notifications";
}

const webPushNotificationProvider: NotificationProviderAdapter = {
  channel: NotificationChannel.PUSH,
  providerKey: "PWA_WEB_PUSH",
  isConfigured() {
    return getVapidRuntimeConfig().configured;
  },
  getPublicStatus() {
    const cfg = getVapidRuntimeConfig();
    return cfg.configured
      ? {
          channel: NotificationChannel.PUSH,
          providerKey: "PWA_WEB_PUSH",
          configured: true,
          mode: "VAPID_WEBPUSH",
          description: "PWA Web Push notifications active via server VAPID keys.",
        }
      : {
          channel: NotificationChannel.PUSH,
          providerKey: "PWA_WEB_PUSH_NOT_CONFIGURED",
          configured: false,
          mode: "STANDBY",
          description:
            "Standby: set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY (npm --prefix server run vapid:generate) to enable live Web Push alerts.",
        };
  },
  async send(payload, ctx) {
    const cfg = getVapidRuntimeConfig();
    if (!cfg.configured) {
      return {
        status: NotificationDeliveryStatus.SKIPPED,
        providerKey: "PWA_WEB_PUSH_NOT_CONFIGURED",
        errorMessage: "VAPID keys are not configured.",
      };
    }

    if (payload.audience === NotificationAudience.CUSTOMER && !ctx.pushOptIn) {
      return {
        status: NotificationDeliveryStatus.SKIPPED,
        providerKey: "PWA_WEB_PUSH",
        errorMessage: "Customer opted out of Web Push notifications.",
      };
    }

    const partialDb = ctx.db as Partial<PrismaClient>;
    if (typeof partialDb.pushSubscription?.findMany !== "function") {
      return {
        status: NotificationDeliveryStatus.SKIPPED,
        providerKey: "PWA_WEB_PUSH",
        errorMessage: "Push subscription delegate unavailable.",
      };
    }

    const subscriptions =
      payload.audience === NotificationAudience.ADMIN
        ? await partialDb.pushSubscription.findMany({
            where: {
              isActive: true,
              user: { role: { code: RoleCode.ADMIN } },
            },
            select: { id: true, endpoint: true, p256dh: true, auth: true },
          })
        : payload.recipientUserId
          ? await partialDb.pushSubscription.findMany({
              where: {
                userId: payload.recipientUserId,
                isActive: true,
              },
              select: { id: true, endpoint: true, p256dh: true, auth: true },
            })
          : [];

    if (subscriptions.length === 0) {
      return {
        status: NotificationDeliveryStatus.SKIPPED,
        providerKey: "PWA_WEB_PUSH",
        errorMessage: "No active Web Push subscriptions for recipient.",
      };
    }

    const deepLink = resolvePushDeepLink(payload);
    const results = await Promise.all(
      subscriptions.map((sub) =>
        sendWebPushMessage(sub, {
          title: payload.title,
          body: payload.message,
          url: deepLink,
          tag: payload.orderNumber
            ? `akshav-order-${payload.orderNumber}`
            : `akshav-${payload.eventType.toLowerCase()}`,
        })
      )
    );

    const goneIds = subscriptions.filter((_, idx) => results[idx]?.gone).map((sub) => sub.id);
    if (goneIds.length > 0 && typeof partialDb.pushSubscription?.updateMany === "function") {
      await partialDb.pushSubscription
        .updateMany({
          where: { id: { in: goneIds } },
          data: { isActive: false },
        })
        .catch(() => undefined);
    }

    const sentCount = results.filter((r) => r.ok).length;
    if (sentCount > 0) {
      return {
        status: NotificationDeliveryStatus.SENT,
        providerKey: "PWA_WEB_PUSH",
        externalMessageId: `push:${sentCount}/${subscriptions.length}`,
      };
    }

    return {
      status: NotificationDeliveryStatus.FAILED,
      providerKey: "PWA_WEB_PUSH",
      errorMessage:
        results.find((r) => r.errorMessage)?.errorMessage ?? "Web Push delivery failed.",
    };
  },
};

// ----------------------------------------------------------------------------
// Centralized Extensible Notification Service Registry
// ----------------------------------------------------------------------------

const providerRegistry = new Map<NotificationChannel, NotificationProviderAdapter>([
  [NotificationChannel.IN_APP, inAppNotificationProvider],
  [NotificationChannel.WHATSAPP, whatsappNotificationProvider],
  [NotificationChannel.PUSH, webPushNotificationProvider],
]);

/**
 * Allows future notification channels (EMAIL, SMS, PUSH) or test doubles
 * to register cleanly without touching order, payment, or subscription routes.
 */
export function registerNotificationProvider(adapter: NotificationProviderAdapter): void {
  providerRegistry.set(adapter.channel, adapter);
}

export function getRegisteredNotificationProvider(
  channel: NotificationChannel
): NotificationProviderAdapter | undefined {
  return providerRegistry.get(channel);
}

/**
 * Returns ONLY sanitized, non-secret status metadata safe to send to frontend clients.
 * Never exposes tokens, secrets, headers, phone number IDs, or private webhook URLs.
 */
export function listPublicNotificationProviderStatuses(): PublicNotificationProviderStatus[] {
  return Array.from(providerRegistry.values()).map((provider) => provider.getPublicStatus());
}

export interface DispatchNotificationParams {
  db: NotificationDbClient;
  eventType: NotificationEventType;
  audience: NotificationAudience;
  channels?: NotificationChannel[];
  recipientUserId?: string | null;
  recipientPhone?: string | null;
  recipientName?: string | null;
  orderId?: string | null;
  orderNumber?: string | null;
  subscriptionId?: string | null;
  status?: OrderStatus | null;
  title: string;
  message: string;
  templateName?: string;
  templateParams?: string[];
  metadata?: Record<string, unknown>;
}

async function resolveCustomerContactContext(
  db: NotificationDbClient,
  recipientUserId?: string | null,
  providedPhone?: string | null
): Promise<{ phone: string | null; whatsappOptIn: boolean; pushOptIn: boolean }> {
  let phone = providedPhone ?? null;
  let whatsappOptIn = true;
  let pushOptIn = true;

  const partialDb = db as Partial<PrismaClient>;
  // Skip extra lookups when running against lightweight mocked clients without notification logs
  const hasNotificationLogDelegate =
    typeof partialDb.notificationDeliveryLog?.create === "function";
  if (!recipientUserId || !hasNotificationLogDelegate) {
    return { phone, whatsappOptIn, pushOptIn };
  }

  if (typeof partialDb.customerProfile?.findUnique === "function") {
    const profile = await partialDb.customerProfile
      .findUnique({
        where: { userId: recipientUserId },
        select: { whatsappOptIn: true, pushOptIn: true },
      })
      .catch(() => null);
    if (profile && typeof profile.whatsappOptIn === "boolean") {
      whatsappOptIn = profile.whatsappOptIn;
    }
    if (profile && typeof profile.pushOptIn === "boolean") {
      pushOptIn = profile.pushOptIn;
    }
  }

  if (!phone && typeof partialDb.user?.findUnique === "function") {
    const user = await partialDb.user
      .findUnique({
        where: { id: recipientUserId },
        select: { phone: true },
      })
      .catch(() => null);
    if (user?.phone) {
      phone = user.phone;
    }
  }

  return { phone, whatsappOptIn, pushOptIn };
}

async function writeDeliveryLogSafe(
  db: NotificationDbClient,
  entry: {
    eventType: NotificationEventType;
    audience: NotificationAudience;
    channel: NotificationChannel;
    providerKey: string;
    recipientUserId?: string | null;
    recipientPhone?: string | null;
    orderId?: string | null;
    orderNumber?: string | null;
    subscriptionId?: string | null;
    title: string;
    message: string;
    result: NotificationProviderResult;
  }
) {
  const partialDb = db as Partial<PrismaClient>;
  if (typeof partialDb.notificationDeliveryLog?.create !== "function") {
    return;
  }

  try {
    await partialDb.notificationDeliveryLog.create({
      data: {
        eventType: entry.eventType,
        audience: entry.audience,
        channel: entry.channel,
        providerKey: entry.result.providerKey,
        recipientUserId: entry.recipientUserId ?? null,
        recipientPhone: maskPhoneNumber(entry.recipientPhone),
        orderId: entry.orderId ?? null,
        orderNumber: entry.orderNumber ?? null,
        subscriptionId: entry.subscriptionId ?? null,
        title: entry.title,
        message: entry.message,
        status: entry.result.status,
        externalMessageId: entry.result.externalMessageId ?? null,
        errorMessage: entry.result.errorMessage ?? null,
      },
    });
  } catch {
    // Audit logging must never disrupt core kitchen operations or mocked unit tests
  }
}

export async function dispatchNotification(
  params: DispatchNotificationParams
): Promise<Array<{ channel: NotificationChannel; result: NotificationProviderResult }>> {
  const pushAdapter = providerRegistry.get(NotificationChannel.PUSH);
  const channels = params.channels ?? [
    NotificationChannel.IN_APP,
    NotificationChannel.WHATSAPP,
    ...(pushAdapter?.isConfigured() ? [NotificationChannel.PUSH] : []),
  ];

  const contact =
    params.audience === NotificationAudience.CUSTOMER
      ? await resolveCustomerContactContext(
          params.db,
          params.recipientUserId,
          params.recipientPhone
        )
      : { phone: params.recipientPhone ?? null, whatsappOptIn: true, pushOptIn: true };

  const results: Array<{ channel: NotificationChannel; result: NotificationProviderResult }> = [];

  for (const channel of channels) {
    const adapter = providerRegistry.get(channel);
    if (!adapter) {
      results.push({
        channel,
        result: {
          status: NotificationDeliveryStatus.SKIPPED,
          providerKey: "UNREGISTERED_CHANNEL",
          errorMessage: `No provider registered for ${channel}.`,
        },
      });
      continue;
    }

    const payload: NotificationDispatchPayload = {
      eventType: params.eventType,
      audience: params.audience,
      channel,
      recipientUserId: params.recipientUserId ?? null,
      recipientPhone: contact.phone,
      recipientName: params.recipientName ?? null,
      orderId: params.orderId ?? null,
      orderNumber: params.orderNumber ?? null,
      subscriptionId: params.subscriptionId ?? null,
      status: params.status ?? null,
      title: params.title,
      message: params.message,
      templateName: params.templateName,
      templateParams: params.templateParams,
      metadata: params.metadata,
    };

    const result = await adapter.send(payload, {
      db: params.db,
      whatsappOptIn: contact.whatsappOptIn,
      pushOptIn: contact.pushOptIn,
    });

    await writeDeliveryLogSafe(params.db, {
      eventType: params.eventType,
      audience: params.audience,
      channel,
      providerKey: adapter.providerKey,
      recipientUserId: params.recipientUserId,
      recipientPhone: contact.phone,
      orderId: params.orderId,
      orderNumber: params.orderNumber,
      subscriptionId: params.subscriptionId,
      title: params.title,
      message: params.message,
      result,
    });

    results.push({ channel, result });
  }

  return results;
}

// ----------------------------------------------------------------------------
// Domain Event Notification Helpers (Orders, Payments, Subscriptions, Admin)
// ----------------------------------------------------------------------------

export function mapOrderStatusToEventType(status: OrderStatus): NotificationEventType {
  switch (status) {
    case OrderStatus.PLACED:
      return NotificationEventType.ORDER_PLACED;
    case OrderStatus.ACCEPTED:
      return NotificationEventType.ORDER_ACCEPTED;
    case OrderStatus.PREPARING:
      return NotificationEventType.ORDER_PREPARING;
    case OrderStatus.READY_FOR_DELIVERY:
      return NotificationEventType.ORDER_READY_FOR_DELIVERY;
    case OrderStatus.OUT_FOR_DELIVERY:
      return NotificationEventType.ORDER_OUT_FOR_DELIVERY;
    case OrderStatus.DELIVERED:
      return NotificationEventType.ORDER_DELIVERED;
    case OrderStatus.CANCELLED:
      return NotificationEventType.ORDER_CANCELLED;
    case OrderStatus.REJECTED:
      return NotificationEventType.ORDER_REJECTED;
  }
}

export function buildRichOrderStatusCopy(params: {
  status: OrderStatus;
  orderNumber: string;
  fulfillmentType?: string | null;
  note?: string;
}): { title: string; message: string; templateName: string } {
  const isPickup = params.fulfillmentType === "PICKUP";
  let title = `Order ${params.orderNumber} Updated`;
  let message = `Your order ${params.orderNumber} status updated to ${params.status}.`;
  let templateName = "akshav_order_update";

  switch (params.status) {
    case OrderStatus.PLACED:
      title = `Order ${params.orderNumber} Placed`;
      message = `Your order ${params.orderNumber} has been received by Akshav Healthy Cafe.`;
      templateName = "akshav_order_placed";
      break;
    case OrderStatus.ACCEPTED:
      title = `Order ${params.orderNumber} Accepted`;
      message = `Our kitchen accepted order ${params.orderNumber} and queued your batch.`;
      templateName = "akshav_order_accepted";
      break;
    case OrderStatus.PREPARING:
      title = `Preparing Order ${params.orderNumber}`;
      message = `Your fresh ingredients for order ${params.orderNumber} are being prepared right now.`;
      templateName = "akshav_order_preparing";
      break;
    case OrderStatus.READY_FOR_DELIVERY:
      title = isPickup
        ? `Order ${params.orderNumber} Ready for Pickup`
        : `Order ${params.orderNumber} Packed & Ready`;
      message = isPickup
        ? `Order ${params.orderNumber} is freshly packed and ready for pickup at Akshav Healthy Cafe.`
        : `Order ${params.orderNumber} is freshly packed and ready for dispatch.`;
      templateName = "akshav_order_ready";
      break;
    case OrderStatus.OUT_FOR_DELIVERY:
      title = `Order ${params.orderNumber} Out for Delivery`;
      message = `Your healthy meal (${params.orderNumber}) is out for delivery now.`;
      templateName = "akshav_order_out_for_delivery";
      break;
    case OrderStatus.DELIVERED:
      title = isPickup
        ? `Order ${params.orderNumber} Picked Up`
        : `Order ${params.orderNumber} Delivered`;
      message = `Order ${params.orderNumber} has been completed. Wishing you clean nourishment!`;
      templateName = "akshav_order_delivered";
      break;
    case OrderStatus.CANCELLED:
      title = `Order ${params.orderNumber} Cancelled`;
      message = `Order ${params.orderNumber} has been cancelled.`;
      templateName = "akshav_order_cancelled";
      break;
    case OrderStatus.REJECTED:
      title = `Order ${params.orderNumber} Rejected`;
      message = `Kitchen was unable to fulfill order ${params.orderNumber}. Please contact us on WhatsApp if needed.`;
      templateName = "akshav_order_rejected";
      break;
  }

  return {
    title,
    message: params.note ? `${message} (${params.note})` : message,
    templateName,
  };
}

export async function dispatchAdminNewOrderNotification(
  db: NotificationDbClient,
  params: {
    orderId: string;
    orderNumber: string;
    customerName: string;
    totalAmount: number;
    fulfillmentType: string;
    paymentMethod: PaymentMethod;
  }
) {
  const cfg = getWhatsAppRuntimeConfig();
  const title = `New Order ${params.orderNumber} (₹${params.totalAmount})`;
  const message = `${params.customerName} placed a ${params.fulfillmentType} order (${params.paymentMethod}) worth ₹${params.totalAmount}.`;

  // Always dispatch in-app admin alert (+ Web Push when configured)
  const pushAdapter = providerRegistry.get(NotificationChannel.PUSH);
  await dispatchNotification({
    db,
    eventType: NotificationEventType.ADMIN_NEW_ORDER,
    audience: NotificationAudience.ADMIN,
    channels: [
      NotificationChannel.IN_APP,
      ...(pushAdapter?.isConfigured() ? [NotificationChannel.PUSH] : []),
    ],
    orderId: params.orderId,
    orderNumber: params.orderNumber,
    title,
    message,
    metadata: {
      customerName: params.customerName,
      totalAmount: params.totalAmount,
      fulfillmentType: params.fulfillmentType,
      paymentMethod: params.paymentMethod,
    },
  });

  // Optionally dispatch WhatsApp alerts to configured admin numbers
  if (cfg.mode !== "NONE" && cfg.adminPhones.length > 0) {
    for (const adminPhone of cfg.adminPhones) {
      await dispatchNotification({
        db,
        eventType: NotificationEventType.ADMIN_NEW_ORDER,
        audience: NotificationAudience.ADMIN,
        channels: [NotificationChannel.WHATSAPP],
        recipientPhone: adminPhone,
        orderId: params.orderId,
        orderNumber: params.orderNumber,
        title,
        message,
        templateName: "akshav_admin_new_order",
        templateParams: [params.orderNumber, params.customerName, `₹${params.totalAmount}`],
      });
    }
  }
}

export async function dispatchPaymentNotification(
  db: NotificationDbClient,
  params: {
    userId: string;
    customerPhone?: string | null;
    orderId: string;
    orderNumber: string;
    amountInr: number;
    paymentMethod: PaymentMethod;
    paymentStatus: PaymentStatus;
    note?: string;
  }
) {
  if (
    params.paymentStatus === PaymentStatus.PAID ||
    params.paymentStatus === PaymentStatus.AUTHORIZED
  ) {
    const title = `Payment Confirmed for ${params.orderNumber}`;
    const baseMsg = `We received your ₹${params.amountInr} payment via ${params.paymentMethod.replace(/_/g, " ")} for order ${params.orderNumber}.`;
    const message = params.note ? `${baseMsg} (${params.note})` : baseMsg;

    return dispatchNotification({
      db,
      eventType: NotificationEventType.PAYMENT_CONFIRMED,
      audience: NotificationAudience.CUSTOMER,
      recipientUserId: params.userId,
      recipientPhone: params.customerPhone,
      orderId: params.orderId,
      orderNumber: params.orderNumber,
      title,
      message,
      templateName: "akshav_payment_confirmed",
      templateParams: [params.orderNumber, `₹${params.amountInr}`],
      metadata: {
        amountInr: params.amountInr,
        paymentMethod: params.paymentMethod,
        paymentStatus: params.paymentStatus,
      },
    });
  }

  if (params.paymentStatus === PaymentStatus.REFUNDED) {
    const title = `Refund Processed for ${params.orderNumber}`;
    const message = `Payment status for order ${params.orderNumber} has been marked as REFUNDED.`;

    return dispatchNotification({
      db,
      eventType: NotificationEventType.PAYMENT_REFUNDED,
      audience: NotificationAudience.CUSTOMER,
      recipientUserId: params.userId,
      recipientPhone: params.customerPhone,
      orderId: params.orderId,
      orderNumber: params.orderNumber,
      title,
      message,
      templateName: "akshav_payment_refunded",
      templateParams: [params.orderNumber, `₹${params.amountInr}`],
      metadata: {
        amountInr: params.amountInr,
        paymentStatus: params.paymentStatus,
      },
    });
  }

  return [];
}

export async function dispatchSubscriptionRenewalReminderNotification(
  db: NotificationDbClient,
  params: {
    subscriptionId: string;
    subscriptionNumber: string;
    packageName: string;
    nextRenewalDate: Date;
    amount: number;
    userId: string;
    customerPhone?: string | null;
    customMessage?: string;
    requestedChannel?: "IN_APP" | "WHATSAPP" | "WHATSAPP_PREP";
  }
) {
  const copy = buildRenewalReminderCopy({
    subscriptionNumber: params.subscriptionNumber,
    packageName: params.packageName,
    nextRenewalDate: params.nextRenewalDate,
    amount: params.amount,
  });

  const finalMessage = params.customMessage?.trim() || copy.message;
  const channels =
    params.requestedChannel === "WHATSAPP"
      ? [NotificationChannel.IN_APP, NotificationChannel.WHATSAPP]
      : [NotificationChannel.IN_APP, NotificationChannel.WHATSAPP];

  await dispatchNotification({
    db,
    eventType: NotificationEventType.SUBSCRIPTION_RENEWAL_REMINDER,
    audience: NotificationAudience.CUSTOMER,
    channels,
    recipientUserId: params.userId,
    recipientPhone: params.customerPhone,
    subscriptionId: params.subscriptionId,
    title: copy.title,
    message: finalMessage,
    templateName: "akshav_subscription_renewal_reminder",
    templateParams: [params.subscriptionNumber, params.packageName, `₹${params.amount}`],
    metadata: {
      subscriptionNumber: params.subscriptionNumber,
      amount: params.amount,
      nextRenewalDate: params.nextRenewalDate.toISOString(),
    },
  });

  return { title: copy.title, message: finalMessage };
}

export async function dispatchWebPushBroadcast(
  db: NotificationDbClient,
  params: { title: string; message: string; url?: string }
): Promise<{
  configured: boolean;
  recipientCount: number;
  sentCount: number;
  failedCount: number;
}> {
  const cfg = getVapidRuntimeConfig();
  if (!cfg.configured) {
    return { configured: false, recipientCount: 0, sentCount: 0, failedCount: 0 };
  }

  const partialDb = db as Partial<PrismaClient>;
  if (typeof partialDb.pushSubscription?.findMany !== "function") {
    return { configured: true, recipientCount: 0, sentCount: 0, failedCount: 0 };
  }

  const subscriptions = await partialDb.pushSubscription.findMany({
    where: {
      isActive: true,
      OR: [
        { userId: null },
        { user: { customerProfile: { is: { pushOptIn: true } } } },
        { user: { customerProfile: { is: null } } },
      ],
    },
    select: { id: true, endpoint: true, p256dh: true, auth: true },
  });

  if (subscriptions.length === 0) {
    return { configured: true, recipientCount: 0, sentCount: 0, failedCount: 0 };
  }

  const results = await Promise.all(
    subscriptions.map((sub) =>
      sendWebPushMessage(sub, {
        title: params.title,
        body: params.message,
        url: params.url || "/menu",
        tag: "akshav-promo-broadcast",
      })
    )
  );

  const goneIds = subscriptions.filter((_, idx) => results[idx]?.gone).map((s) => s.id);
  if (goneIds.length > 0 && typeof partialDb.pushSubscription?.updateMany === "function") {
    await partialDb.pushSubscription
      .updateMany({
        where: { id: { in: goneIds } },
        data: { isActive: false },
      })
      .catch(() => undefined);
  }

  const sentCount = results.filter((r) => r.ok).length;
  return {
    configured: true,
    recipientCount: subscriptions.length,
    sentCount,
    failedCount: subscriptions.length - sentCount,
  };
}
