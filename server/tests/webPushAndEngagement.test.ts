import { OrderStatus, RoleCode } from "@prisma/client";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAuthCookieName, signAuthToken } from "../src/lib/jwt.js";
import { PERMISSIONS } from "../src/lib/permissions.js";
import { createVapidJwt, encryptWebPushPayload, generateVapidKeyPair } from "../src/lib/webPush.js";

const mockPrisma = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  revokedToken: { findUnique: vi.fn() },
  deliveryConfig: { findUnique: vi.fn() },
  product: { findMany: vi.fn() },
  coupon: { findMany: vi.fn() },
  orderItem: { findMany: vi.fn() },
  order: { findUnique: vi.fn() },
  orderReview: { upsert: vi.fn() },
  pushSubscription: {
    count: vi.fn(),
    upsert: vi.fn(),
    updateMany: vi.fn(),
    findMany: vi.fn(),
  },
  customerProfile: {
    upsert: vi.fn(),
  },
  $queryRaw: vi.fn(),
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
    fullName: role === RoleCode.ADMIN ? "Owner" : "Aarav Deshmukh",
    phone: "9876543210",
    isBlocked: false,
    tokenVersion: 0,
    role: {
      code: role,
      isActive: true,
      permissions: permissions.map((key) => ({ permission: { key } })),
    },
  };
}

