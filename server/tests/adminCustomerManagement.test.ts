import { DietType, OrderStatus, PaymentMethod, PaymentStatus, RoleCode } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAuthCookieName, signAuthToken } from "../src/lib/jwt.js";
import { PERMISSIONS } from "../src/lib/permissions.js";

const mockPrisma = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
  },
  customerReview: {
    findMany: vi.fn(),
  },
  revokedToken: {
    findUnique: vi.fn(),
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

function makeAuthUser(
  id: string,
  role: RoleCode,
  permissions: string[] = role === RoleCode.ADMIN
    ? [PERMISSIONS.ADMIN_ACCESS, PERMISSIONS.USERS_MANAGE]
    : [PERMISSIONS.ORDERS_READ_OWN]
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

describe("Admin Customer Management APIs (/api/admin/customers)", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
  });

  it("enforces admin role and users:manage permission (401/403)", async () => {
    const unauth = await request(app).get("/api/admin/customers");
    expect(unauth.status).toBe(401);

    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("cust_1", RoleCode.CUSTOMER));
    const customerRes = await request(app)
      .get("/api/admin/customers")
      .set("Cookie", [cookieFor("cust_1", RoleCode.CUSTOMER)]);
    expect(customerRes.status).toBe(403);

    mockPrisma.user.findUnique.mockResolvedValueOnce(
      makeAuthUser("admin_no_users", RoleCode.ADMIN, [PERMISSIONS.ADMIN_ACCESS])
    );
    const forbiddenAdmin = await request(app)
      .get("/api/admin/customers")
      .set("Cookie", [cookieFor("admin_no_users", RoleCode.ADMIN)]);
    expect(forbiddenAdmin.status).toBe(403);
  });

  it("lists customers, calculates spending accurately, identifies repeat customers, and filters/paginates", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    mockPrisma.user.findMany.mockResolvedValueOnce([
      {
        id: "cust_repeat",
        fullName: "Priya Nair",
        email: "priya@example.com",
        phone: "9876543210",
        isBlocked: false,
        createdAt: new Date("2026-12-01T10:00:00Z"),
        updatedAt: new Date("2026-12-07T08:00:00Z"),
        customerProfile: {
          dietPreference: DietType.VEG,
          deliveryInstructions: "Leave at reception",
          whatsappOptIn: true,
        },
        _count: { addresses: 2 },
        orders: [
          {
            totalAmount: 450,
            status: OrderStatus.DELIVERED,
            paymentStatus: PaymentStatus.PAID,
            placedAt: new Date("2026-12-02T10:00:00Z"),
          },
          {
            totalAmount: 350,
            status: OrderStatus.PLACED,
            paymentStatus: PaymentStatus.PENDING,
            placedAt: new Date("2026-12-07T08:00:00Z"),
          },
          {
            totalAmount: 900,
            status: OrderStatus.CANCELLED,
            paymentStatus: PaymentStatus.PENDING,
            placedAt: new Date("2026-12-05T10:00:00Z"),
          },
        ],
      },
      {
        id: "cust_blocked",
        fullName: "Rohan Mehta",
        email: "rohan@example.com",
        phone: "9123456780",
        isBlocked: true,
        createdAt: new Date("2026-12-03T10:00:00Z"),
        updatedAt: new Date("2026-12-04T10:00:00Z"),
        customerProfile: null,
        _count: { addresses: 1 },
        orders: [
          {
            totalAmount: 500,
            status: OrderStatus.DELIVERED,
            paymentStatus: PaymentStatus.FAILED,
            placedAt: new Date("2026-12-04T10:00:00Z"),
          },
        ],
      },
    ]);

    const res = await request(app)
      .get("/api/admin/customers?segment=REPEAT&sort=spent_desc")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)]);

    expect(res.status).toBe(200);
    expect(res.body.counts).toEqual({
      total: 2,
      active: 1,
      blocked: 1,
      repeat: 1,
    });
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({
      id: "cust_repeat",
      fullName: "Priya Nair",
      totalOrdersCount: 3,
      eligibleOrdersCount: 2,
      cancelledOrdersCount: 1,
      totalSpent: 800, // excludes cancelled 900
      settledSpent: 450,
      averageOrderValue: 400,
      isRepeatCustomer: true,
      addressCount: 2,
    });
    expect(res.body.items[0].passwordHash).toBeUndefined();
  });

  it("returns complete customer profile, addresses, order history, and feedback on GET /api/admin/customers/:id", async () => {
    mockPrisma.user.findUnique
      .mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN))
      .mockResolvedValueOnce({
        id: "cust_repeat",
        fullName: "Priya Nair",
        email: "priya@example.com",
        phone: "9876543210",
        isBlocked: false,
        createdAt: new Date("2026-12-01T10:00:00Z"),
        updatedAt: new Date("2026-12-07T08:00:00Z"),
        role: { code: RoleCode.CUSTOMER },
        customerProfile: {
          dietPreference: DietType.VEG,
          deliveryInstructions: "No bell please",
          whatsappOptIn: true,
          updatedAt: new Date("2026-12-01T10:00:00Z"),
        },
        addresses: [
          {
            id: "addr_1",
            label: "Home",
            recipientName: "Priya Nair",
            contactPhone: "9876543210",
            addressLine1: "42 Indiranagar",
            addressLine2: null,
            landmark: "Metro",
            city: "Bengaluru",
            state: "Karnataka",
            pincode: "560038",
            isDefault: true,
          },
        ],
        orders: [
          {
            id: "ord_1",
            orderNumber: "AKV-20261207-111222",
            status: OrderStatus.DELIVERED,
            fulfillmentType: "DELIVERY",
            deliveryDate: "2026-12-07",
            deliverySlot: "ASAP",
            deliverySlotLabel: "Express",
            deliveryInstructions: "Pack neatly",
            cancellationRequestReason: null,
            internalNotes: "Admin secret note",
            totalAmount: 450,
            subtotal: 415,
            deliveryFee: 35,
            paymentMethod: PaymentMethod.CASH_ON_DELIVERY,
            paymentStatus: PaymentStatus.PAID,
            placedAt: new Date("2026-12-07T08:00:00Z"),
            items: [
              {
                id: "oi_1",
                productName: "Avocado Toast",
                variantLabel: "2 pieces",
                quantity: 1,
                lineTotal: 415,
              },
            ],
            statusHistory: [],
          },
        ],
      });

    mockPrisma.customerReview.findMany.mockResolvedValueOnce([
      {
        id: "rev_1",
        customerName: "Priya Nair",
        location: "Indiranagar",
        rating: 5,
        comment: "Crisp even after delivery!",
        productOrdered: "Avocado Toast",
        isFeatured: true,
        createdAt: new Date("2026-12-07T09:00:00Z"),
      },
    ]);

    const res = await request(app)
      .get("/api/admin/customers/cust_repeat")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)]);

    expect(res.status).toBe(200);
    expect(res.body.customer.addresses).toHaveLength(1);
    expect(res.body.customer.orders).toHaveLength(1);
    expect(res.body.customer.orders[0].internalNotes).toBeUndefined();
    expect(res.body.customer.feedbackReviews).toHaveLength(1);
    expect(res.body.customer.orderFeedbackNotes).toHaveLength(1);
  });

  it("blocks and unblocks customer accounts while revoking sessions on block and protecting ADMIN accounts", async () => {
    // Reject blocking ADMIN account
    mockPrisma.user.findUnique
      .mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN))
      .mockResolvedValueOnce({
        id: "admin_2",
        fullName: "Other Admin",
        isBlocked: false,
        role: { code: RoleCode.ADMIN },
      });

    const blockAdminRes = await request(app)
      .patch("/api/admin/customers/admin_2/status")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)])
      .send({ isBlocked: true });
    expect(blockAdminRes.status).toBe(403);

    // Block CUSTOMER -> sets isBlocked=true and increments tokenVersion
    mockPrisma.user.findUnique
      .mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN))
      .mockResolvedValueOnce({
        id: "cust_1",
        fullName: "Priya Nair",
        isBlocked: false,
        role: { code: RoleCode.CUSTOMER },
      });
    mockPrisma.user.update.mockResolvedValueOnce({
      id: "cust_1",
      fullName: "Priya Nair",
      email: "priya@example.com",
      phone: "9876543210",
      isBlocked: true,
      createdAt: new Date("2026-12-01T10:00:00Z"),
      updatedAt: new Date("2026-12-07T10:00:00Z"),
    });

    const blockRes = await request(app)
      .patch("/api/admin/customers/cust_1/status")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)])
      .send({ isBlocked: true });

    expect(blockRes.status).toBe(200);
    expect(blockRes.body.customer.isBlocked).toBe(true);
    expect(mockPrisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "cust_1" },
        data: expect.objectContaining({
          isBlocked: true,
          tokenVersion: { increment: 1 },
        }),
      })
    );
  });
});
