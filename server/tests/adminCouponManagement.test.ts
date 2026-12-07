import {
  CouponDiscountType,
  DietType,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  RoleCode,
} from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAllowedDeliveryDates } from "../src/lib/deliverySettings.js";
import { getAuthCookieName, signAuthToken } from "../src/lib/jwt.js";
import { PERMISSIONS } from "../src/lib/permissions.js";

const mockPrisma = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
  },
  coupon: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
  couponProduct: {
    deleteMany: vi.fn(),
  },
  couponUsage: {
    groupBy: vi.fn(),
    findMany: vi.fn(),
    aggregate: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
  },
  product: {
    findMany: vi.fn(),
    count: vi.fn(),
  },
  cart: {
    findUnique: vi.fn(),
  },
  cartItem: {
    deleteMany: vi.fn(),
  },
  address: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
  },
  deliveryConfig: {
    findUnique: vi.fn(),
  },
  checkoutSession: {
    findUnique: vi.fn(),
    update: vi.fn(),
    upsert: vi.fn(),
    deleteMany: vi.fn(),
  },
  order: {
    findUnique: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
  },
  orderStatusHistory: {
    create: vi.fn(),
  },
  customerNotification: {
    create: vi.fn(),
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

const COOKIE_NAME = getAuthCookieName();

function cookieFor(userId: string, role: RoleCode) {
  const { token } = signAuthToken({ userId, role, tokenVersion: 0 });
  return `${COOKIE_NAME}=${token}`;
}

function makeAuthUser(
  id: string,
  role: RoleCode,
  permissions: string[] = role === RoleCode.ADMIN
    ? [PERMISSIONS.ADMIN_ACCESS, PERMISSIONS.MENU_WRITE]
    : [PERMISSIONS.MENU_READ, PERMISSIONS.ORDERS_CREATE]
) {
  return {
    id,
    email: role === RoleCode.ADMIN ? "owner@akshavcafe.com" : "priya@example.com",
    fullName: role === RoleCode.ADMIN ? "Akshav Owner" : "Priya Nair",
    phone: "9876543210",
    passwordHash: "hashed",
    tokenVersion: 0,
    isBlocked: false,
    role: {
      id: `role_${role}`,
      code: role,
      name: role,
      isActive: true,
      permissions: permissions.map((key, idx) => ({
        permission: { id: `perm_${idx}`, key },
      })),
    },
  };
}

function makeDeliveryConfig() {
  return {
    id: "default",
    cafeName: "Akshav Healthy Cafe",
    tagline: "Zero-maida nourishment",
    isDeliveryEnabled: true,
    isPickupEnabled: true,
    pickupAddress: "Indiranagar Kitchen",
    serviceAreas: ["Indiranagar"],
    servicePincodes: ["560038"],
    minOrderAmount: 199,
    deliveryFee: 35,
    freeDeliveryThreshold: 499,
    operatingDays: ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"],
    operatingHours: "7:30 AM – 10:30 PM Daily",
    deliverySlots: [
      {
        id: "ASAP",
        label: "Express / ASAP Delivery",
        windowText: "30–40 mins",
        sameDayOnly: true,
        isActive: true,
      },
    ],
    estimatedDeliveryMins: "30–40 mins",
    whatsappNumber: "+917972413759",
    isAcceptingOrders: true,
    closureReason: null,
    allowOrderCancellation: true,
    cancellableStatuses: ["PLACED", "ACCEPTED"],
  };
}

function makeCart(items: Array<{ productId: string; name: string; price: number; qty?: number }>) {
  return {
    id: "cart_1",
    userId: "cust_1",
    items: items.map((entry, idx) => ({
      id: `ci_${idx + 1}`,
      productId: entry.productId,
      variantId: null,
      addonIds: [],
      configSignature: "base::",
      quantity: entry.qty ?? 1,
      snapshotUnitPrice: entry.price,
      product: {
        id: entry.productId,
        name: entry.name,
        slug: `slug-${entry.productId}`,
        imageUrl: "/images/hero-cafe.jpg",
        dietType: DietType.VEG,
        basePrice: entry.price,
        discountedPrice: null,
        isActive: true,
        isAvailable: true,
        category: { name: "Healthy Bowls", isActive: true },
        variants: [],
        addons: [],
      },
    })),
  };
}

function makeCouponRecord(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "coup_1",
    code: "AKSHAV15",
    title: "15% Off First Order",
    description: "Save 15% up to ₹120",
    discountType: CouponDiscountType.PERCENTAGE,
    discountValue: 15,
    maxDiscountAmount: 120,
    minOrderAmount: 299,
    isFirstOrderOnly: true,
    usageLimit: 100,
    perUserLimit: 1,
    usageCount: 3,
    startsAt: new Date(Date.now() - 86400000),
    expiresAt: new Date(Date.now() + 86400000 * 30),
    isActive: true,
    isStackable: false,
    applicableProducts: [],
    _count: { usages: 3 },
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe("Admin Coupon Management & Checkout Promo Integration", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: typeof mockPrisma) => unknown) => callback(mockPrisma)
    );
  });

  it("blocks unauthenticated and customer requests to /api/admin/coupons with 401/403", async () => {
    const unauth = await request(app).get("/api/admin/coupons");
    expect(unauth.status).toBe(401);

    mockPrisma.user.findUnique.mockResolvedValue(makeAuthUser("cust_1", RoleCode.CUSTOMER));
    const cust = await request(app)
      .get("/api/admin/coupons")
      .set("Cookie", cookieFor("cust_1", RoleCode.CUSTOMER));
    expect(cust.status).toBe(403);

    mockPrisma.user.findUnique.mockResolvedValue(
      makeAuthUser("admin_ro", RoleCode.ADMIN, [PERMISSIONS.ADMIN_ACCESS])
    );
    const missingPerm = await request(app)
      .get("/api/admin/coupons")
      .set("Cookie", cookieFor("admin_ro", RoleCode.ADMIN));
    expect(missingPerm.status).toBe(403);
  });

  it("lists coupons with KPI totals and usage history, and creates/toggles coupons safely", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(makeAuthUser("admin_1", RoleCode.ADMIN));
    const c1 = makeCouponRecord();
    mockPrisma.coupon.findMany.mockResolvedValue([c1]);
    mockPrisma.couponUsage.groupBy.mockResolvedValue([
      { couponId: "coup_1", _sum: { discountAmount: 270 }, _count: { id: 3 } },
    ]);
    mockPrisma.product.findMany.mockResolvedValue([
      {
        id: "prod_makhana",
        name: "Ghee Roasted Makhana",
        slug: "ghee-roasted-makhana",
        dietType: DietType.VEG,
        basePrice: 149,
        discountedPrice: 129,
        category: { name: "Healthy Snacks" },
      },
    ]);

    const listRes = await request(app)
      .get("/api/admin/coupons")
      .set("Cookie", cookieFor("admin_1", RoleCode.ADMIN));

    expect(listRes.status).toBe(200);
    expect(listRes.body.items).toHaveLength(1);
    expect(listRes.body.items[0].code).toBe("AKSHAV15");
    expect(listRes.body.items[0].totalDiscountGranted).toBe(270);
    expect(listRes.body.summary.activeCoupons).toBe(1);
    expect(listRes.body.summary.totalDiscountGranted).toBe(270);

    // Reject duplicate coupon code
    mockPrisma.coupon.findUnique.mockResolvedValueOnce({ id: "coup_1" });
    const dupRes = await request(app)
      .post("/api/admin/coupons")
      .set("Cookie", cookieFor("admin_1", RoleCode.ADMIN))
      .send({
        code: "akshav15",
        title: "Duplicate",
        discountType: "FLAT",
        discountValue: 50,
      });
    expect(dupRes.status).toBe(409);

    // Reject expiry earlier than start date
    const invalidDatesRes = await request(app)
      .post("/api/admin/coupons")
      .set("Cookie", cookieFor("admin_1", RoleCode.ADMIN))
      .send({
        code: "BADDATE",
        title: "Bad schedule",
        discountType: "FLAT",
        discountValue: 50,
        startsAt: "2026-12-20T10:00:00.000Z",
        expiresAt: "2026-12-10T10:00:00.000Z",
      });
    expect(invalidDatesRes.status).toBe(400);

    // Create product-specific coupon
    mockPrisma.coupon.findUnique.mockResolvedValueOnce(null);
    mockPrisma.product.count.mockResolvedValueOnce(1);
    mockPrisma.coupon.create.mockResolvedValueOnce(
      makeCouponRecord({
        id: "coup_2",
        code: "SNACK60",
        title: "₹60 Off Makhana",
        discountType: CouponDiscountType.FLAT,
        discountValue: 60,
        maxDiscountAmount: 60,
        minOrderAmount: 199,
        isFirstOrderOnly: false,
        applicableProducts: [
          {
            productId: "prod_makhana",
            product: {
              id: "prod_makhana",
              name: "Ghee Roasted Makhana",
              slug: "ghee-roasted-makhana",
              dietType: DietType.VEG,
              isActive: true,
            },
          },
        ],
      })
    );

    const createRes = await request(app)
      .post("/api/admin/coupons")
      .set("Cookie", cookieFor("admin_1", RoleCode.ADMIN))
      .send({
        code: "snack60",
        title: "₹60 Off Makhana",
        discountType: "FLAT",
        discountValue: 60,
        maxDiscountAmount: 60,
        minOrderAmount: 199,
        isFirstOrderOnly: false,
        productIds: ["prod_makhana"],
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.coupon.code).toBe("SNACK60");
    expect(createRes.body.coupon.productSpecific).toBe(true);

    // Toggle coupon off
    mockPrisma.coupon.findUnique.mockResolvedValueOnce(c1);
    mockPrisma.coupon.update.mockResolvedValueOnce({ ...c1, isActive: false });
    mockPrisma.couponUsage.aggregate.mockResolvedValueOnce({ _sum: { discountAmount: 270 } });

    const toggleRes = await request(app)
      .patch("/api/admin/coupons/coup_1/toggle")
      .set("Cookie", cookieFor("admin_1", RoleCode.ADMIN))
      .send({ isActive: false });

    expect(toggleRes.status).toBe(200);
    expect(toggleRes.body.coupon.isActive).toBe(false);
    expect(toggleRes.body.coupon.lifecycleStatus).toBe("DISABLED");
  });

  it("validates percentage cap, minimum order, first-order, expiry, and blocks stacking incompatible coupons", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(makeAuthUser("cust_1", RoleCode.CUSTOMER));
    mockPrisma.deliveryConfig.findUnique.mockResolvedValue(makeDeliveryConfig());
    mockPrisma.checkoutSession.findUnique.mockResolvedValue(null);
    mockPrisma.cart.findUnique.mockResolvedValue(
      makeCart([
        { productId: "prod_pizza", name: "Farmhouse Whole-Wheat Pizza", price: 350, qty: 3 },
      ])
    );

    // 1) Block multiple coupons passed as array or comma-separated codes
    const multiArrayRes = await request(app)
      .post("/api/checkout/coupon/validate")
      .set("Cookie", cookieFor("cust_1", RoleCode.CUSTOMER))
      .send({ couponCodes: ["AKSHAV15", "HEALTHY50"] });
    expect(multiArrayRes.status).toBe(409);

    const multiCommaRes = await request(app)
      .post("/api/checkout/coupon/validate")
      .set("Cookie", cookieFor("cust_1", RoleCode.CUSTOMER))
      .send({ couponCode: "AKSHAV15, HEALTHY50" });
    expect(multiCommaRes.status).toBe(409);

    // 2) Block applying second coupon while another is already active
    const stackAttemptRes = await request(app)
      .post("/api/checkout/coupon/validate")
      .set("Cookie", cookieFor("cust_1", RoleCode.CUSTOMER))
      .send({ couponCode: "HEALTHY50", currentCouponCode: "AKSHAV15" });
    expect(stackAttemptRes.status).toBe(409);
    expect(stackAttemptRes.body.error).toContain("Remove it first");

    // 3) Valid 15% first-order coupon capped at maxDiscountAmount (15% of 1050 = 158 -> capped to 120)
    mockPrisma.coupon.findUnique.mockResolvedValueOnce(makeCouponRecord());
    mockPrisma.couponUsage.count.mockResolvedValueOnce(0);
    mockPrisma.order.count.mockResolvedValueOnce(0);

    const validRes = await request(app)
      .post("/api/checkout/coupon/validate")
      .set("Cookie", cookieFor("cust_1", RoleCode.CUSTOMER))
      .send({ couponCode: "akshav15", fulfillmentType: "DELIVERY" });

    expect(validRes.status).toBe(200);
    expect(validRes.body.couponDiscount).toBe(120);
    expect(validRes.body.pricing.subtotal).toBe(1050);
    expect(validRes.body.pricing.payableTotal).toBe(930);

    // 4) Reject first-order coupon for repeat customer
    mockPrisma.coupon.findUnique.mockResolvedValueOnce(makeCouponRecord());
    mockPrisma.couponUsage.count.mockResolvedValueOnce(0);
    mockPrisma.order.count.mockResolvedValueOnce(1);

    const repeatCustRes = await request(app)
      .post("/api/checkout/coupon/validate")
      .set("Cookie", cookieFor("cust_1", RoleCode.CUSTOMER))
      .send({ couponCode: "AKSHAV15" });
    expect(repeatCustRes.status).toBe(400);
    expect(repeatCustRes.body.error).toContain("first order");

    // 5) Reject expired coupon
    mockPrisma.coupon.findUnique.mockResolvedValueOnce(
      makeCouponRecord({ expiresAt: new Date(Date.now() - 3600000) })
    );
    const expiredRes = await request(app)
      .post("/api/checkout/coupon/validate")
      .set("Cookie", cookieFor("cust_1", RoleCode.CUSTOMER))
      .send({ couponCode: "AKSHAV15" });
    expect(expiredRes.status).toBe(400);
    expect(expiredRes.body.error).toContain("expired");
  });

  it("enforces product-specific eligibility & calculates discount only on qualifying dishes", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(makeAuthUser("cust_1", RoleCode.CUSTOMER));
    mockPrisma.deliveryConfig.findUnique.mockResolvedValue(makeDeliveryConfig());
    mockPrisma.checkoutSession.findUnique.mockResolvedValue(null);

    const snackCoupon = makeCouponRecord({
      id: "coup_snack",
      code: "SNACK20",
      discountType: CouponDiscountType.PERCENTAGE,
      discountValue: 20,
      maxDiscountAmount: 100,
      minOrderAmount: 200,
      isFirstOrderOnly: false,
      applicableProducts: [
        {
          productId: "prod_makhana",
          product: {
            id: "prod_makhana",
            name: "Ghee Roasted Makhana",
            slug: "ghee-roasted-makhana",
          },
        },
      ],
    });

    // Cart without eligible dish
    mockPrisma.cart.findUnique.mockResolvedValueOnce(
      makeCart([{ productId: "prod_pizza", name: "Farmhouse Pizza", price: 300 }])
    );
    mockPrisma.coupon.findUnique.mockResolvedValueOnce(snackCoupon);
    mockPrisma.couponUsage.count.mockResolvedValueOnce(0);

    const missingDishRes = await request(app)
      .post("/api/checkout/coupon/validate")
      .set("Cookie", cookieFor("cust_1", RoleCode.CUSTOMER))
      .send({ couponCode: "SNACK20" });
    expect(missingDishRes.status).toBe(400);
    expect(missingDishRes.body.error).toContain("selected dishes");

    // Mixed cart: Makhana ₹150 + Pizza ₹300 -> Subtotal ₹450 meets min ₹200, 20% off Makhana = ₹30 (NOT ₹90!)
    mockPrisma.cart.findUnique.mockResolvedValueOnce(
      makeCart([
        { productId: "prod_makhana", name: "Ghee Roasted Makhana", price: 150 },
        { productId: "prod_pizza", name: "Farmhouse Pizza", price: 300 },
      ])
    );
    mockPrisma.coupon.findUnique.mockResolvedValueOnce(snackCoupon);
    mockPrisma.couponUsage.count.mockResolvedValueOnce(0);

    const mixedCartRes = await request(app)
      .post("/api/checkout/coupon/validate")
      .set("Cookie", cookieFor("cust_1", RoleCode.CUSTOMER))
      .send({ couponCode: "SNACK20", fulfillmentType: "PICKUP" });

    expect(mixedCartRes.status).toBe(200);
    expect(mixedCartRes.body.couponDiscount).toBe(30);
    expect(mixedCartRes.body.pricing.payableTotal).toBe(420);
  });

  it("applies coupon atomically on POST /api/orders and records CouponUsage", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(makeAuthUser("cust_1", RoleCode.CUSTOMER));
    mockPrisma.deliveryConfig.findUnique.mockResolvedValue(makeDeliveryConfig());
    mockPrisma.checkoutSession.findUnique.mockResolvedValue(null);
    mockPrisma.order.findUnique.mockResolvedValue(null);

    const openDate = getAllowedDeliveryDates(new Date(), [
      "MON",
      "TUE",
      "WED",
      "THU",
      "FRI",
      "SAT",
      "SUN",
    ])[0]!;

    mockPrisma.cart.findUnique.mockResolvedValue(
      makeCart([{ productId: "prod_pizza", name: "Farmhouse Pizza", price: 300, qty: 1 }])
    );
    mockPrisma.address.findUnique.mockResolvedValue({
      id: "addr_1",
      userId: "cust_1",
      label: "Home",
      recipientName: "Priya Nair",
      contactPhone: "9876543210",
      addressLine1: "12 100ft Rd",
      addressLine2: null,
      landmark: null,
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "560038",
    });

    const flatCoupon = makeCouponRecord({
      id: "coup_flat",
      code: "SAVE50",
      discountType: CouponDiscountType.FLAT,
      discountValue: 50,
      maxDiscountAmount: 50,
      minOrderAmount: 250,
      isFirstOrderOnly: false,
      usageLimit: 20,
      usageCount: 2,
      perUserLimit: 1,
    });

    mockPrisma.coupon.findUnique.mockResolvedValue(flatCoupon);
    mockPrisma.couponUsage.count.mockResolvedValue(0);
    mockPrisma.coupon.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.couponUsage.create.mockResolvedValue({ id: "cu_1" });
    mockPrisma.cartItem.deleteMany.mockResolvedValue({ count: 1 });
    mockPrisma.checkoutSession.deleteMany.mockResolvedValue({ count: 0 });
    mockPrisma.orderStatusHistory.create.mockResolvedValue({ id: "hist_1" });
    mockPrisma.customerNotification.create.mockResolvedValue({ id: "notif_1" });

    mockPrisma.order.create.mockImplementation(async (args: { data: Record<string, unknown> }) => ({
      id: "ord_1",
      ...args.data,
      items: [],
      statusHistory: [],
      placedAt: new Date(),
      updatedAt: new Date(),
    }));
    mockPrisma.order.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({
      id: "ord_1",
      orderNumber: "AKV-20261207-123456",
      userId: "cust_1",
      status: OrderStatus.PLACED,
      fulfillmentType: "DELIVERY",
      subtotal: 300,
      couponCode: "SAVE50",
      couponDiscount: 50,
      deliveryFee: 35,
      totalAmount: 285,
      originalSubtotal: 300,
      discountSavings: 0,
      paymentMethod: PaymentMethod.CASH_ON_DELIVERY,
      paymentStatus: PaymentStatus.PENDING,
      items: [],
      statusHistory: [],
      placedAt: new Date(),
      updatedAt: new Date(),
    });

    const placeRes = await request(app)
      .post("/api/orders")
      .set("Cookie", cookieFor("cust_1", RoleCode.CUSTOMER))
      .send({
        fulfillmentType: "DELIVERY",
        addressId: "addr_1",
        deliveryDate: openDate.date,
        deliverySlot: "ASAP",
        couponCode: "SAVE50",
        paymentMethod: "CASH_ON_DELIVERY",
        idempotencyKey: "idem-coupon-order-001",
      });

    expect(placeRes.status).toBe(201);
    expect(placeRes.body.order.couponCode).toBe("SAVE50");
    expect(placeRes.body.order.couponDiscount).toBe(50);
    // Subtotal 300 - coupon 50 + deliveryFee 35 = 285
    expect(placeRes.body.order.totalAmount).toBe(285);
    expect(mockPrisma.coupon.updateMany).toHaveBeenCalledTimes(1);
    expect(mockPrisma.couponUsage.create).toHaveBeenCalledTimes(1);
  });
});
