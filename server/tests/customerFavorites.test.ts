import { DietType, RoleCode } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAuthCookieName, signAuthToken } from "../src/lib/jwt.js";
import { PERMISSIONS } from "../src/lib/permissions.js";

const mockPrisma = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
  },
  product: {
    findFirst: vi.fn(),
  },
  customerFavorite: {
    findMany: vi.fn(),
    upsert: vi.fn(),
    deleteMany: vi.fn(),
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

function makeAuthCustomer() {
  return {
    id: "cust_1",
    roleId: "role_customer",
    fullName: "Priya Nair",
    email: "priya@example.com",
    phone: "9876543210",
    passwordHash: "hashed",
    tokenVersion: 0,
    isBlocked: false,
    role: {
      id: "role_customer",
      code: RoleCode.CUSTOMER,
      name: "Customer",
      isActive: true,
      permissions: [
        { permission: { id: "perm_1", key: PERMISSIONS.MENU_READ } },
        { permission: { id: "perm_2", key: PERMISSIONS.ORDERS_CREATE } },
        { permission: { id: "perm_3", key: PERMISSIONS.ORDERS_READ_OWN } },
      ],
    },
  };
}

function makeCookie() {
  const { token } = signAuthToken({
    userId: "cust_1",
    role: RoleCode.CUSTOMER,
    tokenVersion: 0,
  });
  return `${COOKIE_NAME}=${token}`;
}

describe("Customer Favourites APIs (/api/customer/favorites)", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
  });

  it("blocks unauthenticated access to /api/customer/favorites with 401", async () => {
    const res = await request(app).get("/api/customer/favorites");
    expect(res.status).toBe(401);
  });

  it("lists saved favourite dishes for authenticated customer", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(makeAuthCustomer());
    mockPrisma.customerFavorite.findMany.mockResolvedValue([
      {
        id: "fav_1",
        userId: "cust_1",
        productId: "prod_1",
        createdAt: new Date("2026-12-15T10:00:00Z"),
        product: {
          id: "prod_1",
          name: "Farmhouse Pizza",
          slug: "farmhouse-healthy-pizza",
          description: "Zero-maida whole-wheat pizza",
          ingredients: ["Whole-Wheat Crust"],
          dietType: DietType.VEG,
          imageUrl: "/images/farmhouse-pizza.jpg",
          basePrice: 219,
          discountedPrice: null,
          isAvailable: true,
          isTodaysSpecial: true,
          isBestseller: true,
          dailyStockLimit: 20,
          prepTimeMins: 22,
          calories: 460,
          proteinGrams: 19,
          category: { id: "cat_1", name: "Healthy Pizza", slug: "healthy-pizza" },
          variants: [],
          addons: [],
        },
      },
    ]);

    const res = await request(app).get("/api/customer/favorites").set("Cookie", [makeCookie()]);
    expect(res.status).toBe(200);
    expect(res.body.totalCount).toBe(1);
    expect(res.body.favoriteProductIds).toEqual(["prod_1"]);
    expect(res.body.items[0].product.name).toBe("Farmhouse Pizza");
  });

  it("returns 404 when adding a missing or inactive product to favourites", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(makeAuthCustomer());
    mockPrisma.product.findFirst.mockResolvedValue(null);

    const res = await request(app)
      .post("/api/customer/favorites/missing_id")
      .set("Cookie", [makeCookie()]);
    expect(res.status).toBe(404);
  });

  it("adds and removes a dish from customer favourites idempotently", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(makeAuthCustomer());
    mockPrisma.product.findFirst.mockResolvedValue({ id: "prod_1", name: "Farmhouse Pizza" });
    mockPrisma.customerFavorite.upsert.mockResolvedValue({
      id: "fav_1",
      userId: "cust_1",
      productId: "prod_1",
      createdAt: new Date(),
    });

    const addRes = await request(app)
      .post("/api/customer/favorites/prod_1")
      .set("Cookie", [makeCookie()]);
    expect(addRes.status).toBe(201);
    expect(addRes.body.favorited).toBe(true);

    mockPrisma.customerFavorite.deleteMany.mockResolvedValue({ count: 1 });
    const removeRes = await request(app)
      .delete("/api/customer/favorites/prod_1")
      .set("Cookie", [makeCookie()]);
    expect(removeRes.status).toBe(200);
    expect(removeRes.body.favorited).toBe(false);
  });
});