describe("Web Push, Cart Upsells, Batch Scarcity & Post-Delivery Ratings", () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    vi.resetAllMocks();
    process.env = { ...origEnv };
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
  });

  afterEach(() => {
    process.env = { ...origEnv };
  });

  it("generates valid VAPID P-256 keys, signs ES256 JWT, and encrypts RFC 8291 aes128gcm payload", () => {
    const serverVapid = generateVapidKeyPair();
    const browserKeys = generateVapidKeyPair();
    const authSecret = Buffer.alloc(16, 7).toString("base64url");

    const jwt = createVapidJwt({
      audience: "https://fcm.googleapis.com",
      publicKey: serverVapid.publicKey,
      privateKey: serverVapid.privateKey,
      subject: "mailto:hello@akshavhealthycafe.com",
    });

    const parts = jwt.split(".");
    expect(parts).toHaveLength(3);

    const encrypted = encryptWebPushPayload(
      JSON.stringify({ title: "Order Ready", body: "Out for delivery" }),
      browserKeys.publicKey,
      authSecret
    );

    // 16 byte salt + 4 byte rs (4096) + 1 byte idlen (65) + 65 byte public key + ciphertext + 16 byte GCM tag
    expect(encrypted.length).toBeGreaterThan(86 + 16);
    expect(encrypted.readUInt32BE(16)).toBe(4096);
    expect(encrypted.readUInt8(20)).toBe(65);
  });

  it("returns cart upsells with delivery threshold, active coupons, and prioritized affordable items", async () => {
    mockPrisma.deliveryConfig.findUnique.mockResolvedValueOnce(null);
    mockPrisma.product.findMany.mockResolvedValueOnce([
      {
        id: "prod_pizza",
        name: "Farmhouse Pizza",
        slug: "farmhouse-pizza",
        basePrice: 219,
        discountedPrice: null,
        dailyStockLimit: 20,
        variants: [],
        addons: [],
      },
      {
        id: "prod_corn",
        name: "Classic Masala Sweet Corn",
        slug: "classic-masala-sweet-corn",
        basePrice: 60,
        discountedPrice: null,
        dailyStockLimit: 10,
        variants: [],
        addons: [],
      },
    ]);
    mockPrisma.coupon.findMany.mockResolvedValueOnce([
      {
        code: "XMAS20",
        title: "Christmas Healthy Feast",
        description: "20% off ₹349+",
        discountType: "PERCENTAGE",
        discountValue: 20,
        maxDiscountAmount: 150,
        minOrderAmount: 349,
        isFirstOrderOnly: false,
      },
    ]);
    mockPrisma.orderItem.findMany.mockResolvedValueOnce([{ productId: "prod_corn", quantity: 6 }]);

    const app = createApp();
    const res = await request(app).get("/api/cart-upsells");

    expect(res.status).toBe(200);
    expect(res.body.delivery.freeDeliveryThreshold).toBe(499);
    expect(res.body.activeCoupons[0].code).toBe("XMAS20");
    // Item <= 100 comes first and has remainingStockToday = 10 - 6 = 4
    expect(res.body.suggestions[0].id).toBe("prod_corn");
    expect(res.body.suggestions[0].remainingStockToday).toBe(4);
  });

  it("allows owning customer to 1-tap rate a DELIVERED order and rejects non-delivered orders", async () => {
    const app = createApp();

    // Reject PLACED order
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("cust_1", RoleCode.CUSTOMER, []));
    mockPrisma.order.findUnique.mockResolvedValueOnce({
      id: "ord_1",
      orderNumber: "AKV-20261223-111111",
      userId: "cust_1",
      status: OrderStatus.PLACED,
    });

    const earlyRes = await request(app)
      .post("/api/orders/AKV-20261223-111111/rating")
      .set("Cookie", [cookieFor("cust_1", RoleCode.CUSTOMER)])
      .send({ rating: 5 });
    expect(earlyRes.status).toBe(409);

    // Accept DELIVERED order
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("cust_1", RoleCode.CUSTOMER, []));
    mockPrisma.order.findUnique.mockResolvedValueOnce({
      id: "ord_2",
      orderNumber: "AKV-20261223-222222",
      userId: "cust_1",
      status: OrderStatus.DELIVERED,
    });
    mockPrisma.orderReview.upsert.mockResolvedValueOnce({
      id: "rev_1",
      rating: 5,
      comment: "Crisp avocado toast!",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const okRes = await request(app)
      .post("/api/orders/AKV-20261223-222222/rating")
      .set("Cookie", [cookieFor("cust_1", RoleCode.CUSTOMER)])
      .send({ rating: 5, comment: "Crisp avocado toast!" });

    expect(okRes.status).toBe(200);
    expect(okRes.body.review.rating).toBe(5);
    expect(okRes.body.review.comment).toBe("Crisp avocado toast!");
  });

  it("manages Web Push config, subscription lifecycle, and admin broadcast", async () => {
    const vapid = generateVapidKeyPair();
    process.env.VAPID_PUBLIC_KEY = vapid.publicKey;
    process.env.VAPID_PRIVATE_KEY = vapid.privateKey;

    const app = createApp();
    mockPrisma.user.findUnique.mockResolvedValue(
      makeAuthUser("admin_1", RoleCode.ADMIN, [PERMISSIONS.ADMIN_ACCESS])
    );
    mockPrisma.pushSubscription.count.mockResolvedValueOnce(1);

    const cfgRes = await request(app)
      .get("/api/notifications/push/config")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)]);
    expect(cfgRes.status).toBe(200);
    expect(cfgRes.body.configured).toBe(true);
    expect(cfgRes.body.publicKey).toBe(vapid.publicKey);
    expect(cfgRes.body.activeDeviceCount).toBe(1);

    const browserSub = generateVapidKeyPair();
    mockPrisma.pushSubscription.upsert.mockResolvedValueOnce({ id: "sub_1" });
    mockPrisma.customerProfile.upsert.mockResolvedValueOnce({ pushOptIn: true });

    const subRes = await request(app)
      .post("/api/notifications/push/subscribe")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)])
      .send({
        endpoint: "https://fcm.googleapis.com/fcm/send/sample-endpoint",
        keys: {
          p256dh: browserSub.publicKey,
          auth: Buffer.alloc(16, 3).toString("base64url"),
        },
      });
    expect(subRes.status).toBe(201);

    mockPrisma.pushSubscription.findMany.mockResolvedValueOnce([]);
    const broadcastRes = await request(app)
      .post("/api/admin/notifications/broadcast-push")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)])
      .send({
        title: "Fresh Morning Batch",
        message: "Avocado sourdough & smoothies ready in Pune!",
        url: "/menu",
      });
    expect(broadcastRes.status).toBe(200);
    expect(broadcastRes.body.recipientCount).toBe(0);
  });
});
