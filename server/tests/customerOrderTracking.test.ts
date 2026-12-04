import { DietType, OrderStatus, PaymentMethod, PaymentStatus, RoleCode } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAuthCookieName, signAuthToken } from "../src/lib/jwt.js";
import { PERMISSIONS } from "../src/lib/permissions.js";

const mockPrisma = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
  },
  order: {
    count: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  orderStatusHistory: {
    create: vi.fn(),
  },
  customerNotification: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
  product: {
    findMany: vi.fn(),
  },
  cart: {
    upsert: vi.fn(),
    findUnique: vi.fn(),
  },
  cartItem: {
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  deliveryConfig: {
    findUnique: vi.fn(),
  },
  revokedToken: {
    findUnique: vi.fn(),
  },
  $transaction: vi.fn(),
  $queryRaw: vi.fn(),
}));

vi.mock("../src/lib/prisma.js", () => ({
  prisma: mockPrisma,
  connectDatabase: vi.fn(),
  disconnectDatabase: vi.fn(),
  checkDatabaseHealth: vi.fn().mockResolvedValue({ connected: true, latencyMs: 1 }),
}));

import { createApp } from "../src/app.js";
import { normalizeDeliveryConfig } from "../src/lib/deliverySettings.js";

const COOKIE_NAME = getAuthCookieName();

function cookieFor(userId = "cust_1", role: RoleCode = RoleCode.CUSTOMER) {
  const { token } = signAuthToken({ userId, role, tokenVersion: 0 });
  return `${COOKIE_NAME}=${token}`;
}

function makeUser(id = "cust_1", role: RoleCode = RoleCode.CUSTOMER) {
  return {
    id,
    email: "priya@example.com",
    fullName: "Priya Nair",
    phone: "9876543210",
    passwordHash: "hashed",
    tokenVersion: 0,
    isBlocked: false,
    role: {
      id: `role_${role}`,
      code: role,
      name: role,
      isActive: true,
      permissions: [
        { permission: { id: "perm_1", key: PERMISSIONS.ORDERS_READ_OWN } },
        { permission: { id: "perm_2", key: PERMISSIONS.ORDERS_CREATE } },
      ],
    },
  };
}

function makeOrderRecord(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "ord_track_1",
    orderNumber: "AKV-20261204-555111",
    userId: "cust_1",
    idempotencyKey: "idem-track-1",
    status: OrderStatus.PLACED,
    fulfillmentType: "DELIVERY",
    deliveryDate: "2026-12-04",
    deliverySlot: "ASAP",
    deliverySlotLabel: "Express / ASAP Delivery (30–40 mins from order confirmation)",
    deliveryInstructions: "Ring bell once",
    estimatedDeliveryText: "30-45 mins",
    cancellationReason: null,
    cancelledAt: null,
    customerName: "Priya Nair",
    customerEmail: "priya@example.com",
    customerPhone: "9876543210",
    deliveryAddressSnapshot: {
      id: "addr_home",
      label: "Home",
      recipientName: "Priya Nair",
      contactPhone: "9876543210",
      addressLine1: "42 Indiranagar 100ft Road",
      addressLine2: "Apt 3B",
      landmark: "Near Metro Station",
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "560038",
    },
    pickupAddressSnapshot: null,
    originalSubtotal: 420,
    discountSavings: 30,
    subtotal: 390,
    deliveryFee: 35,
    totalAmount: 425,
    paymentMethod: PaymentMethod.CASH_ON_DELIVERY,
    paymentStatus: PaymentStatus.PENDING,
    paymentProvider: "PAY_ON_DELIVERY_CASH",
    gatewayOrderId: null,
    placedAt: new Date("2026-12-04T12:00:00Z"),
    updatedAt: new Date("2026-12-04T12:00:00Z"),
    statusHistory: [
      {
        id: "hist_1",
        orderId: "ord_track_1",
        status: OrderStatus.PLACED,
        note: "Order received by Akshav Healthy Cafe kitchen.",
        createdAt: new Date("2026-12-04T12:00:00Z"),
      },
    ],
    items: [
      {
        id: "oi_1",
        orderId: "ord_track_1",
        productId: "prod_bowl",
        productName: "Quinoa & Roasted Veggie Power Bowl",
        productSlug: "quinoa-power-bowl",
        imageUrl: "/images/hero-cafe.jpg",
        dietType: DietType.VEG,
        variantId: "var_reg",
        variantLabel: "Regular (350g)",
        addonsSnapshot: [
          { id: "addon_feta", name: "Herb Crumbled Paneer", price: 40, dietType: DietType.VEG },
        ],
        quantity: 1,
        unitOriginalPrice: 420,
        unitPrice: 390,
        lineTotal: 390,
      },
      {
        id: "oi_2",
        orderId: "ord_track_1",
        productId: "prod_retired",
        productName: "Seasonal Mango Smoothie",
        productSlug: "seasonal-mango-smoothie",
        imageUrl: "/images/hero-cafe.jpg",
        dietType: DietType.VEG,
        variantId: null,
        variantLabel: null,
        addonsSnapshot: [],
        quantity: 2,
        unitOriginalPrice: 180,
        unitPrice: 180,
        lineTotal: 360,
      },
    ],
    ...overrides,
  };
}

