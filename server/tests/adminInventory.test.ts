import { InventoryUnit, RoleCode, StockMovementType } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAuthCookieName, signAuthToken } from "../src/lib/jwt.js";
import { PERMISSIONS } from "../src/lib/permissions.js";

const mockPrisma = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
  },
  ingredient: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  stockMovement: {
    count: vi.fn(),
    findMany: vi.fn(),
    aggregate: vi.fn(),
    create: vi.fn(),
  },
  productIngredient: {
    findMany: vi.fn(),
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
import { deductRecipeIngredientsForOrder } from "../src/lib/inventory.js";

const COOKIE_NAME = getAuthCookieName();

function cookieFor(userId: string, role: RoleCode) {
  const { token } = signAuthToken({ userId, role, tokenVersion: 0 });
  return `${COOKIE_NAME}=${token}`;
}

function makeAuthUser(
  id: string,
  role: RoleCode,
  permissions: string[] = role === RoleCode.ADMIN
    ? [PERMISSIONS.ADMIN_ACCESS, PERMISSIONS.INVENTORY_MANAGE]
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

function makeIngredient(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "ing_avocado",
    name: "Avocado",
    slug: "avocado",
    category: "Produce",
    unit: InventoryUnit.PIECES,
    currentStock: 18,
    minThreshold: 6,
    costPerUnit: 85,
    supplierName: "FreshRoots Organic Produce",
    isActive: true,
    createdAt: new Date("2026-12-07T04:00:00Z"),
    updatedAt: new Date("2026-12-07T04:00:00Z"),
    _count: { movements: 1, recipeItems: 2 },
    ...overrides,
  };
}

describe("Admin Inventory Management APIs (/api/admin/inventory)", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
    mockPrisma.$transaction.mockImplementation(async (callback: unknown) => {
      if (typeof callback === "function") {
        return (callback as (tx: typeof mockPrisma) => Promise<unknown>)(mockPrisma);
      }
      return callback;
    });
  });

  it("enforces admin role and inventory:manage permission (401/403)", async () => {
    const unauth = await request(app).get("/api/admin/inventory");
    expect(unauth.status).toBe(401);

    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("cust_1", RoleCode.CUSTOMER));
    const custRes = await request(app)
      .get("/api/admin/inventory")
      .set("Cookie", [cookieFor("cust_1", RoleCode.CUSTOMER)]);
    expect(custRes.status).toBe(403);

    mockPrisma.user.findUnique.mockResolvedValueOnce(
      makeAuthUser("admin_ro", RoleCode.ADMIN, [PERMISSIONS.ADMIN_ACCESS])
    );
    const missingPerm = await request(app)
      .get("/api/admin/inventory")
      .set("Cookie", [cookieFor("admin_ro", RoleCode.ADMIN)]);
    expect(missingPerm.status).toBe(403);
  });

  it("lists ingredients, flags low-stock alerts accurately, and filters by lowStockOnly", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    mockPrisma.ingredient.findMany.mockResolvedValueOnce([
      makeIngredient({ id: "ing_1", name: "Avocado", currentStock: 18, minThreshold: 6 }),
      makeIngredient({
        id: "ing_2",
        name: "Makhana",
        slug: "makhana",
        unit: InventoryUnit.GRAMS,
        currentStock: 300,
        minThreshold: 500,
      }),
      makeIngredient({
        id: "ing_3",
        name: "Paneer",
        slug: "paneer",
        unit: InventoryUnit.GRAMS,
        currentStock: 0,
        minThreshold: 800,
      }),
    ]);

    const res = await request(app)
      .get("/api/admin/inventory?lowStockOnly=true")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)]);

    expect(res.status).toBe(200);
    expect(res.body.counts).toEqual({
      total: 3,
      active: 3,
      lowStock: 2,
      outOfStock: 1,
    });
    expect(res.body.lowStockAlerts).toHaveLength(2);
    expect(res.body.items.map((i: { name: string }) => i.name)).toEqual(["Makhana", "Paneer"]);
  });

  it("creates a new ingredient with initial ADDITION movement and rejects duplicates (409)", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    mockPrisma.ingredient.findFirst.mockResolvedValueOnce({ id: "ing_1", name: "Wheat Flour" });

    const dup = await request(app)
      .post("/api/admin/inventory")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)])
      .send({
        name: "Wheat Flour",
        category: "Grains & Flours",
        unit: InventoryUnit.KILOGRAMS,
        initialStock: 10,
        minThreshold: 3,
      });
    expect(dup.status).toBe(409);

    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    mockPrisma.ingredient.findFirst.mockResolvedValueOnce(null);
    mockPrisma.ingredient.create.mockResolvedValueOnce({ id: "ing_pb" });
    mockPrisma.ingredient.findUnique.mockResolvedValueOnce(
      makeIngredient({
        id: "ing_pb",
        name: "Peanut Butter",
        slug: "peanut-butter",
        unit: InventoryUnit.GRAMS,
        currentStock: 2000,
        minThreshold: 500,
      })
    );

    const created = await request(app)
      .post("/api/admin/inventory")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)])
      .send({
        name: "Peanut Butter",
        category: "Pantry & Spreads",
        unit: InventoryUnit.GRAMS,
        initialStock: 2000,
        minThreshold: 500,
        costPerUnit: 1,
        supplierName: "PureNut Roasters",
      });

    expect(created.status).toBe(201);
    expect(mockPrisma.stockMovement.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        ingredientId: "ing_pb",
        type: StockMovementType.ADDITION,
        quantityDelta: 2000,
        balanceAfter: 2000,
        totalCost: 2000,
        supplierName: "PureNut Roasters",
      }),
    });
  });

  it("records stock ADDITION, CONSUMPTION, ADJUSTMENT, and WASTAGE while preventing negative stock (409)", async () => {
    // Purchase ADDITION
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    mockPrisma.ingredient.findUnique
      .mockResolvedValueOnce(makeIngredient({ currentStock: 10 }))
      .mockResolvedValueOnce(makeIngredient({ currentStock: 25 }));
    mockPrisma.ingredient.update.mockResolvedValueOnce(makeIngredient({ currentStock: 25 }));
    mockPrisma.stockMovement.create.mockResolvedValueOnce({
      id: "mv_add",
      type: StockMovementType.ADDITION,
      quantityDelta: 15,
      balanceAfter: 25,
      totalCost: 1200,
    });

    const addRes = await request(app)
      .post("/api/admin/inventory/ing_avocado/movements")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)])
      .send({
        type: StockMovementType.ADDITION,
        quantity: 15,
        unitCost: 80,
        supplierName: "FreshRoots",
        reason: "Morning market restock",
      });
    expect(addRes.status).toBe(201);
    expect(addRes.body.movement.totalCost).toBe(1200);

    // Reject CONSUMPTION exceeding current stock (409)
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    mockPrisma.ingredient.findUnique.mockResolvedValueOnce(makeIngredient({ currentStock: 4 }));
    const overConsume = await request(app)
      .post("/api/admin/inventory/ing_avocado/movements")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)])
      .send({
        type: StockMovementType.CONSUMPTION,
        quantity: 8,
      });
    expect(overConsume.status).toBe(409);

    // Require reason for WASTAGE (400)
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    const missingReason = await request(app)
      .post("/api/admin/inventory/ing_avocado/movements")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)])
      .send({
        type: StockMovementType.WASTAGE,
        quantity: 2,
      });
    expect(missingReason.status).toBe(400);

    // Valid negative ADJUSTMENT
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    mockPrisma.ingredient.findUnique
      .mockResolvedValueOnce(makeIngredient({ currentStock: 10 }))
      .mockResolvedValueOnce(makeIngredient({ currentStock: 8 }));
    mockPrisma.ingredient.update.mockResolvedValueOnce(makeIngredient({ currentStock: 8 }));
    mockPrisma.stockMovement.create.mockResolvedValueOnce({
      id: "mv_adj",
      type: StockMovementType.ADJUSTMENT,
      quantityDelta: -2,
      balanceAfter: 8,
    });

    const adjRes = await request(app)
      .post("/api/admin/inventory/ing_avocado/movements")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)])
      .send({
        type: StockMovementType.ADJUSTMENT,
        quantity: -2,
        reason: "Physical end-of-day audit",
      });
    expect(adjRes.status).toBe(201);
    expect(adjRes.body.movement.balanceAfter).toBe(8);
  });

  it("returns paginated movement history and purchase spend history", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    mockPrisma.stockMovement.count.mockResolvedValueOnce(1);
    mockPrisma.stockMovement.findMany.mockResolvedValueOnce([
      {
        id: "mv_1",
        type: StockMovementType.ADDITION,
        quantityDelta: 10,
        balanceAfter: 28,
        unitCost: 85,
        totalCost: 850,
        supplierName: "FreshRoots",
        ingredient: {
          id: "ing_1",
          name: "Avocado",
          unit: InventoryUnit.PIECES,
          category: "Produce",
        },
      },
    ]);
    mockPrisma.stockMovement.aggregate.mockResolvedValueOnce({ _sum: { totalCost: 4250 } });

    const purchasesRes = await request(app)
      .get("/api/admin/inventory/purchases")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)]);

    expect(purchasesRes.status).toBe(200);
    expect(purchasesRes.body.summary.totalPurchaseSpend).toBe(4250);
    expect(purchasesRes.body.items).toHaveLength(1);
  });

  it("supports future recipe-based automatic ingredient deduction on order preparation", async () => {
    mockPrisma.productIngredient.findMany.mockResolvedValueOnce([
      { productId: "prod_toast", ingredientId: "ing_avocado", quantityRequired: 1.5 },
      { productId: "prod_toast", ingredientId: "ing_bread", quantityRequired: 2 },
    ]);
    mockPrisma.ingredient.findUnique
      .mockResolvedValueOnce(makeIngredient({ id: "ing_avocado", currentStock: 10 }))
      .mockResolvedValueOnce(
        makeIngredient({ id: "ing_bread", name: "Sourdough", currentStock: 12 })
      );
    mockPrisma.ingredient.update.mockResolvedValue({});
    mockPrisma.stockMovement.create.mockResolvedValue({});

    const results = await deductRecipeIngredientsForOrder(mockPrisma as never, {
      orderId: "ord_123",
      orderNumber: "AKV-20261207-999111",
      items: [{ productId: "prod_toast", quantity: 2 }],
      performedById: "admin_1",
    });

    expect(results).toHaveLength(2);
    expect(mockPrisma.stockMovement.create).toHaveBeenNthCalledWith(1, {
      data: expect.objectContaining({
        ingredientId: "ing_avocado",
        type: StockMovementType.CONSUMPTION,
        quantityDelta: -3, // 1.5 * 2 qty
        balanceAfter: 7,
        orderId: "ord_123",
      }),
    });
    expect(mockPrisma.stockMovement.create).toHaveBeenNthCalledWith(2, {
      data: expect.objectContaining({
        ingredientId: "ing_bread",
        type: StockMovementType.CONSUMPTION,
        quantityDelta: -4, // 2 * 2 qty
        balanceAfter: 8,
        orderId: "ord_123",
      }),
    });
  });
});
