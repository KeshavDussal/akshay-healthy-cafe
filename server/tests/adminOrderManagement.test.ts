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
    create: vi.fn(),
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

function cookieFor(userId: string, role: RoleCode) {
  const { token } = signAuthToken({ userId, role, tokenVersion: 0 });
  return `${COOKIE_NAME}=${token}`;
}

function makeAuthUser(
  id: string,
  role: RoleCode,
  permissions: string[] = role === RoleCode.ADMIN
    ? [PERMISSIONS.ADMIN_ACCESS, PERMISSIONS.ORDERS_MANAGE]
    : [PERMISSIONS.ORDERS_READ_OWN, PERMISSIONS.ORDERS_CREATE]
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

function makeOrder(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "ord_admin_1",
    orderNumber: "AKV-20261207-777888",
    userId: "cust_1",
    status: OrderStatus.PLACED,
    fulfillmentType: "DELIVERY",
    deliveryDate: "2026-12-07",
    deliverySlot: "ASAP",
    deliverySlotLabel: "Express / ASAP Delivery",
    deliveryInstructions: "No onion/garlic",
    estimatedDeliveryText: "30-45 mins",
    internalNotes: "Pack dressing separately",
    rejectionReason: null,
    cancellationReason: null,
    cancelledAt: null,
    cancellationRequestStatus: null,
    cancellationRequestReason: null,
    cancellationRequestedAt: null,
    cancellationResolvedNote: null,
    customerName: "Priya Nair",
    customerEmail: "priya@example.com",
    customerPhone: "9876543210",
    deliveryAddressSnapshot: {
      id: "addr_1",
      label: "Home",
      recipientName: "Priya Nair",
      contactPhone: "9876543210",
      addressLine1: "42 Indiranagar",
      addressLine2: null,
      landmark: null,
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "560038",
    },
    pickupAddressSnapshot: null,
    originalSubtotal: 420,
    discountSavings: 20,
    subtotal: 400,
    deliveryFee: 35,
    totalAmount: 435,
    paymentMethod: PaymentMethod.CASH_ON_DELIVERY,
    paymentStatus: PaymentStatus.PENDING,
    paymentProvider: "PAY_ON_DELIVERY_CASH",
    gatewayOrderId: null,
    placedAt: new Date("2026-12-07T08:30:00Z"),
    updatedAt: new Date("2026-12-07T08:30:00Z"),
    items: [
      {
        id: "oi_1",
        orderId: "ord_admin_1",
        productId: "prod_bowl",
        productName: "Quinoa Power Bowl",
        productSlug: "quinoa-power-bowl",
        imageUrl: "/images/bowl-fresh.jpg",
        dietType: DietType.VEG,
        variantId: "var_reg",
        variantLabel: "Regular",
        addonsSnapshot: [],
        quantity: 2,
        unitOriginalPrice: 210,
        unitPrice: 200,
        lineTotal: 400,
      },
    ],
    statusHistory: [
      {
        id: "hist_1",
        orderId: "ord_admin_1",
        status: OrderStatus.PLACED,
        note: "Order placed",
        createdAt: new Date("2026-12-07T08:30:00Z"),
      },
    ],
    user: {
      id: "cust_1",
      fullName: "Priya Nair",
      email: "priya@example.com",
      phone: "9876543210",
      isBlocked: false,
      createdAt: new Date("2026-12-01T10:00:00Z"),
      _count: { orders: 4 },
    },
    ...overrides,
  };
}

