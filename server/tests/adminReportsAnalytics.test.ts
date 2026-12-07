import {
  ExpenseCategory,
  InventoryUnit,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  RoleCode,
  StockMovementType,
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
    findMany: vi.fn(),
  },
  businessExpense: {
    findMany: vi.fn(),
  },
  stockMovement: {
    findMany: vi.fn(),
  },
  subscriptionPayment: {
    findMany: vi.fn(),
  },
  productCostProfile: {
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
    ? [PERMISSIONS.ADMIN_ACCESS, PERMISSIONS.REPORTS_VIEW]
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

describe("Admin Reports & Analytics (/api/admin/reports)", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
  });

  it("enforces admin role and reports:view permission (401/403) and validates date ranges", async () => {
    const unauth = await request(app).get("/api/admin/reports");
    expect(unauth.status).toBe(401);

    mockPrisma.user.findUnique.mockResolvedValue(makeAuthUser("cust_1", RoleCode.CUSTOMER));
    const cust = await request(app)
      .get("/api/admin/reports")
      .set("Cookie", cookieFor("cust_1", RoleCode.CUSTOMER));
    expect(cust.status).toBe(403);

    mockPrisma.user.findUnique.mockResolvedValue(
      makeAuthUser("admin_no_rep", RoleCode.ADMIN, [PERMISSIONS.ADMIN_ACCESS])
    );
    const missingPerm = await request(app)
      .get("/api/admin/reports/export?type=pnl")
      .set("Cookie", cookieFor("admin_no_rep", RoleCode.ADMIN));
    expect(missingPerm.status).toBe(403);

    mockPrisma.user.findUnique.mockResolvedValue(makeAuthUser("admin_1", RoleCode.ADMIN));
    const badRange = await request(app)
      .get("/api/admin/reports?preset=custom&startDate=2026-12-10&endDate=2026-12-01")
      .set("Cookie", cookieFor("admin_1", RoleCode.ADMIN));
    expect(badRange.status).toBe(400);
  });

  it("aggregates all 10 business reports accurately and excludes cancelled, rejected, failed, and refunded orders", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(makeAuthUser("admin_1", RoleCode.ADMIN));

    const sampleOrders = [
      {
        id: "ord_ok_paid",
        orderNumber: "AKV-20261207-100001",
        userId: "cust_1",
        customerName: "Priya Nair",
        customerEmail: "priya@example.com",
        customerPhone: "9876543210",
        status: OrderStatus.DELIVERED,
        fulfillmentType: "DELIVERY",
        paymentMethod: PaymentMethod.UPI_ON_DELIVERY,
        paymentStatus: PaymentStatus.PAID,
        originalSubtotal: 900,
        discountSavings: 100,
        couponCode: null,
        couponDiscount: 0,
        subtotal: 800,
        deliveryFee: 0,
        totalAmount: 800,
        placedAt: new Date("2026-12-07T09:00:00+05:30"),
        items: [
          {
            productId: "prod_avocado",
            productName: "Smashed Avocado Toast",
            productSlug: "avocado-toast",
            quantity: 2,
            unitOriginalPrice: 450,
            unitPrice: 400,
            lineTotal: 800,
          },
        ],
      },
      {
        id: "ord_ok_pending",
        orderNumber: "AKV-20261206-100002",
        userId: "cust_2",
        customerName: "Rohan Mehta",
        customerEmail: "rohan@example.com",
        customerPhone: "9876500000",
        status: OrderStatus.PLACED,
        fulfillmentType: "PICKUP",
        paymentMethod: PaymentMethod.CASH_ON_DELIVERY,
        paymentStatus: PaymentStatus.PENDING,
        originalSubtotal: 450,
        discountSavings: 0,
        couponCode: "HEALTHY50",
        couponDiscount: 50,
        subtotal: 450,
        deliveryFee: 0,
        totalAmount: 400,
        placedAt: new Date("2026-12-06T12:00:00+05:30"),
        items: [
          {
            productId: "prod_pizza",
            productName: "Farmhouse Whole-Wheat Pizza",
            productSlug: "farmhouse-healthy-pizza",
            quantity: 1,
            unitOriginalPrice: 450,
            unitPrice: 450,
            lineTotal: 450,
          },
        ],
      },
      {
        id: "ord_cancelled",
        orderNumber: "AKV-20261206-100003",
        userId: "cust_1",
        customerName: "Priya Nair",
        customerEmail: "priya@example.com",
        customerPhone: "9876543210",
        status: OrderStatus.CANCELLED,
        fulfillmentType: "DELIVERY",
        paymentMethod: PaymentMethod.CASH_ON_DELIVERY,
        paymentStatus: PaymentStatus.PENDING,
        originalSubtotal: 500,
        discountSavings: 0,
        couponCode: null,
        couponDiscount: 0,
        subtotal: 500,
        deliveryFee: 0,
        totalAmount: 500,
        placedAt: new Date("2026-12-06T14:00:00+05:30"),
        items: [],
      },
      {
        id: "ord_rejected",
        orderNumber: "AKV-20261206-100004",
        userId: "cust_2",
        customerName: "Rohan Mehta",
        customerEmail: "rohan@example.com",
        customerPhone: "9876500000",
        status: OrderStatus.REJECTED,
        fulfillmentType: "DELIVERY",
        paymentMethod: PaymentMethod.UPI_ON_DELIVERY,
        paymentStatus: PaymentStatus.PENDING,
        originalSubtotal: 350,
        discountSavings: 0,
        couponCode: null,
        couponDiscount: 0,
        subtotal: 350,
        deliveryFee: 0,
        totalAmount: 350,
        placedAt: new Date("2026-12-06T15:00:00+05:30"),
        items: [],
      },
      {
        id: "ord_failed",
        orderNumber: "AKV-20261207-100005",
        userId: "cust_1",
        customerName: "Priya Nair",
        customerEmail: "priya@example.com",
        customerPhone: "9876543210",
        status: OrderStatus.PLACED,
        fulfillmentType: "DELIVERY",
        paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
        paymentStatus: PaymentStatus.FAILED,
        originalSubtotal: 600,
        discountSavings: 0,
        couponCode: null,
        couponDiscount: 0,
        subtotal: 600,
        deliveryFee: 0,
        totalAmount: 600,
        placedAt: new Date("2026-12-07T10:00:00+05:30"),
        items: [],
      },
      {
        id: "ord_refunded",
        orderNumber: "AKV-20261207-100006",
        userId: "cust_2",
        customerName: "Rohan Mehta",
        customerEmail: "rohan@example.com",
        customerPhone: "9876500000",
        status: OrderStatus.DELIVERED,
        fulfillmentType: "DELIVERY",
        paymentMethod: PaymentMethod.UPI_ON_DELIVERY,
        paymentStatus: PaymentStatus.REFUNDED,
        originalSubtotal: 450,
        discountSavings: 0,
        couponCode: null,
        couponDiscount: 0,
        subtotal: 450,
        deliveryFee: 0,
        totalAmount: 450,
        placedAt: new Date("2026-12-07T11:00:00+05:30"),
        items: [],
      },
    ];

    const sampleExpenses = [
      {
        id: "exp_1",
        title: "Avocado Wholesale",
        category: ExpenseCategory.INGREDIENTS,
        amount: 450,
        expenseDate: "2026-12-07",
        vendorName: "Nandi Farms",
      },
      {
        id: "exp_2",
        title: "Pizza Boxes",
        category: ExpenseCategory.PACKAGING,
        amount: 200,
        expenseDate: "2026-12-06",
        vendorName: "GreenPack",
      },
    ];

    const sampleMovements = [
      {
        id: "mv_1",
        ingredientId: "ing_avo",
        type: StockMovementType.CONSUMPTION,
        quantityDelta: -200,
        totalCost: 140,
        createdAt: new Date("2026-12-07T10:00:00+05:30"),
        ingredient: {
          id: "ing_avo",
          name: "Avocado",
          category: "Fresh Produce",
          unit: InventoryUnit.GRAMS,
          currentStock: 800,
          minThreshold: 500,
          costPerUnit: 1,
        },
      },
      {
        id: "mv_2",
        ingredientId: "ing_avo",
        type: StockMovementType.WASTAGE,
        quantityDelta: -50,
        totalCost: 35,
        createdAt: new Date("2026-12-07T12:00:00+05:30"),
        ingredient: {
          id: "ing_avo",
          name: "Avocado",
          category: "Fresh Produce",
          unit: InventoryUnit.GRAMS,
          currentStock: 800,
          minThreshold: 500,
          costPerUnit: 1,
        },
      },
    ];

    const sampleSubPayments = [
      {
        id: "sp_1",
        amount: 599,
        paymentMethod: PaymentMethod.UPI_ON_DELIVERY,
        paymentStatus: PaymentStatus.PAID,
        paidAt: new Date("2026-12-07T08:30:00+05:30"),
        createdAt: new Date("2026-12-07T08:00:00+05:30"),
      },
      {
        id: "sp_2",
        amount: 949,
        paymentMethod: PaymentMethod.CASH_ON_DELIVERY,
        paymentStatus: PaymentStatus.PENDING,
        paidAt: null,
        createdAt: new Date("2026-12-07T08:00:00+05:30"),
      },
    ];

    mockPrisma.order.findMany.mockResolvedValue(sampleOrders);
    mockPrisma.businessExpense.findMany.mockResolvedValue(sampleExpenses);
    mockPrisma.stockMovement.findMany.mockResolvedValue(sampleMovements);
    mockPrisma.subscriptionPayment.findMany.mockResolvedValue(sampleSubPayments);
    mockPrisma.productCostProfile.findMany.mockResolvedValue([
      {
        productId: "prod_avocado",
        ingredientCost: 80,
        packagingCost: 15,
        preparationCost: 15,
        deliveryAllocation: 10,
        otherCost: 5,
      },
    ]);

    const res = await request(app)
      .get("/api/admin/reports?preset=custom&startDate=2026-12-01&endDate=2026-12-07")
      .set("Cookie", cookieFor("admin_1", RoleCode.ADMIN));

    expect(res.status).toBe(200);

    // Order revenue = 800 + 400 = 1200; Subscription PAID = 599 -> Total Revenue = 1799
    // Expenses = 450 + 200 = 650 -> Net Profit = 1149
    expect(res.body.summary.eligibleOrdersCount).toBe(2);
    expect(res.body.summary.recognizedOrderRevenue).toBe(1200);
    expect(res.body.summary.collectedSubscriptionRevenue).toBe(599);
    expect(res.body.summary.totalRecognizedRevenue).toBe(1799);
    expect(res.body.summary.actualBusinessExpenses).toBe(650);
    expect(res.body.summary.estimatedNetProfit).toBe(1149);

    // Exclusions
    expect(res.body.summary.excludedOrdersCount).toBe(4);
    expect(res.body.summary.excludedOrderAmount).toBe(1900);
    expect(res.body.summary.exclusionsBreakdown).toEqual({
      cancelledCount: 1,
      rejectedCount: 1,
      failedPaymentCount: 1,
      refundedPaymentCount: 1,
    });

    // Weekly & Monthly reports populated
    expect(res.body.dailySales).toHaveLength(7);
    expect(res.body.weeklySales.length).toBeGreaterThanOrEqual(1);
    expect(res.body.monthlySales).toHaveLength(1);
    expect(res.body.monthlySales[0].netSales).toBe(1200);

    // Product sales only from eligible orders (Avocado Toast 800, Farmhouse Pizza 450)
    expect(res.body.productSales).toHaveLength(2);
    expect(res.body.productSales[0].productName).toBe("Smashed Avocado Toast");
    expect(res.body.productSales[0].estimatedUnitCost).toBe(125);

    // Customer purchases
    expect(res.body.customerPurchases).toHaveLength(2);
    expect(res.body.customerPurchases[0].totalSpent).toBe(800);

    // Inventory consumption
    expect(res.body.inventoryConsumption).toHaveLength(1);
    expect(res.body.inventoryConsumption[0].consumedQty).toBe(200);
    expect(res.body.inventoryConsumption[0].wastageQty).toBe(50);

    // CSV Export
    const csvRes = await request(app)
      .get(
        "/api/admin/reports/export?type=pnl&preset=custom&startDate=2026-12-01&endDate=2026-12-07"
      )
      .set("Cookie", cookieFor("admin_1", RoleCode.ADMIN));

    expect(csvRes.status).toBe(200);
    expect(csvRes.headers["content-type"]).toContain("text/csv");
    expect(csvRes.text).toContain("Estimated Net Operating Profit,1149");
  });
});
