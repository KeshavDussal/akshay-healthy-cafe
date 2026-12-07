import {
  DietType,
  OrderStatus,
  PartyOrderStatus,
  PaymentMethod,
  PaymentStatus,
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
  product: {
    findMany: vi.fn(),
  },
  address: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
  },
  deliveryConfig: {
    findUnique: vi.fn(),
  },
  partyOrderRequest: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  order: {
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
    ? [PERMISSIONS.ADMIN_ACCESS, PERMISSIONS.ORDERS_MANAGE]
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
    deliverySlots: [],
    estimatedDeliveryMins: "30–40 mins",
    whatsappNumber: "+917972413759",
    isAcceptingOrders: true,
    closureReason: null,
    allowOrderCancellation: true,
    cancellableStatuses: ["PLACED", "ACCEPTED"],
  };
}

function getFutureDateStr(daysAhead = 5): string {
  const d = new Date(Date.now() + daysAhead * 86400000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function getTodayDateStr(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function makePartyRequestRecord(overrides: Partial<Record<string, unknown>> = {}) {
  const futureDate = getFutureDateStr(5);
  return {
    id: "pty_1",
    requestNumber: "PTY-20261207-100001",
    userId: "cust_1",
    status: PartyOrderStatus.PENDING_REVIEW,
    customerName: "Priya Nair",
    customerEmail: "priya@example.com",
    customerPhone: "9876543210",
    eventType: "Office Team Lunch",
    guestCount: 25,
    eventDate: futureDate,
    eventTimeSlot: "12:30 PM – 01:30 PM",
    fulfillmentType: "DELIVERY",
    deliveryAddressJson: {
      label: "Office",
      recipientName: "Priya Nair",
      contactPhone: "9876543210",
      addressLine1: "42 Indiranagar 100ft Rd",
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "560038",
    },
    pickupAddressSnapshot: null,
    specialRequirements: "Individually packed boxes, mild spice",
    indicativeSubtotal: 7500,
    indicativeTotal: 7500,
    customQuotedAmount: null,
    customDeliveryFee: 0,
    finalQuotedTotal: null,
    pricingNotes: null,
    adminNotes: null,
    rejectionReason: null,
    autoAccepted: false,
    approvedAt: null,
    rejectedAt: null,
    convertedOrderId: null,
    convertedOrderNumber: null,
    convertedAt: null,
    items: [
      {
        id: "pi_1",
        partyOrderId: "pty_1",
        productId: "prod_pizza",
        productName: "Farmhouse Whole-Wheat Pizza",
        productSlug: "farmhouse-healthy-pizza",
        imageUrl: "/images/hero-cafe.jpg",
        dietType: DietType.VEG,
        variantId: "var_4pc",
        variantLabel: "4 pieces",
        quantity: 25,
        indicativeUnitPrice: 300,
        indicativeLineTotal: 7500,
      },
    ],
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe("Party & Bulk Orders (10–50 Guests, Owner Confirmation & Conversion)", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: typeof mockPrisma) => unknown) => callback(mockPrisma)
    );
  });

  it("exposes party catering catalog policy and enforces auth/RBAC on customer/admin endpoints", async () => {
    mockPrisma.product.findMany.mockResolvedValue([]);
    mockPrisma.deliveryConfig.findUnique.mockResolvedValue(makeDeliveryConfig());

    const catalogRes = await request(app).get("/api/party-orders/catalog");
    expect(catalogRes.status).toBe(200);
    expect(catalogRes.body.policy.minGuests).toBe(10);
    expect(catalogRes.body.policy.maxGuests).toBe(50);
    expect(catalogRes.body.policy.autoAcceptEnabled).toBe(false);
    expect(catalogRes.body.policy.requiresOwnerConfirmation).toBe(true);

    const unauthPost = await request(app).post("/api/party-orders").send({});
    expect(unauthPost.status).toBe(401);

    mockPrisma.user.findUnique.mockResolvedValue(makeAuthUser("cust_1", RoleCode.CUSTOMER));
    const custAdmin = await request(app)
      .get("/api/admin/party-orders")
      .set("Cookie", cookieFor("cust_1", RoleCode.CUSTOMER));
    expect(custAdmin.status).toBe(403);
  });

  it("validates 10–50 guest range, advance event date, calculates indicative pricing, and never auto-accepts", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(makeAuthUser("cust_1", RoleCode.CUSTOMER));

    // Reject < 10 guests
    const tooFewRes = await request(app)
      .post("/api/party-orders")
      .set("Cookie", cookieFor("cust_1", RoleCode.CUSTOMER))
      .send({
        guestCount: 6,
        eventDate: getFutureDateStr(4),
        fulfillmentType: "PICKUP",
        items: [{ productId: "prod_pizza", quantity: 6 }],
      });
    expect(tooFewRes.status).toBe(400);

    // Reject > 50 guests
    const tooManyRes = await request(app)
      .post("/api/party-orders")
      .set("Cookie", cookieFor("cust_1", RoleCode.CUSTOMER))
      .send({
        guestCount: 75,
        eventDate: getFutureDateStr(4),
        fulfillmentType: "PICKUP",
        items: [{ productId: "prod_pizza", quantity: 75 }],
      });
    expect(tooManyRes.status).toBe(400);

    // Reject same-day instant event date (advance booking required)
    const sameDayRes = await request(app)
      .post("/api/party-orders")
      .set("Cookie", cookieFor("cust_1", RoleCode.CUSTOMER))
      .send({
        guestCount: 20,
        eventDate: getTodayDateStr(),
        fulfillmentType: "PICKUP",
        items: [{ productId: "prod_pizza", quantity: 20 }],
      });
    expect(sameDayRes.status).toBe(400);
    expect(sameDayRes.body.error).toContain("advance booking");

    // Valid multi-product party order inquiry
    mockPrisma.deliveryConfig.findUnique.mockResolvedValue(makeDeliveryConfig());
    mockPrisma.product.findMany.mockResolvedValue([
      {
        id: "prod_pizza",
        name: "Farmhouse Whole-Wheat Pizza",
        slug: "farmhouse-healthy-pizza",
        imageUrl: "/images/hero-cafe.jpg",
        dietType: DietType.VEG,
        basePrice: 320,
        discountedPrice: 300,
        isActive: true,
        isAvailable: true,
        variants: [
          {
            id: "var_4pc",
            label: "4 pieces",
            price: 320,
            discountedPrice: 300,
            isAvailable: true,
          },
        ],
      },
      {
        id: "prod_makhana",
        name: "Ghee Roasted Makhana",
        slug: "ghee-roasted-makhana",
        imageUrl: "/images/cat-healthy-snacks.jpg",
        dietType: DietType.VEG,
        basePrice: 149,
        discountedPrice: 129,
        isActive: true,
        isAvailable: true,
        variants: [],
      },
    ]);

    mockPrisma.partyOrderRequest.create.mockImplementation(
      async (args: { data: Record<string, unknown> }) => ({
        id: "pty_new",
        ...args.data,
        items: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      })
    );

    const validRes = await request(app)
      .post("/api/party-orders")
      .set("Cookie", cookieFor("cust_1", RoleCode.CUSTOMER))
      .send({
        eventType: "Office Team Lunch",
        guestCount: 25,
        eventDate: getFutureDateStr(5),
        eventTimeSlot: "12:30 PM – 01:30 PM",
        fulfillmentType: "DELIVERY",
        customAddress: {
          recipientName: "Priya Nair",
          contactPhone: "9876543210",
          addressLine1: "42 Indiranagar 100ft Rd",
          city: "Bengaluru",
          state: "Karnataka",
          pincode: "560038",
        },
        specialRequirements: "Individual eco boxes",
        items: [
          { productId: "prod_pizza", variantId: "var_4pc", quantity: 15 }, // 15 * 300 = 4500
          { productId: "prod_makhana", quantity: 25 }, // 25 * 129 = 3225 -> Total 7725
        ],
      });

    expect(validRes.status).toBe(201);
    expect(validRes.body.request.status).toBe("PENDING_REVIEW");
    expect(validRes.body.request.autoAccepted).toBe(false);
    expect(validRes.body.request.indicativeTotal).toBe(7725);
    expect(validRes.body.perGuestEstimate).toBe(Math.round(7725 / 25));
  });

  it("requires owner approval before converting a party order into a regular order and supports custom pricing", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(makeAuthUser("admin_1", RoleCode.ADMIN));
    mockPrisma.deliveryConfig.findUnique.mockResolvedValue(makeDeliveryConfig());

    // 1) Block converting unapproved PENDING_REVIEW request
    mockPrisma.partyOrderRequest.findUnique.mockResolvedValueOnce(makePartyRequestRecord());
    const unapprovedConvert = await request(app)
      .post("/api/admin/party-orders/pty_1/convert-to-order")
      .set("Cookie", cookieFor("admin_1", RoleCode.ADMIN))
      .send({ paymentMethod: "UPI_ON_DELIVERY" });
    expect(unapprovedConvert.status).toBe(409);
    expect(unapprovedConvert.body.error).toContain("APPROVED");

    // 2) Owner provides custom quote (custom food ₹6800 + ₹200 bulk van fee = ₹7000)
    mockPrisma.partyOrderRequest.findUnique.mockResolvedValueOnce(makePartyRequestRecord());
    mockPrisma.partyOrderRequest.update.mockResolvedValueOnce(
      makePartyRequestRecord({
        status: PartyOrderStatus.QUOTED,
        customQuotedAmount: 6800,
        customDeliveryFee: 200,
        finalQuotedTotal: 7000,
        pricingNotes: "Includes ~9% bulk discount",
      })
    );
    mockPrisma.customerNotification.create.mockResolvedValueOnce({ id: "notif_quote" });

    const quoteRes = await request(app)
      .patch("/api/admin/party-orders/pty_1/quote")
      .set("Cookie", cookieFor("admin_1", RoleCode.ADMIN))
      .send({
        customQuotedAmount: 6800,
        customDeliveryFee: 200,
        pricingNotes: "Includes ~9% bulk discount",
      });
    expect(quoteRes.status).toBe(200);
    expect(quoteRes.body.request.status).toBe("QUOTED");
    expect(quoteRes.body.request.finalQuotedTotal).toBe(7000);

    // 3) Owner explicitly approves request
    mockPrisma.partyOrderRequest.findUnique.mockResolvedValueOnce(
      makePartyRequestRecord({
        status: PartyOrderStatus.QUOTED,
        customQuotedAmount: 6800,
        customDeliveryFee: 200,
        finalQuotedTotal: 7000,
      })
    );
    mockPrisma.partyOrderRequest.update.mockResolvedValueOnce(
      makePartyRequestRecord({
        status: PartyOrderStatus.APPROVED,
        customQuotedAmount: 6800,
        customDeliveryFee: 200,
        finalQuotedTotal: 7000,
        approvedAt: new Date(),
      })
    );
    mockPrisma.customerNotification.create.mockResolvedValueOnce({ id: "notif_approve" });

    const approveRes = await request(app)
      .post("/api/admin/party-orders/pty_1/approve")
      .set("Cookie", cookieFor("admin_1", RoleCode.ADMIN))
      .send({});
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.request.status).toBe("APPROVED");

    // 4) Convert approved party order to regular Order
    mockPrisma.partyOrderRequest.findUnique.mockResolvedValueOnce(
      makePartyRequestRecord({
        status: PartyOrderStatus.APPROVED,
        customQuotedAmount: 6800,
        customDeliveryFee: 200,
        finalQuotedTotal: 7000,
      })
    );
    mockPrisma.order.create.mockResolvedValueOnce({
      id: "ord_pty_1",
      orderNumber: "AKV-20261207-777888",
      status: OrderStatus.ACCEPTED,
      subtotal: 6800,
      discountSavings: 700,
      deliveryFee: 200,
      totalAmount: 7000,
      paymentMethod: PaymentMethod.UPI_ON_DELIVERY,
      paymentStatus: PaymentStatus.PENDING,
      items: [],
    });
    mockPrisma.orderStatusHistory.create.mockResolvedValueOnce({ id: "hist_1" });
    mockPrisma.customerNotification.create.mockResolvedValueOnce({ id: "notif_conv" });
    mockPrisma.partyOrderRequest.update.mockResolvedValueOnce(
      makePartyRequestRecord({
        status: PartyOrderStatus.CONVERTED,
        customQuotedAmount: 6800,
        customDeliveryFee: 200,
        finalQuotedTotal: 7000,
        convertedOrderId: "ord_pty_1",
        convertedOrderNumber: "AKV-20261207-777888",
      })
    );

    const convertRes = await request(app)
      .post("/api/admin/party-orders/pty_1/convert-to-order")
      .set("Cookie", cookieFor("admin_1", RoleCode.ADMIN))
      .send({ paymentMethod: "UPI_ON_DELIVERY" });

    expect(convertRes.status).toBe(201);
    expect(convertRes.body.order.totalAmount).toBe(7000);
    expect(convertRes.body.order.discountSavings).toBe(700);
    expect(convertRes.body.request.status).toBe("CONVERTED");
    expect(convertRes.body.request.convertedOrderId).toBe("ord_pty_1");
  });
});