describe("Customer Order Tracking APIs (/api/orders)", () => {
  const app = createApp();
  const baseConfig = normalizeDeliveryConfig(null);

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
    mockPrisma.deliveryConfig.findUnique.mockResolvedValue(baseConfig);
    mockPrisma.customerNotification.count.mockResolvedValue(1);
    mockPrisma.$transaction.mockImplementation(async (callback: unknown) => {
      if (typeof callback === "function") {
        return (callback as (tx: typeof mockPrisma) => Promise<unknown>)(mockPrisma);
      }
      return callback;
    });
  });

  it("lists only authenticated customer's paginated orders with filters, policy, and progression", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeUser("cust_1"));
    mockPrisma.order.count.mockResolvedValueOnce(1);
    mockPrisma.order.findMany.mockResolvedValueOnce([
      makeOrderRecord({ status: OrderStatus.PREPARING }),
    ]);

    const res = await request(app)
      .get("/api/orders?page=1&limit=5&filter=ACTIVE")
      .set("Cookie", [cookieFor("cust_1")]);

    expect(res.status).toBe(200);
    expect(mockPrisma.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userId: "cust_1",
        }),
      })
    );
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({
      orderNumber: "AKV-20261204-555111",
      status: OrderStatus.PREPARING,
      canCancel: false,
      estimatedDeliveryDisplay: "30-45 mins",
    });
    expect(res.body.items[0].whatsappContactUrl).toContain("https://wa.me/");
    expect(res.body.items[0].progressionSteps).toHaveLength(6);
    expect(res.body.unreadNotifications).toBe(1);
    expect(res.body.policy.allowOrderCancellation).toBe(true);
  });

  it("returns pickup progression steps without OUT_FOR_DELIVERY and hides ETA when DELIVERED", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeUser("cust_1"));
    mockPrisma.order.findUnique.mockResolvedValueOnce(
      makeOrderRecord({
        fulfillmentType: "PICKUP",
        status: OrderStatus.DELIVERED,
        deliveryAddressSnapshot: null,
        pickupAddressSnapshot: "42 Indiranagar 100ft Road",
      })
    );

    const res = await request(app)
      .get("/api/orders/AKV-20261204-555111")
      .set("Cookie", [cookieFor("cust_1")]);

    expect(res.status).toBe(200);
    expect(res.body.order.progressionSteps.map((s: { status: string }) => s.status)).not.toContain(
      "OUT_FOR_DELIVERY"
    );
    expect(res.body.order.estimatedDeliveryDisplay).toBeNull();
  });

  it("blocks accessing, cancelling, or reordering another customer's order (403)", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeUser("cust_other"));
    mockPrisma.order.findUnique.mockResolvedValueOnce(makeOrderRecord({ userId: "cust_1" }));

    const viewRes = await request(app)
      .get("/api/orders/AKV-20261204-555111")
      .set("Cookie", [cookieFor("cust_other")]);
    expect(viewRes.status).toBe(403);

    mockPrisma.user.findUnique.mockResolvedValueOnce(makeUser("cust_other"));
    mockPrisma.order.findUnique.mockResolvedValueOnce(makeOrderRecord({ userId: "cust_1" }));

    const cancelRes = await request(app)
      .post("/api/orders/AKV-20261204-555111/cancel")
      .set("Cookie", [cookieFor("cust_other")])
      .send({ reason: "Wrong address" });
    expect(cancelRes.status).toBe(403);

    mockPrisma.user.findUnique.mockResolvedValueOnce(makeUser("cust_other"));
    mockPrisma.order.findUnique.mockResolvedValueOnce(makeOrderRecord({ userId: "cust_1" }));

    const reorderRes = await request(app)
      .post("/api/orders/AKV-20261204-555111/reorder")
      .set("Cookie", [cookieFor("cust_other")]);
    expect(reorderRes.status).toBe(403);
  });

  it("cancels PLACED order according to configured policy and logs history + notification", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeUser("cust_1"));
    mockPrisma.order.findUnique
      .mockResolvedValueOnce(makeOrderRecord({ status: OrderStatus.PLACED }))
      .mockResolvedValueOnce(
        makeOrderRecord({
          status: OrderStatus.CANCELLED,
          cancellationReason: "Need to change slot",
          cancelledAt: new Date("2026-12-04T12:05:00Z"),
        })
      );
    mockPrisma.order.update.mockResolvedValueOnce({ id: "ord_track_1" });

    const res = await request(app)
      .post("/api/orders/AKV-20261204-555111/cancel")
      .set("Cookie", [cookieFor("cust_1")])
      .send({ reason: "Need to change slot" });

    expect(res.status).toBe(200);
    expect(res.body.order.status).toBe(OrderStatus.CANCELLED);
    expect(mockPrisma.orderStatusHistory.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        orderId: "ord_track_1",
        status: OrderStatus.CANCELLED,
        note: "Need to change slot",
      }),
    });
    expect(mockPrisma.customerNotification.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: "cust_1",
        orderNumber: "AKV-20261204-555111",
        status: OrderStatus.CANCELLED,
      }),
    });
  });

  it("rejects cancellation when kitchen is PREPARING or policy disables cancellation (409)", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeUser("cust_1"));
    mockPrisma.order.findUnique.mockResolvedValueOnce(
      makeOrderRecord({ status: OrderStatus.PREPARING })
    );

    const preparingRes = await request(app)
      .post("/api/orders/AKV-20261204-555111/cancel")
      .set("Cookie", [cookieFor("cust_1")])
      .send({});

    expect(preparingRes.status).toBe(409);
    expect(mockPrisma.order.update).not.toHaveBeenCalled();

    // Policy disables cancellation completely
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeUser("cust_1"));
    mockPrisma.order.findUnique.mockResolvedValueOnce(
      makeOrderRecord({ status: OrderStatus.PLACED })
    );
    mockPrisma.deliveryConfig.findUnique.mockResolvedValueOnce({
      ...baseConfig,
      allowOrderCancellation: false,
    });

    const disabledRes = await request(app)
      .post("/api/orders/AKV-20261204-555111/cancel")
      .set("Cookie", [cookieFor("cust_1")])
      .send({});

    expect(disabledRes.status).toBe(409);
    expect(disabledRes.body.error).toMatch(/disabled/i);
  });

  it("reorders available items with live prices and skips unavailable ones", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeUser("cust_1"));
    mockPrisma.order.findUnique.mockResolvedValueOnce(makeOrderRecord());
    mockPrisma.product.findMany.mockResolvedValueOnce([
      {
        id: "prod_bowl",
        name: "Quinoa & Roasted Veggie Power Bowl",
        slug: "quinoa-power-bowl",
        imageUrl: "/images/hero-cafe.jpg",
        dietType: DietType.VEG,
        basePrice: 380,
        discountedPrice: null,
        isActive: true,
        isAvailable: true,
        category: { name: "Bowls", slug: "bowls", isActive: true },
        variants: [
          {
            id: "var_reg",
            label: "Regular (350g)",
            price: 380,
            discountedPrice: null,
            isAvailable: true,
            isDefault: true,
          },
        ],
        addons: [
          {
            id: "addon_feta",
            name: "Herb Crumbled Paneer",
            price: 45,
            dietType: DietType.VEG,
            isAvailable: true,
          },
        ],
      },
      // prod_retired omitted -> unavailable
    ]);
    mockPrisma.cart.upsert.mockResolvedValueOnce({ id: "cart_1", userId: "cust_1" });
    mockPrisma.cartItem.findUnique.mockResolvedValueOnce(null);
    mockPrisma.cartItem.create.mockResolvedValueOnce({ id: "ci_new" });
    mockPrisma.cart.findUnique.mockResolvedValueOnce({
      id: "cart_1",
      userId: "cust_1",
      items: [
        {
          id: "ci_new",
          productId: "prod_bowl",
          variantId: "var_reg",
          addonIds: ["addon_feta"],
          configSignature: "var:var_reg::addons:addon_feta",
          quantity: 1,
          snapshotUnitPrice: 425,
          product: {
            id: "prod_bowl",
            name: "Quinoa & Roasted Veggie Power Bowl",
            slug: "quinoa-power-bowl",
            imageUrl: "/images/hero-cafe.jpg",
            dietType: DietType.VEG,
            basePrice: 380,
            discountedPrice: null,
            isActive: true,
            isAvailable: true,
            category: { name: "Bowls", slug: "bowls", isActive: true },
            variants: [
              {
                id: "var_reg",
                label: "Regular (350g)",
                price: 380,
                discountedPrice: null,
                isAvailable: true,
                isDefault: true,
              },
            ],
            addons: [
              {
                id: "addon_feta",
                name: "Herb Crumbled Paneer",
                price: 45,
                dietType: DietType.VEG,
                isAvailable: true,
              },
            ],
          },
        },
      ],
    });

    const res = await request(app)
      .post("/api/orders/AKV-20261204-555111/reorder")
      .set("Cookie", [cookieFor("cust_1")]);

    expect(res.status).toBe(200);
    expect(res.body.addedCount).toBe(1);
    expect(res.body.skippedCount).toBe(1);
    expect(res.body.skippedItems[0].productName).toBe("Seasonal Mango Smoothie");
    expect(mockPrisma.cartItem.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        productId: "prod_bowl",
        snapshotUnitPrice: 425,
      }),
    });
    expect(res.body.cart.subtotal).toBe(425);
  });

  it("manages customer order notifications with strict ownership enforcement", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeUser("cust_1"));
    mockPrisma.customerNotification.findMany.mockResolvedValueOnce([
      {
        id: "notif_1",
        userId: "cust_1",
        orderId: "ord_track_1",
        orderNumber: "AKV-20261204-555111",
        status: OrderStatus.ACCEPTED,
        title: "Order Accepted by Kitchen",
        message: "Order AKV-20261204-555111 accepted.",
        isRead: false,
        createdAt: new Date("2026-12-04T12:02:00Z"),
      },
    ]);
    mockPrisma.customerNotification.count.mockResolvedValueOnce(1);

    const listRes = await request(app)
      .get("/api/orders/notifications")
      .set("Cookie", [cookieFor("cust_1")]);
    expect(listRes.status).toBe(200);
    expect(listRes.body.unreadCount).toBe(1);

    // Other customer cannot mark cust_1 notification as read
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeUser("cust_other"));
    mockPrisma.customerNotification.findUnique.mockResolvedValueOnce({
      id: "notif_1",
      userId: "cust_1",
    });

    const forbiddenRead = await request(app)
      .patch("/api/orders/notifications/notif_1/read")
      .set("Cookie", [cookieFor("cust_other")]);
    expect(forbiddenRead.status).toBe(403);

    // Owning customer can mark all read
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeUser("cust_1"));
    mockPrisma.customerNotification.updateMany.mockResolvedValueOnce({ count: 1 });
    const markAll = await request(app)
      .patch("/api/orders/notifications/read-all")
      .set("Cookie", [cookieFor("cust_1")]);
    expect(markAll.status).toBe(200);
  });
});
