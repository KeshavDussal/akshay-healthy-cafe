import {
  DietType,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  RoleCode,
} from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAuthCookieName, signAuthToken } from "../src/lib/jwt.js";
import { PERMISSIONS } from "../src/lib/permissions.js";

const mockPrisma = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
  },
  order: {
    findUnique: vi.fn(),
    create: vi.fn(),
  },
  orderStatusHistory: {
    create: vi.fn(),
  },
  customerNotification: {
    create: vi.fn(),
  },
  cart: {
    findUnique: vi.fn(),
  },
  cartItem: {
    deleteMany: vi.fn(),
  },
  address: {
    findUnique: vi.fn(),
  },
  deliveryConfig: {
    findUnique: vi.fn(),
  },
  checkoutSession: {
    findUnique: vi.fn(),
    deleteMany: vi.fn(),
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
import { getAllowedDeliveryDates, normalizeDeliveryConfig } from "../src/lib/deliverySettings.js";

const COOKIE_NAME = getAuthCookieName();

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
      permissions: [{ permission: { id: "perm_1", key: PERMISSIONS.MENU_READ } }],
    },
  };
}

function makeCart() {
  return {
    id: "cart_1",
    userId: "cust_1",
    items: [
      {
        id: "ci_1",
        productId: "prod_avocado",
        variantId: "var_4pc",
        addonIds: ["addon_egg"],
        configSignature: "var_4pc::addon_egg",
        quantity: 1,
        snapshotUnitPrice: 444,
        product: {
          id: "prod_avocado",
          name: "Smashed Avocado Multigrain Toast",
          slug: "avocado-toast",
          imageUrl: "/images/hero-cafe.jpg",
          dietType: DietType.VEG,
          basePrice: 249,
          discountedPrice: 219,
          isActive: true,
          isAvailable: true,
          prepTimeMins: 12,
          category: { name: "Healthy Breakfast", slug: "healthy-breakfast", isActive: true },
          variants: [
            {
              id: "var_4pc",
              label: "4 pieces",
              price: 449,
              discountedPrice: 399,
              isDefault: false,
              isAvailable: true,
            },
          ],
          addons: [
            {
              id: "addon_egg",
              name: "Organic Poached Egg",
              price: 45,
              dietType: DietType.NON_VEG,
              isAvailable: true,
            },
          ],
        },
      },
    ],
  };
}

function makeAddress(userId = "cust_1") {
  return {
    id: "addr_home",
    userId,
    label: "Home",
    recipientName: "Priya Nair",
    contactPhone: "9876543210",
    addressLine1: "Flat 302, Greenleaf Residency",
    addressLine2: "Indiranagar",
    landmark: "Near BDA Complex",
    city: "Bengaluru",
    state: "Karnataka",
    pincode: "560038",
    deliveryNotes: null,
    isDefault: true,
  };
}

function makePersistedOrder(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "ord_1",
    orderNumber: "AKV-20261204-123456",
    userId: "cust_1",
    idempotencyKey: "idem-key-1234",
    status: OrderStatus.PLACED,
    fulfillmentType: "DELIVERY",
    deliveryDate: "2026-12-04",
    deliverySlot: "ASAP",
    deliverySlotLabel: "Express / ASAP Delivery (30–40 mins from order confirmation)",
    deliveryInstructions: "Leave at door",
    customerName: "Priya Nair",
    customerEmail: "priya@example.com",
    customerPhone: "9876543210",
    deliveryAddressSnapshot: makeAddress("cust_1"),
    pickupAddressSnapshot: null,
    originalSubtotal: 494,
    discountSavings: 50,
    subtotal: 444,
    deliveryFee: 35,
    totalAmount: 479,
    paymentMethod: PaymentMethod.CASH_ON_DELIVERY,
    paymentStatus: PaymentStatus.PENDING,
    paymentProvider: "PAY_ON_DELIVERY_CASH",
    gatewayOrderId: null,
    placedAt: new Date("2026-12-04T16:30:00Z"),
    statusHistory: [],
    items: [
      {
        id: "oi_1",
        orderId: "ord_1",
        productId: "prod_avocado",
        productName: "Smashed Avocado Multigrain Toast",
        productSlug: "avocado-toast",
        imageUrl: "/images/hero-cafe.jpg",
        dietType: DietType.VEG,
        variantId: "var_4pc",
        variantLabel: "4 pieces",
        addonsSnapshot: [
          { id: "addon_egg", name: "Organic Poached Egg", price: 45, dietType: DietType.NON_VEG },
        ],
        quantity: 1,
        unitOriginalPrice: 494,
        unitPrice: 444,
        lineTotal: 444,
      },
    ],
    ...overrides,
  };
}

