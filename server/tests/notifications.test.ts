import {
  NotificationAudience,
  NotificationChannel,
  NotificationDeliveryStatus,
  NotificationEventType,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  RoleCode,
} from "@prisma/client";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAuthCookieName, signAuthToken } from "../src/lib/jwt.js";
import {
  dispatchAdminNewOrderNotification,
  dispatchNotification,
  dispatchPaymentNotification,
  dispatchSubscriptionRenewalReminderNotification,
  getRegisteredNotificationProvider,
  listPublicNotificationProviderStatuses,
  registerNotificationProvider,
  type NotificationProviderAdapter,
} from "../src/lib/notifications.js";
import { recordOrderStatusTransition } from "../src/lib/orderNotifications.js";
import { PERMISSIONS } from "../src/lib/permissions.js";

const mockPrisma = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
  },
  revokedToken: {
    findUnique: vi.fn(),
  },
  customerProfile: {
    findUnique: vi.fn(),
    upsert: vi.fn(),
  },
  customerNotification: {
    count: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
  adminNotification: {
    count: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
  notificationDeliveryLog: {
    findMany: vi.fn(),
    create: vi.fn(),
  },
  orderStatusHistory: {
    create: vi.fn(),
  },
  $transaction: vi.fn(),
}));

vi.mock("../src/lib/prisma.js", () => ({
  prisma: mockPrisma,
  connectDatabase: vi.fn(),
  disconnectDatabase: vi.fn(),
  checkDatabaseHealth: vi.fn().mockResolvedValue({ connected: true, latencyMs: 1 }),
}));

import { createApp } from "../src/app.js";

const COOKIE_NAME = getAuthCookieName();

function cookieFor(userId: string, role: RoleCode) {
  const { token } = signAuthToken({ userId, role, tokenVersion: 0 });
  return `${COOKIE_NAME}=${token}`;
}

function makeAuthUser(id: string, role: RoleCode, permissions: string[]) {
  return {
    id,
    email: `${id}@akshav.test`,
    fullName: role === RoleCode.ADMIN ? "Kitchen Owner" : "Ananya Rao",
    phone: "9876543210",
    roleId: `role-${role.toLowerCase()}`,
    isActive: true,
    isBlocked: false,
    tokenVersion: 0,
    role: {
      code: role,
      isActive: true,
      permissions: permissions.map((key) => ({ permission: { key } })),
    },
  };
}

