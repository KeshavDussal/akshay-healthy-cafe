import { DietType, OrderStatus, PaymentMethod, PaymentStatus, RoleCode } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAuthCookieName, signAuthToken } from "../src/lib/jwt.js";
import { PERMISSIONS } from "../src/lib/permissions.js";

const mockPrisma = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
    count: vi.fn(),
    findMany: vi.fn(),
  },
  order: {
    count: vi.fn(),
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
import {
  aggregateRangeAnalytics,
  getIstDateKey,
  isRevenueEligibleOrder,
  resolveDashboardDateWindow,
} from "../src/lib/adminDashboard.js";

const COOKIE_NAME = getAuthCookieName();

function cookieFor(userId: string, role: RoleCode) {
  const { token } = signAuthToken({ userId, role, tokenVersion: 0 });
  return `${COOKIE_NAME}=${token}`;
}

function makeAuthUser(id: string, role: RoleCode) {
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
      permissions:
        role === RoleCode.ADMIN
          ? [
              { permission: { id: "perm_admin", key: PERMISSIONS.ADMIN_ACCESS } },
              { permission: { id: "perm_reports", key: PERMISSIONS.REPORTS_VIEW } },
            ]
          : [{ permission: { id: "perm_read", key: PERMISSIONS.ORDERS_READ_OWN } }],
    },
  };
}