describe("Order Placement API (/api/orders)", () => {
  const app = createApp();
  const baseConfig = normalizeDeliveryConfig(null);
  const dates = getAllowedDeliveryDates(new Date(), baseConfig.operatingDays);
  const todayDate = dates[0].date;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
    mockPrisma.deliveryConfig.findUnique.mockResolvedValue(baseConfig);
    mockPrisma.checkoutSession.findUnique.mockResolvedValue({ id: "chk_1" });
    mockPrisma.cartItem.deleteMany.mockResolvedValue({ count: 1 });
    mockPrisma.checkoutSession.deleteMany.mockResolvedValue({ count: 1 });
    mockPrisma.$transaction.mockImplementation(async (callback: unknown) => {
      if (typeof callback === "function") {
        return (callback as (tx: typeof mockPrisma) => Promise<unknown>)(mockPrisma);
      }
      return callback;
    });
  });

  function cookieFor(userId = "cust_1", role: RoleCode = RoleCode.CUSTOMER) {
    const { token } = signAuthToken({ userId, role, tokenVersion: 0 });
    return `${COOKIE_NAME}=${token}`;
  }

  it("blocks unauthenticated requests (401) and non-customer roles (403)", async () => {
    const unauth = await request(app).post("/api/orders").send({});
    expect(unauth.status).toBe(401);

    mockPrisma.user.findUnique.mockResolvedValueOnce(makeUser("staff_1", RoleCode.KITCHEN_STAFF));
    const forbidden = await request(app)
      .post("/api/orders")
      .set("Cookie", [cookieFor("staff_1", RoleCode.KITCHEN_STAFF)])
      .send({ paymentMethod: PaymentMethod.CASH_ON_DELIVERY });
    expect(forbidden.status).toBe(403);
  });

  it("creates Order + OrderItem snapshots transactionally and clears cart + checkout draft", async () => {
    mockPrisma.user.findUnique
      .mockResolvedValueOnce(makeUser("cust_1")) // auth middleware
      .mockResolvedValueOnce(makeUser("cust_1")); // customer snapshot fetch
    mockPrisma.order.findUnique.mockResolvedValueOnce(null);
    mockPrisma.cart.findUnique.mockResolvedValueOnce(makeCart());
    mockPrisma.address.findUnique.mockResolvedValueOnce(makeAddress("cust_1"));

    let createdOrderPayload: Record<string, unknown> = {};
    mockPrisma.order.create.mockImplementationOnce(async ({ data }) => {
      createdOrderPayload = data;
      return makePersistedOrder({
        orderNumber: data.orderNumber,
        idempotencyKey: data.idempotencyKey,
        paymentMethod: data.paymentMethod,
        paymentStatus: data.paymentStatus,
      });
    });
    mockPrisma.order.findUnique.mockResolvedValueOnce(
      makePersistedOrder({
        paymentMethod: PaymentMethod.UPI_ON_DELIVERY,
        paymentStatus: PaymentStatus.PENDING,
      })
    );

    const res = await request(app)
      .post("/api/orders")
      .set("Cookie", [cookieFor("cust_1")])
      .send({
        fulfillmentType: "DELIVERY",
        addressId: "addr_home",
        deliveryDate: todayDate,
        deliverySlot: "ASAP",
        deliveryInstructions: "Leave at door",
        paymentMethod: PaymentMethod.UPI_ON_DELIVERY,
        idempotencyKey: "unique-client-key-001",
      });

    expect(res.status).toBe(201);
    expect(res.body.order.status).toBe(OrderStatus.PLACED);
    expect(res.body.order.orderNumber).toMatch(/^AKV-\d{8}-\d{6}$/);
    expect(createdOrderPayload).toMatchObject({
      userId: "cust_1",
      status: OrderStatus.PLACED,
      customerName: "Priya Nair",
      customerEmail: "priya@example.com",
      subtotal: 444,
      deliveryFee: 35,
      totalAmount: 479,
      paymentMethod: PaymentMethod.UPI_ON_DELIVERY,
      paymentStatus: PaymentStatus.PENDING,
      paymentProvider: "PAY_ON_DELIVERY_UPI",
    });

    expect(mockPrisma.cartItem.deleteMany).toHaveBeenCalledWith({
      where: { cart: { userId: "cust_1" } },
    });
    expect(mockPrisma.checkoutSession.deleteMany).toHaveBeenCalledWith({
      where: { userId: "cust_1" },
    });
  });

  it("prevents duplicate order submissions for identical idempotencyKey", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeUser("cust_1"));
    mockPrisma.order.findUnique.mockResolvedValueOnce(makePersistedOrder());

    const res = await request(app)
      .post("/api/orders")
      .set("Cookie", [cookieFor("cust_1")])
      .set("Idempotency-Key", "idem-key-1234")
      .send({
        paymentMethod: PaymentMethod.CASH_ON_DELIVERY,
      });

    expect(res.status).toBe(200);
    expect(res.body.duplicatePrevented).toBe(true);
    expect(res.body.order.orderNumber).toBe("AKV-20261204-123456");
    expect(mockPrisma.order.create).not.toHaveBeenCalled();
    expect(mockPrisma.cartItem.deleteMany).not.toHaveBeenCalled();
  });

  it("handles concurrent P2002 idempotency race gracefully and returns original order", async () => {
    mockPrisma.user.findUnique
      .mockResolvedValueOnce(makeUser("cust_1"))
      .mockResolvedValueOnce(makeUser("cust_1"));
    mockPrisma.order.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(makePersistedOrder());
    mockPrisma.cart.findUnique.mockResolvedValueOnce(makeCart());
    mockPrisma.address.findUnique.mockResolvedValueOnce(makeAddress("cust_1"));

    const p2002 = new Prisma.PrismaClientKnownRequestError("Unique constraint", {
      code: "P2002",
      clientVersion: "6.0.0",
    });
    mockPrisma.$transaction.mockRejectedValueOnce(p2002);

    const res = await request(app)
      .post("/api/orders")
      .set("Cookie", [cookieFor("cust_1")])
      .send({
        fulfillmentType: "DELIVERY",
        addressId: "addr_home",
        deliveryDate: todayDate,
        deliverySlot: "ASAP",
        paymentMethod: PaymentMethod.CASH_ON_DELIVERY,
        idempotencyKey: "idem-key-1234",
      });

    expect(res.status).toBe(200);
    expect(res.body.duplicatePrevented).toBe(true);
    expect(res.body.order.orderNumber).toBe("AKV-20261204-123456");
  });

  it("rejects ONLINE_RAZORPAY cleanly through payment abstraction without clearing cart", async () => {
    mockPrisma.user.findUnique
      .mockResolvedValueOnce(makeUser("cust_1"))
      .mockResolvedValueOnce(makeUser("cust_1"));
    mockPrisma.order.findUnique.mockResolvedValueOnce(null);
    mockPrisma.cart.findUnique.mockResolvedValueOnce(makeCart());
    mockPrisma.address.findUnique.mockResolvedValueOnce(makeAddress("cust_1"));

    const res = await request(app)
      .post("/api/orders")
      .set("Cookie", [cookieFor("cust_1")])
      .send({
        fulfillmentType: "DELIVERY",
        addressId: "addr_home",
        deliveryDate: todayDate,
        deliverySlot: "ASAP",
        paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
        idempotencyKey: "idem-razorpay-001",
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/razorpay/i);
    expect(mockPrisma.order.create).not.toHaveBeenCalled();
    expect(mockPrisma.cartItem.deleteMany).not.toHaveBeenCalled();
  });

  it("returns order confirmation only to owning customer or ADMIN via GET /api/orders/:orderNumber", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeUser("cust_1"));
    mockPrisma.order.findUnique.mockResolvedValueOnce(makePersistedOrder({ userId: "cust_1" }));

    const ownRes = await request(app)
      .get("/api/orders/AKV-20261204-123456")
      .set("Cookie", [cookieFor("cust_1")]);
    expect(ownRes.status).toBe(200);
    expect(ownRes.body.order.orderNumber).toBe("AKV-20261204-123456");

    mockPrisma.user.findUnique.mockResolvedValueOnce(makeUser("cust_other"));
    mockPrisma.order.findUnique.mockResolvedValueOnce(makePersistedOrder({ userId: "cust_1" }));

    const otherRes = await request(app)
      .get("/api/orders/AKV-20261204-123456")
      .set("Cookie", [cookieFor("cust_other")]);
    expect(otherRes.status).toBe(403);
  });
});
