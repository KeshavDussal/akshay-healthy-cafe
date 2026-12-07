import { ExpenseCategory, OrderStatus, PaymentStatus, RoleCode } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAuthCookieName, signAuthToken } from "../src/lib/jwt.js";
import { PERMISSIONS } from "../src/lib/permissions.js";

const mockPrisma = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
  },
  businessExpense: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  product: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
  },
  productCostProfile: {
    upsert: vi.fn(),
  },
  order: {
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

describe("Admin Expense & Product Profitability Management (/api/admin/expenses)", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
  });

  it("enforces admin role and reports:view permission (401/403)", async () => {
    const unauth = await request(app).get("/api/admin/expenses");
    expect(unauth.status).toBe(401);

    mockPrisma.user.findUnique.mockResolvedValue(makeAuthUser("cust_1", RoleCode.CUSTOMER));
    const cust = await request(app)
      .get("/api/admin/expenses")
      .set("Cookie", cookieFor("cust_1", RoleCode.CUSTOMER));
    expect(cust.status).toBe(403);

    mockPrisma.user.findUnique.mockResolvedValue(
      makeAuthUser("admin_no_rep", RoleCode.ADMIN, [PERMISSIONS.ADMIN_ACCESS])
    );
    const missingPerm = await request(app)
      .get("/api/admin/expenses")
      .set("Cookie", cookieFor("admin_no_rep", RoleCode.ADMIN));
    expect(missingPerm.status).toBe(403);
  });

  it("records, updates, and deletes business expenses with categories, receipts & date validation", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(makeAuthUser("admin_1", RoleCode.ADMIN));

    // Reject reversed custom date range
    const badRange = await request(app)
      .get("/api/admin/expenses?preset=custom&startDate=2026-12-10&endDate=2026-12-01")
      .set("Cookie", cookieFor("admin_1", RoleCode.ADMIN));
    expect(badRange.status).toBe(400);

    const createdExpense = {
      id: "exp_1",
      title: "Organic Hass Avocados",
      category: ExpenseCategory.INGREDIENTS,
      amount: 1650,
      expenseDate: "2026-12-07",
      description: "Crate of 20 ripe Hass avocados",
      vendorName: "Nandi Farms",
      paymentMethod: "UPI",
      receiptUrl: "https://res.cloudinary.com/demo/image/upload/receipt.png",
      receiptReference: "UPI-99102",
      recordedById: "admin_1",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    mockPrisma.businessExpense.create.mockResolvedValueOnce(createdExpense);

    const createRes = await request(app)
      .post("/api/admin/expenses")
      .set("Cookie", cookieFor("admin_1", RoleCode.ADMIN))
      .send({
        title: "Organic Hass Avocados",
        category: "INGREDIENTS",
        amount: 1650,
        expenseDate: "2026-12-07",
        description: "Crate of 20 ripe Hass avocados",
        vendorName: "Nandi Farms",
        paymentMethod: "UPI",
        receiptUrl: "https://res.cloudinary.com/demo/image/upload/receipt.png",
        receiptReference: "UPI-99102",
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.expense.amount).toBe(1650);
    expect(createRes.body.expense.category).toBe("INGREDIENTS");

    mockPrisma.businessExpense.findUnique.mockResolvedValueOnce(createdExpense);
    mockPrisma.businessExpense.update.mockResolvedValueOnce({
      ...createdExpense,
      amount: 1800,
    });
    const updateRes = await request(app)
      .patch("/api/admin/expenses/exp_1")
      .set("Cookie", cookieFor("admin_1", RoleCode.ADMIN))
      .send({ amount: 1800 });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.expense.amount).toBe(1800);

    mockPrisma.businessExpense.findUnique.mockResolvedValueOnce(createdExpense);
    mockPrisma.businessExpense.delete.mockResolvedValueOnce(createdExpense);
    const delRes = await request(app)
      .delete("/api/admin/expenses/exp_1")
      .set("Cookie", cookieFor("admin_1", RoleCode.ADMIN));
    expect(delRes.status).toBe(200);
    expect(delRes.body.deletedId).toBe("exp_1");
  });

  it("calculates per-product contribution & profit margin and keeps actual expenses separate from estimated product costs", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(makeAuthUser("admin_1", RoleCode.ADMIN));

    // Product with effective sellingPrice = 219
    // Costs: ingredients 78 + packaging 14 + prep 16 + delivery 18 + other 6 = 132
    // Contribution = 219 - 132 = 87; Margin = round1(87/219 * 100) = 39.7%
    const productWithCost = {
      id: "prod_avocado",
      name: "Smashed Avocado Toast",
      slug: "avocado-toast",
      dietType: "VEG",
      isActive: true,
      basePrice: 249,
      discountedPrice: 219,
      category: { name: "Healthy Breakfast" },
      variants: [{ price: 249, discountedPrice: 219, isDefault: true }],
      costProfile: {
        id: "cp_1",
        productId: "prod_avocado",
        ingredientCost: 78,
        packagingCost: 14,
        preparationCost: 16,
        deliveryAllocation: 18,
        otherCost: 6,
        notes: "2-piece portion",
        updatedAt: new Date(),
      },
    };

    mockPrisma.product.findUnique.mockResolvedValueOnce({
      id: "prod_avocado",
      name: "Smashed Avocado Toast",
    });
    mockPrisma.productCostProfile.upsert.mockResolvedValueOnce(productWithCost.costProfile);
    mockPrisma.product.findUnique.mockResolvedValueOnce(productWithCost);

    const putCostRes = await request(app)
      .put("/api/admin/expenses/product-costs/prod_avocado")
      .set("Cookie", cookieFor("admin_1", RoleCode.ADMIN))
      .send({
        ingredientCost: 78,
        packagingCost: 14,
        preparationCost: 16,
        deliveryAllocation: 18,
        otherCost: 6,
        notes: "2-piece portion",
      });

    expect(putCostRes.status).toBe(200);
    expect(putCostRes.body.profitability.sellingPrice).toBe(219);
    expect(putCostRes.body.profitability.totalEstimatedCost).toBe(132);
    expect(putCostRes.body.profitability.estimatedContribution).toBe(87);
    expect(putCostRes.body.profitability.profitMarginPct).toBe(39.7);

    // Date-based report keeps actual BusinessExpense ledger (1000) separate from unit cost benchmark (2 * 132 = 264)
    const todayExpense = [
      {
        id: "exp_ing",
        title: "Avocado Bulk Buy",
        category: ExpenseCategory.INGREDIENTS,
        amount: 650,
        expenseDate: "2026-12-07",
        description: null,
        vendorName: null,
        paymentMethod: "UPI",
        receiptUrl: null,
        receiptReference: null,
        recordedById: "admin_1",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: "exp_pkg",
        title: "Eco Boxes",
        category: ExpenseCategory.PACKAGING,
        amount: 350,
        expenseDate: "2026-12-07",
        description: null,
        vendorName: null,
        paymentMethod: "CASH",
        receiptUrl: null,
        receiptReference: null,
        recordedById: "admin_1",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];

    mockPrisma.businessExpense.findMany
      .mockResolvedValueOnce(todayExpense)
      .mockResolvedValueOnce(todayExpense);

    mockPrisma.order.findMany.mockResolvedValueOnce([
      {
        placedAt: new Date("2026-12-07T10:00:00+05:30"),
        status: OrderStatus.DELIVERED,
        paymentStatus: PaymentStatus.PAID,
        totalAmount: 2500,
        items: [{ productId: "prod_avocado", quantity: 2, lineTotal: 438 }],
      },
      {
        // Failed payment must be excluded from recognized revenue
        placedAt: new Date("2026-12-07T11:00:00+05:30"),
        status: OrderStatus.PLACED,
        paymentStatus: PaymentStatus.FAILED,
        totalAmount: 999,
        items: [{ productId: "prod_avocado", quantity: 3, lineTotal: 657 }],
      },
    ]);

    mockPrisma.product.findMany.mockResolvedValueOnce([productWithCost]);

    const reportRes = await request(app)
      .get("/api/admin/expenses?preset=custom&startDate=2026-12-01&endDate=2026-12-07")
      .set("Cookie", cookieFor("admin_1", RoleCode.ADMIN));

    expect(reportRes.status).toBe(200);
    // Actual ledger = Revenue 2500 (excludes 999 failed) - Actual Expenses 1000 = 1500
    expect(reportRes.body.report.actualLedger.recognizedRevenue).toBe(2500);
    expect(reportRes.body.report.actualLedger.totalActualExpenses).toBe(1000);
    expect(reportRes.body.report.actualLedger.netOperatingProfit).toBe(1500);
    expect(reportRes.body.report.actualLedger.operatingMarginPct).toBe(60);

    // Separate unit benchmark: 2 * 132 = 264, NOT added to totalActualExpenses!
    expect(reportRes.body.report.estimatedProductUnitBenchmark.includedInActualExpenses).toBe(
      false
    );
    expect(reportRes.body.report.estimatedProductUnitBenchmark.doubleCountingPrevented).toBe(true);
    expect(reportRes.body.report.estimatedProductUnitBenchmark.estimatedTotalProductCosts).toBe(
      264
    );
  });
});