describe("Admin Dashboard Analytics & Revenue Rules", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
  });

  it("blocks unauthenticated (401) and non-admin customer access (403) to /api/admin/dashboard", async () => {
    const unauth = await request(app).get("/api/admin/dashboard");
    expect(unauth.status).toBe(401);

    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("cust_1", RoleCode.CUSTOMER));
    const customerRes = await request(app)
      .get("/api/admin/dashboard")
      .set("Cookie", [cookieFor("cust_1", RoleCode.CUSTOMER)]);
    expect(customerRes.status).toBe(403);
  });

  it("excludes FAILED, REFUNDED, CANCELLED, and REJECTED orders from revenue and bestsellers", () => {
    expect(isRevenueEligibleOrder(OrderStatus.DELIVERED, PaymentStatus.PAID)).toBe(true);
    expect(isRevenueEligibleOrder(OrderStatus.PLACED, PaymentStatus.PENDING)).toBe(true);
    expect(isRevenueEligibleOrder(OrderStatus.DELIVERED, PaymentStatus.FAILED)).toBe(false);
    expect(isRevenueEligibleOrder(OrderStatus.DELIVERED, PaymentStatus.REFUNDED)).toBe(false);
    expect(isRevenueEligibleOrder(OrderStatus.CANCELLED, PaymentStatus.PENDING)).toBe(false);
    expect(isRevenueEligibleOrder(OrderStatus.REJECTED, PaymentStatus.PAID)).toBe(false);

    const window = resolveDashboardDateWindow({ preset: "7d" }, new Date("2026-12-04T12:00:00Z"));
    expect(window.dayKeys).toHaveLength(7);

    const analytics = aggregateRangeAnalytics(
      [
        {
          id: "ord_paid",
          orderNumber: "AKV-1",
          status: OrderStatus.DELIVERED,
          paymentMethod: PaymentMethod.CASH_ON_DELIVERY,
          paymentStatus: PaymentStatus.PAID,
          totalAmount: 500,
          customerName: "Priya",
          customerEmail: "priya@example.com",
          placedAt: new Date("2026-12-04T09:00:00Z"),
          items: [
            {
              productId: "p_bowl",
              productName: "Quinoa Power Bowl",
              productSlug: "quinoa-power-bowl",
              imageUrl: "/images/bowl-fresh.jpg",
              dietType: DietType.VEG,
              quantity: 2,
              lineTotal: 500,
            },
          ],
        },
        {
          id: "ord_cod_pending",
          orderNumber: "AKV-2",
          status: OrderStatus.PLACED,
          paymentMethod: PaymentMethod.CASH_ON_DELIVERY,
          paymentStatus: PaymentStatus.PENDING,
          totalAmount: 300,
          customerName: "Rohan",
          customerEmail: "rohan@example.com",
          placedAt: new Date("2026-12-04T10:00:00Z"),
          items: [
            {
              productId: "p_shake",
              productName: "Banana Peanut Shake",
              productSlug: "banana-shake",
              imageUrl: "/images/shake-berry.jpg",
              dietType: DietType.VEG,
              quantity: 1,
              lineTotal: 300,
            },
          ],
        },
        {
          id: "ord_failed",
          orderNumber: "AKV-3",
          status: OrderStatus.PLACED,
          paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
          paymentStatus: PaymentStatus.FAILED,
          totalAmount: 900,
          customerName: "FailedUser",
          customerEmail: "fail@example.com",
          placedAt: new Date("2026-12-04T10:30:00Z"),
          items: [
            {
              productId: "p_shake",
              productName: "Banana Peanut Shake",
              productSlug: "banana-shake",
              imageUrl: "/images/shake-berry.jpg",
              dietType: DietType.VEG,
              quantity: 5,
              lineTotal: 900,
            },
          ],
        },
        {
          id: "ord_refunded",
          orderNumber: "AKV-4",
          status: OrderStatus.DELIVERED,
          paymentMethod: PaymentMethod.UPI_ON_DELIVERY,
          paymentStatus: PaymentStatus.REFUNDED,
          totalAmount: 450,
          customerName: "RefundUser",
          customerEmail: "refund@example.com",
          placedAt: new Date("2026-12-03T10:30:00Z"),
          items: [],
        },
        {
          id: "ord_cancelled",
          orderNumber: "AKV-5",
          status: OrderStatus.CANCELLED,
          paymentMethod: PaymentMethod.CASH_ON_DELIVERY,
          paymentStatus: PaymentStatus.PENDING,
          totalAmount: 250,
          customerName: "CancelUser",
          customerEmail: "cancel@example.com",
          placedAt: new Date("2026-12-04T11:00:00Z"),
          items: [],
        },
      ],
      window.dayKeys
    );

    expect(analytics.rangeSummary).toMatchObject({
      ordersCount: 2,
      completedCount: 1,
      pendingCount: 1,
      cancelledOrRejectedCount: 1,
      revenue: 800, // 500 + 300 (excludes 900 failed, 450 refunded, 250 cancelled)
      collectedRevenue: 500, // strictly PAID
      excludedAmount: 1600, // 900 + 450 + 250
      failedOrRefundedOrdersCount: 2,
    });

    // Failed order's 5 Banana Shakes must NOT inflate bestseller ranking
    expect(analytics.bestsellers[0]).toMatchObject({
      productId: "p_bowl",
      quantitySold: 2,
      revenue: 500,
    });
    expect(analytics.bestsellers[1]).toMatchObject({
      productId: "p_shake",
      quantitySold: 1,
      revenue: 300,
    });
  });

  it("validates custom date filter boundaries and month formatting (400)", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    const missingDates = await request(app)
      .get("/api/admin/dashboard?preset=custom")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)]);
    expect(missingDates.status).toBe(400);

    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    const inverted = await request(app)
      .get("/api/admin/dashboard?preset=custom&startDate=2026-12-10&endDate=2026-12-01")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)]);
    expect(inverted.status).toBe(400);

    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    const badMonth = await request(app)
      .get("/api/admin/dashboard?month=invalid")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)]);
    expect(badMonth.status).toBe(400);
  });

  it("returns full real-data dashboard metrics, daily chart, bestsellers, and activity for ADMIN", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));

    const now = new Date();
    const todayKey = getIstDateKey(now);

    // 1. todaysOrderRows, 2. monthOrderRows, 3. rangeOrderRows
    mockPrisma.order.findMany
      .mockResolvedValueOnce([
        { status: OrderStatus.DELIVERED, paymentStatus: PaymentStatus.PAID, totalAmount: 480 },
        { status: OrderStatus.PLACED, paymentStatus: PaymentStatus.FAILED, totalAmount: 999 },
      ])
      .mockResolvedValueOnce([
        { status: OrderStatus.DELIVERED, paymentStatus: PaymentStatus.PAID, totalAmount: 480 },
        { status: OrderStatus.DELIVERED, paymentStatus: PaymentStatus.PAID, totalAmount: 720 },
        { status: OrderStatus.DELIVERED, paymentStatus: PaymentStatus.REFUNDED, totalAmount: 300 },
      ])
      .mockResolvedValueOnce([
        {
          id: "ord_1",
          orderNumber: "AKV-20261204-100001",
          status: OrderStatus.DELIVERED,
          paymentMethod: PaymentMethod.CASH_ON_DELIVERY,
          paymentStatus: PaymentStatus.PAID,
          totalAmount: 480,
          customerName: "Priya Nair",
          customerEmail: "priya@example.com",
          placedAt: now,
          items: [
            {
              productId: "p_avocado",
              productName: "Smashed Avocado Toast",
              productSlug: "avocado-toast",
              imageUrl: "/images/hero-cafe.jpg",
              dietType: DietType.VEG,
              quantity: 2,
              lineTotal: 480,
            },
          ],
        },
      ]);

    // 1. pendingOrders, 2. completedOrders
    mockPrisma.order.count.mockResolvedValueOnce(3).mockResolvedValueOnce(28);
    // 1. totalCustomers, 2. activeCustomers, 3. newCustomersInRange
    mockPrisma.user.count
      .mockResolvedValueOnce(42)
      .mockResolvedValueOnce(41)
      .mockResolvedValueOnce(5);

    // recentCustomerRows
    mockPrisma.user.findMany.mockResolvedValueOnce([
      {
        id: "cust_new",
        fullName: "Neha Kulkarni",
        email: "neha@example.com",
        createdAt: new Date(now.getTime() - 1000 * 60),
      },
    ]);

    const res = await request(app)
      .get("/api/admin/dashboard?preset=7d")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)]);

    expect(res.status).toBe(200);
    expect(res.body.filters).toMatchObject({
      preset: "7d",
      todayDate: todayKey,
      timezone: "Asia/Kolkata",
    });
    expect(res.body.metrics).toMatchObject({
      todaysOrders: 1, // Failed order excluded from active sales count
      todaysSales: 480, // Failed 999 excluded
      pendingOrders: 3,
      completedOrders: 28,
      monthlyOrders: 2,
      monthlyExcludedOrders: 1,
      monthlyRevenue: 1200, // 480 + 720, refunded 300 excluded
      totalCustomers: 42,
      newCustomersInRange: 5,
    });
    expect(res.body.dailySales).toHaveLength(7);
    expect(res.body.bestsellers).toHaveLength(1);
    expect(res.body.bestsellers[0].productName).toBe("Smashed Avocado Toast");
    expect(res.body.recentActivity).toHaveLength(2);
    expect(res.body.recentActivity.map((a: { type: string }) => a.type)).toEqual([
      "ORDER_DELIVERED",
      "CUSTOMER_REGISTERED",
    ]);
  });
});