describe("Admin Order Management APIs (/api/admin/orders)", () => {
  const app = createApp();
  const baseConfig = normalizeDeliveryConfig(null);

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
    mockPrisma.deliveryConfig.findUnique.mockResolvedValue(baseConfig);
    mockPrisma.$transaction.mockImplementation(async (callback: unknown) => {
      if (typeof callback === "function") {
        return (callback as (tx: typeof mockPrisma) => Promise<unknown>)(mockPrisma);
      }
      return callback;
    });
  });

  it("enforces admin role and orders:manage permission (401/403)", async () => {
    const unauth = await request(app).get("/api/admin/orders");
    expect(unauth.status).toBe(401);

    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("cust_1", RoleCode.CUSTOMER));
    const customerRes = await request(app)
      .get("/api/admin/orders")
      .set("Cookie", [cookieFor("cust_1", RoleCode.CUSTOMER)]);
    expect(customerRes.status).toBe(403);

    // Admin missing orders:manage permission
    mockPrisma.user.findUnique.mockResolvedValueOnce(
      makeAuthUser("admin_limited", RoleCode.ADMIN, [PERMISSIONS.ADMIN_ACCESS])
    );
    const missingPermRes = await request(app)
      .get("/api/admin/orders")
      .set("Cookie", [cookieFor("admin_limited", RoleCode.ADMIN)]);
    expect(missingPermRes.status).toBe(403);
  });

  it("lists, filters by status, searches orders, and returns counts & customer summaries", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    mockPrisma.order.count
      .mockResolvedValueOnce(1) // filtered total
      .mockResolvedValueOnce(10) // all
      .mockResolvedValueOnce(4) // active
      .mockResolvedValueOnce(1) // placed
      .mockResolvedValueOnce(1) // accepted
      .mockResolvedValueOnce(1) // preparing
      .mockResolvedValueOnce(1) // ready
      .mockResolvedValueOnce(0) // out
      .mockResolvedValueOnce(5) // delivered
      .mockResolvedValueOnce(1) // cancelled
      .mockResolvedValueOnce(0) // rejected
      .mockResolvedValueOnce(1); // cancellationRequests
    mockPrisma.order.findMany.mockResolvedValueOnce([makeOrder()]);

    const res = await request(app)
      .get("/api/admin/orders?status=PLACED&search=Priya")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)]);

    expect(res.status).toBe(200);
    expect(mockPrisma.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: OrderStatus.PLACED,
          OR: expect.arrayContaining([
            { orderNumber: { contains: "Priya", mode: "insensitive" } },
            { customerName: { contains: "Priya", mode: "insensitive" } },
          ]),
        }),
      })
    );
    expect(res.body.items[0].customerAccount).toMatchObject({
      fullName: "Priya Nair",
      totalOrdersCount: 4,
    });
    expect(res.body.items[0].allowedNextStatuses).toEqual([
      OrderStatus.ACCEPTED,
      OrderStatus.REJECTED,
      OrderStatus.CANCELLED,
    ]);
    expect(res.body.counts.cancellationRequests).toBe(1);
  });

  it("validates allowed status transitions for delivery vs pickup orders", async () => {
    // Reject skipping from PLACED directly to DELIVERED
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    mockPrisma.order.findUnique.mockResolvedValueOnce(makeOrder({ status: OrderStatus.PLACED }));
    const badSkip = await request(app)
      .patch("/api/admin/orders/AKV-20261207-777888/status")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)])
      .send({ status: OrderStatus.DELIVERED });
    expect(badSkip.status).toBe(409);

    // Reject OUT_FOR_DELIVERY on PICKUP orders
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    mockPrisma.order.findUnique.mockResolvedValueOnce(
      makeOrder({ status: OrderStatus.READY_FOR_DELIVERY, fulfillmentType: "PICKUP" })
    );
    const badPickup = await request(app)
      .patch("/api/admin/orders/AKV-20261207-777888/status")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)])
      .send({ status: OrderStatus.OUT_FOR_DELIVERY });
    expect(badPickup.status).toBe(409);

    // Valid transition ACCEPTED -> PREPARING + ETA update
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    mockPrisma.order.findUnique
      .mockResolvedValueOnce(makeOrder({ status: OrderStatus.ACCEPTED }))
      .mockResolvedValueOnce(
        makeOrder({ status: OrderStatus.PREPARING, estimatedDeliveryText: "20 mins" })
      );
    mockPrisma.order.update.mockResolvedValueOnce({ id: "ord_admin_1" });

    const okRes = await request(app)
      .patch("/api/admin/orders/AKV-20261207-777888/status")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)])
      .send({ status: OrderStatus.PREPARING, estimatedDeliveryText: "20 mins" });

    expect(okRes.status).toBe(200);
    expect(okRes.body.order.status).toBe(OrderStatus.PREPARING);
    expect(mockPrisma.orderStatusHistory.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.customerNotification.create).toHaveBeenCalledTimes(1);
  });

  it("requires non-empty reason to REJECT an order and saves rejection reason", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    mockPrisma.order.findUnique.mockResolvedValueOnce(makeOrder({ status: OrderStatus.PLACED }));

    const noReason = await request(app)
      .patch("/api/admin/orders/AKV-20261207-777888/status")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)])
      .send({ status: OrderStatus.REJECTED, rejectionReason: "" });
    expect(noReason.status).toBe(400);

    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    mockPrisma.order.findUnique
      .mockResolvedValueOnce(makeOrder({ status: OrderStatus.PLACED }))
      .mockResolvedValueOnce(
        makeOrder({
          status: OrderStatus.REJECTED,
          rejectionReason: "Out of fresh avocados",
          cancellationReason: "Out of fresh avocados",
        })
      );
    mockPrisma.order.update.mockResolvedValueOnce({ id: "ord_admin_1" });

    const validReject = await request(app)
      .patch("/api/admin/orders/AKV-20261207-777888/status")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)])
      .send({ status: OrderStatus.REJECTED, rejectionReason: "Out of fresh avocados" });

    expect(validReject.status).toBe(200);
    expect(validReject.body.order.status).toBe(OrderStatus.REJECTED);
    expect(validReject.body.order.rejectionReason).toBe("Out of fresh avocados");
  });

  it("saves internal preparation notes without exposing them to customer tracking API", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    mockPrisma.order.findUnique.mockResolvedValueOnce({
      id: "ord_admin_1",
      orderNumber: "AKV-20261207-777888",
    });
    mockPrisma.order.update.mockResolvedValueOnce(
      makeOrder({ internalNotes: "Double wrap tahini tub" })
    );

    const adminSave = await request(app)
      .patch("/api/admin/orders/AKV-20261207-777888/notes")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)])
      .send({ internalNotes: "Double wrap tahini tub" });

    expect(adminSave.status).toBe(200);
    expect(adminSave.body.order.internalNotes).toBe("Double wrap tahini tub");
    expect(mockPrisma.customerNotification.create).not.toHaveBeenCalled();

    // Customer GET /api/orders/:orderNumber must strip internalNotes
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("cust_1", RoleCode.CUSTOMER));
    mockPrisma.order.findUnique.mockResolvedValueOnce(
      makeOrder({ internalNotes: "Double wrap tahini tub" })
    );
    const customerGet = await request(app)
      .get("/api/orders/AKV-20261207-777888")
      .set("Cookie", [cookieFor("cust_1", RoleCode.CUSTOMER)]);
    expect(customerGet.status).toBe(200);
    expect(customerGet.body.order.internalNotes).toBeUndefined();
  });

  it("supports customer cancellation requests and admin APPROVE / DECLINE resolution", async () => {
    // Customer submits request when in PREPARING
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("cust_1", RoleCode.CUSTOMER));
    mockPrisma.order.findUnique
      .mockResolvedValueOnce(makeOrder({ status: OrderStatus.PREPARING }))
      .mockResolvedValueOnce(
        makeOrder({
          status: OrderStatus.PREPARING,
          cancellationRequestStatus: "PENDING",
          cancellationRequestReason: "Need to reschedule to tomorrow",
        })
      );
    mockPrisma.order.update.mockResolvedValueOnce({ id: "ord_admin_1" });

    const reqCancel = await request(app)
      .post("/api/orders/AKV-20261207-777888/request-cancellation")
      .set("Cookie", [cookieFor("cust_1", RoleCode.CUSTOMER)])
      .send({ reason: "Need to reschedule to tomorrow" });
    expect(reqCancel.status).toBe(200);
    expect(reqCancel.body.order.cancellationRequestStatus).toBe("PENDING");

    // Admin approves & marks PAID order as REFUNDED
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    mockPrisma.order.findUnique
      .mockResolvedValueOnce(
        makeOrder({
          status: OrderStatus.PREPARING,
          paymentStatus: PaymentStatus.PAID,
          cancellationRequestStatus: "PENDING",
          cancellationRequestReason: "Need to reschedule to tomorrow",
        })
      )
      .mockResolvedValueOnce(
        makeOrder({
          status: OrderStatus.CANCELLED,
          paymentStatus: PaymentStatus.REFUNDED,
          cancellationRequestStatus: "APPROVED",
          cancellationReason: "Approved before final plating",
        })
      );
    mockPrisma.order.update.mockResolvedValueOnce({ id: "ord_admin_1" });

    const approveRes = await request(app)
      .post("/api/admin/orders/AKV-20261207-777888/cancellation-request")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)])
      .send({
        action: "APPROVE",
        resolutionNote: "Approved before final plating",
        markRefunded: true,
      });

    expect(approveRes.status).toBe(200);
    expect(approveRes.body.order.status).toBe(OrderStatus.CANCELLED);
    expect(approveRes.body.order.paymentStatus).toBe(PaymentStatus.REFUNDED);
    expect(approveRes.body.order.cancellationRequestStatus).toBe("APPROVED");
  });
});