describe("Centralized Notification System", () => {
  const originalWhatsappAdapter = getRegisteredNotificationProvider(NotificationChannel.WHATSAPP)!;
  const origEnv = { ...process.env };

  beforeEach(() => {
    vi.resetAllMocks();
    process.env = { ...origEnv };
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
    mockPrisma.customerProfile.findUnique.mockResolvedValue({ whatsappOptIn: true });
    mockPrisma.user.findUnique.mockResolvedValue({ phone: "9876543210" });
    mockPrisma.customerNotification.create.mockResolvedValue({ id: "cnotif-1" });
    mockPrisma.adminNotification.create.mockResolvedValue({ id: "anotif-1" });
    mockPrisma.notificationDeliveryLog.create.mockResolvedValue({ id: "log-1" });
    mockPrisma.orderStatusHistory.create.mockResolvedValue({ id: "hist-1" });
    registerNotificationProvider(originalWhatsappAdapter);
  });

  afterEach(() => {
    process.env = { ...origEnv };
    registerNotificationProvider(originalWhatsappAdapter);
  });

  it("dispatches notifications for every order status milestone (PLACED through DELIVERED)", async () => {
    const db = mockPrisma as unknown as Parameters<typeof recordOrderStatusTransition>[0];
    const statuses: OrderStatus[] = [
      OrderStatus.PLACED,
      OrderStatus.ACCEPTED,
      OrderStatus.PREPARING,
      OrderStatus.READY_FOR_DELIVERY,
      OrderStatus.OUT_FOR_DELIVERY,
      OrderStatus.DELIVERED,
    ];

    for (const status of statuses) {
      await recordOrderStatusTransition(db, {
        orderId: "ord-1",
        orderNumber: "AKV-20261207-101010",
        userId: "cust-1",
        status,
        fulfillmentType: "DELIVERY",
        customerPhone: "9876543210",
      });
    }

    expect(mockPrisma.customerNotification.create).toHaveBeenCalledTimes(6);
    expect(mockPrisma.customerNotification.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        eventType: NotificationEventType.ORDER_READY_FOR_DELIVERY,
        title: expect.stringContaining("Packed & Ready"),
      }),
    });
    expect(mockPrisma.notificationDeliveryLog.create).toHaveBeenCalledTimes(12); // 6 IN_APP + 6 WHATSAPP
  });

  it("dispatches admin new order alert, payment confirmation & subscription renewal reminder", async () => {
    const db = mockPrisma as unknown as Parameters<typeof dispatchAdminNewOrderNotification>[0];

    await dispatchAdminNewOrderNotification(db, {
      orderId: "ord-2",
      orderNumber: "AKV-20261207-202020",
      customerName: "Priya Nair",
      totalAmount: 480,
      fulfillmentType: "DELIVERY",
      paymentMethod: PaymentMethod.UPI_ON_DELIVERY,
    });

    expect(mockPrisma.adminNotification.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        eventType: NotificationEventType.ADMIN_NEW_ORDER,
        orderNumber: "AKV-20261207-202020",
        title: "New Order AKV-20261207-202020 (₹480)",
      }),
    });

    await dispatchPaymentNotification(db, {
      userId: "cust-1",
      customerPhone: "9876543210",
      orderId: "ord-2",
      orderNumber: "AKV-20261207-202020",
      amountInr: 480,
      paymentMethod: PaymentMethod.UPI_ON_DELIVERY,
      paymentStatus: PaymentStatus.PAID,
    });

    expect(mockPrisma.customerNotification.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        eventType: NotificationEventType.PAYMENT_CONFIRMED,
        title: "Payment Confirmed for AKV-20261207-202020",
      }),
    });

    await dispatchSubscriptionRenewalReminderNotification(db, {
      subscriptionId: "sub-1",
      subscriptionNumber: "SUB-20261207-001",
      packageName: "Weekly Healthy Snack Box",
      nextRenewalDate: new Date("2026-12-10T00:00:00Z"),
      amount: 799,
      userId: "cust-1",
      customerPhone: "9876543210",
    });

    expect(mockPrisma.customerNotification.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        eventType: NotificationEventType.SUBSCRIPTION_RENEWAL_REMINDER,
        subscriptionId: "sub-1",
      }),
    });
  });

  it("supports pluggable WhatsApp & future channels while honoring opt-out", async () => {
    const mockSend = vi.fn().mockResolvedValue({
      status: NotificationDeliveryStatus.SENT,
      providerKey: "CUSTOM_APPROVED_BSP",
      externalMessageId: "wamid.xyz123",
    });

    const mockWhatsappProvider: NotificationProviderAdapter = {
      channel: NotificationChannel.WHATSAPP,
      providerKey: "CUSTOM_APPROVED_BSP",
      isConfigured: () => true,
      getPublicStatus: () => ({
        channel: NotificationChannel.WHATSAPP,
        providerKey: "CUSTOM_APPROVED_BSP",
        configured: true,
        mode: "META_CLOUD_API",
        description: "Test approved provider",
      }),
      send: mockSend,
    };
    registerNotificationProvider(mockWhatsappProvider);

    const db = mockPrisma as unknown as Parameters<typeof dispatchNotification>[0]["db"];

    // 1. Customer opted in -> invokes custom approved provider
    mockPrisma.customerProfile.findUnique.mockResolvedValueOnce({ whatsappOptIn: true });
    const res1 = await dispatchNotification({
      db,
      eventType: NotificationEventType.ORDER_ACCEPTED,
      audience: NotificationAudience.CUSTOMER,
      recipientUserId: "cust-1",
      recipientPhone: "9876543210",
      orderNumber: "AKV-111",
      title: "Order Accepted",
      message: "Kitchen queued your batch.",
    });

    expect(mockSend).toHaveBeenCalledTimes(1);
    expect(res1.find((r) => r.channel === NotificationChannel.WHATSAPP)?.result.status).toBe(
      NotificationDeliveryStatus.SENT
    );
    expect(mockPrisma.notificationDeliveryLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        channel: NotificationChannel.WHATSAPP,
        providerKey: "CUSTOM_APPROVED_BSP",
        status: NotificationDeliveryStatus.SENT,
        externalMessageId: "wamid.xyz123",
        recipientPhone: "+98****3210", // masked for privacy
      }),
    });

    // 2. Customer opted out -> WhatsApp skips delivery cleanly when checking live opt-out on default provider
    registerNotificationProvider(originalWhatsappAdapter);
    mockPrisma.customerProfile.findUnique.mockResolvedValueOnce({ whatsappOptIn: false });
    const res2 = await dispatchNotification({
      db,
      eventType: NotificationEventType.ORDER_PREPARING,
      audience: NotificationAudience.CUSTOMER,
      recipientUserId: "cust-1",
      recipientPhone: "9876543210",
      orderNumber: "AKV-111",
      title: "Preparing",
      message: "Cooking fresh.",
    });

    expect(res2.find((r) => r.channel === NotificationChannel.IN_APP)?.result.status).toBe(
      NotificationDeliveryStatus.SENT
    );
    expect(res2.find((r) => r.channel === NotificationChannel.WHATSAPP)?.result.status).toBe(
      NotificationDeliveryStatus.SKIPPED
    );
  });

  it("never exposes provider credentials to frontend APIs or status helpers", async () => {
    process.env.WHATSAPP_PROVIDER = "META_CLOUD_API";
    process.env.WHATSAPP_ACCESS_TOKEN = "SECRET_META_TOKEN_NEVER_EXPOSE";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "SECRET_PHONE_ID_999";
    process.env.WHATSAPP_WEBHOOK_SECRET = "SUPER_SECRET_HMAC_KEY";

    const publicStatuses = listPublicNotificationProviderStatuses();
    const serialized = JSON.stringify(publicStatuses);
    expect(serialized).not.toContain("SECRET_META_TOKEN_NEVER_EXPOSE");
    expect(serialized).not.toContain("SECRET_PHONE_ID_999");
    expect(serialized).not.toContain("SUPER_SECRET_HMAC_KEY");

    const app = createApp();
    mockPrisma.user.findUnique.mockResolvedValueOnce(
      makeAuthUser("admin-1", RoleCode.ADMIN, [PERMISSIONS.ADMIN_ACCESS])
    );
    mockPrisma.adminNotification.findMany.mockResolvedValueOnce([]);
    mockPrisma.adminNotification.count.mockResolvedValueOnce(0);
    mockPrisma.notificationDeliveryLog.findMany.mockResolvedValueOnce([]);

    const adminRes = await request(app)
      .get("/api/admin/notifications")
      .set("Cookie", cookieFor("admin-1", RoleCode.ADMIN));

    expect(adminRes.status).toBe(200);
    const adminBodyText = JSON.stringify(adminRes.body);
    expect(adminBodyText).not.toContain("SECRET_META_TOKEN_NEVER_EXPOSE");
    expect(adminBodyText).not.toContain("SECRET_PHONE_ID_999");
    expect(adminBodyText).not.toContain("SUPER_SECRET_HMAC_KEY");
    expect(
      adminRes.body.providers.find((p: { channel: string }) => p.channel === "WHATSAPP")
    ).toEqual(
      expect.objectContaining({
        channel: "WHATSAPP",
        configured: true,
        mode: "META_CLOUD_API",
      })
    );
  });

  it("enforces customer and admin notification RBAC and inbox operations", async () => {
    const app = createApp();

    // Unauthenticated blocked
    const unauthRes = await request(app).get("/api/notifications");
    expect(unauthRes.status).toBe(401);

    // Customer cannot access /api/admin/notifications
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("cust-1", RoleCode.CUSTOMER, []));
    const customerToAdmin = await request(app)
      .get("/api/admin/notifications")
      .set("Cookie", cookieFor("cust-1", RoleCode.CUSTOMER));
    expect(customerToAdmin.status).toBe(403);

    // Customer cannot mark another customer's notification read
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("cust-1", RoleCode.CUSTOMER, []));
    mockPrisma.customerNotification.findUnique.mockResolvedValueOnce({
      id: "notif-other",
      userId: "cust-2",
    });
    const wrongOwner = await request(app)
      .patch("/api/notifications/notif-other/read")
      .set("Cookie", cookieFor("cust-1", RoleCode.CUSTOMER));
    expect(wrongOwner.status).toBe(403);

    // Customer fetches inbox + updates WhatsApp opt-out
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("cust-1", RoleCode.CUSTOMER, []));
    mockPrisma.customerNotification.count.mockResolvedValueOnce(1).mockResolvedValueOnce(1);
    mockPrisma.customerNotification.findMany.mockResolvedValueOnce([
      {
        id: "notif-1",
        userId: "cust-1",
        title: "Order Placed",
        message: "Received",
        isRead: false,
      },
    ]);
    mockPrisma.customerProfile.findUnique.mockResolvedValueOnce({ whatsappOptIn: true });

    const inboxRes = await request(app)
      .get("/api/notifications")
      .set("Cookie", cookieFor("cust-1", RoleCode.CUSTOMER));
    expect(inboxRes.status).toBe(200);
    expect(inboxRes.body.unreadCount).toBe(1);
    expect(inboxRes.body.preferences.whatsappOptIn).toBe(true);
  });
});
