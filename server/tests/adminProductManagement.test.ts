import { DietType, RoleCode } from "@prisma/client";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAuthCookieName, signAuthToken } from "../src/lib/jwt.js";
import { PERMISSIONS } from "../src/lib/permissions.js";

const mockPrisma = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
  },
  category: {
    findUnique: vi.fn(),
  },
  product: {
    count: vi.fn(),
    findMany: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  productVariant: {
    deleteMany: vi.fn(),
    update: vi.fn(),
    create: vi.fn(),
  },
  productAddon: {
    deleteMany: vi.fn(),
    update: vi.fn(),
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
import { signCloudinaryParams, validateImageDataUri } from "../src/lib/cloudinary.js";

const COOKIE_NAME = getAuthCookieName();

function cookieFor(userId: string, role: RoleCode) {
  const { token } = signAuthToken({ userId, role, tokenVersion: 0 });
  return `${COOKIE_NAME}=${token}`;
}

function makeAuthUser(
  id: string,
  role: RoleCode,
  permissions: string[] = role === RoleCode.ADMIN
    ? [PERMISSIONS.ADMIN_ACCESS, PERMISSIONS.MENU_READ, PERMISSIONS.MENU_WRITE]
    : [PERMISSIONS.MENU_READ]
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

function makeProductRecord(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "prod_1",
    categoryId: "cat_bowls",
    name: "Quinoa & Roasted Veggie Bowl",
    slug: "quinoa-roasted-veggie-bowl",
    description: "Warm tricolour quinoa with roasted seasonal vegetables and lemon-herb tahini.",
    ingredients: ["Tricolour Quinoa", "Roasted Zucchini", "Lemon Tahini"],
    dietType: DietType.VEG,
    imageUrl: "https://res.cloudinary.com/demo/image/upload/v1/bowl.jpg",
    basePrice: 320,
    discountedPrice: 280,
    isActive: true,
    isAvailable: true,
    isTodaysSpecial: false,
    isBestseller: true,
    popularityScore: 10,
    dailyStockLimit: 25,
    prepTimeMins: 15,
    preparationNote: "Pack dressing separately",
    calories: 440,
    proteinGrams: 16,
    createdAt: new Date("2026-12-07T04:00:00Z"),
    updatedAt: new Date("2026-12-07T04:00:00Z"),
    category: {
      id: "cat_bowls",
      name: "Wholesome Bowls",
      slug: "wholesome-bowls",
      isActive: true,
    },
    variants: [
      {
        id: "var_1",
        productId: "prod_1",
        label: "Regular (350g)",
        price: 320,
        discountedPrice: 280,
        isDefault: true,
        isAvailable: true,
        sortOrder: 0,
      },
    ],
    addons: [
      {
        id: "addon_1",
        productId: "prod_1",
        name: "Herb Paneer Cubes",
        price: 55,
        dietType: DietType.VEG,
        isAvailable: true,
      },
    ],
    _count: {
      orderItems: 0,
      cartItems: 0,
    },
    ...overrides,
  };
}

describe("Admin Product Management & Cloudinary Upload APIs", () => {
  const app = createApp();
  const originalFetch = globalThis.fetch;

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

  afterEach(() => {
    globalThis.fetch = originalFetch;
    delete process.env.CLOUDINARY_CLOUD_NAME;
    delete process.env.CLOUDINARY_API_KEY;
    delete process.env.CLOUDINARY_API_SECRET;
  });

  it("restricts unauthenticated (401), customers (403), and admins without menu:write (403)", async () => {
    const unauth = await request(app).get("/api/admin/products");
    expect(unauth.status).toBe(401);

    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("cust_1", RoleCode.CUSTOMER));
    const customerRes = await request(app)
      .get("/api/admin/products")
      .set("Cookie", [cookieFor("cust_1", RoleCode.CUSTOMER)]);
    expect(customerRes.status).toBe(403);

    mockPrisma.user.findUnique.mockResolvedValueOnce(
      makeAuthUser("admin_ro", RoleCode.ADMIN, [PERMISSIONS.ADMIN_ACCESS, PERMISSIONS.MENU_READ])
    );
    const noWrite = await request(app)
      .post("/api/admin/products")
      .set("Cookie", [cookieFor("admin_ro", RoleCode.ADMIN)])
      .send({});
    expect(noWrite.status).toBe(403);
  });

  it("validates discount vs selling price, ingredients, and variants on POST /api/admin/products", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    const invalidDiscount = await request(app)
      .post("/api/admin/products")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)])
      .send({
        categoryId: "cat_bowls",
        name: "Avocado Toast",
        description: "Fresh sourdough topped with smashed Hass avocado.",
        ingredients: ["Sourdough", "Hass Avocado"],
        dietType: DietType.VEG,
        imageUrl: "/images/hero-cafe.jpg",
        basePrice: 250,
        discountedPrice: 250, // must be strictly less than basePrice
      });
    expect(invalidDiscount.status).toBe(400);

    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    mockPrisma.category.findUnique.mockResolvedValueOnce({ id: "cat_bowls" });
    mockPrisma.product.findFirst.mockResolvedValueOnce(null);
    mockPrisma.product.create.mockResolvedValueOnce(makeProductRecord());

    const created = await request(app)
      .post("/api/admin/products")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)])
      .send({
        categoryId: "cat_bowls",
        name: "Quinoa & Roasted Veggie Bowl",
        description:
          "Warm tricolour quinoa with roasted seasonal vegetables and lemon-herb tahini.",
        ingredients: ["Tricolour Quinoa", "Roasted Zucchini", "Lemon Tahini"],
        dietType: DietType.VEG,
        imageUrl: "https://res.cloudinary.com/demo/image/upload/v1/bowl.jpg",
        basePrice: 320,
        discountedPrice: 280,
        dailyStockLimit: 25,
        variants: [{ label: "Regular (350g)", price: 320, discountedPrice: 280, isDefault: true }],
        addons: [{ name: "Herb Paneer Cubes", price: 55, dietType: DietType.VEG }],
      });

    expect(created.status).toBe(201);
    expect(created.body.product.name).toBe("Quinoa & Roasted Veggie Bowl");
    expect(mockPrisma.product.create).toHaveBeenCalledTimes(1);
  });

  it("updates existing product, preserves kept variants/addons, and syncs edits cleanly", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    mockPrisma.product.findUnique
      .mockResolvedValueOnce({
        id: "prod_1",
        name: "Quinoa & Roasted Veggie Bowl",
        slug: "quinoa-roasted-veggie-bowl",
        variants: [{ id: "var_1" }],
        addons: [{ id: "addon_1" }],
      })
      .mockResolvedValueOnce(makeProductRecord({ dailyStockLimit: 40 }));
    mockPrisma.category.findUnique.mockResolvedValueOnce({ id: "cat_bowls" });
    mockPrisma.product.findFirst.mockResolvedValueOnce(null);
    mockPrisma.product.update.mockResolvedValueOnce({ id: "prod_1" });
    mockPrisma.productVariant.deleteMany.mockResolvedValueOnce({ count: 0 });
    mockPrisma.productVariant.update.mockResolvedValueOnce({ id: "var_1" });
    mockPrisma.productVariant.create.mockResolvedValueOnce({ id: "var_2" });
    mockPrisma.productAddon.deleteMany.mockResolvedValueOnce({ count: 1 });
    mockPrisma.productAddon.create.mockResolvedValueOnce({ id: "addon_new" });

    const res = await request(app)
      .patch("/api/admin/products/prod_1")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)])
      .send({
        categoryId: "cat_bowls",
        name: "Quinoa & Roasted Veggie Bowl",
        slug: "quinoa-roasted-veggie-bowl",
        description:
          "Warm tricolour quinoa with roasted seasonal vegetables and lemon-herb tahini.",
        ingredients: ["Tricolour Quinoa", "Roasted Zucchini"],
        dietType: DietType.VEG,
        imageUrl: "/images/bowl-fresh.jpg",
        basePrice: 320,
        discountedPrice: null,
        dailyStockLimit: 40,
        variants: [
          { id: "var_1", label: "Regular (350g)", price: 320, isDefault: true, isAvailable: true },
          { label: "Large (500g)", price: 420, isDefault: false, isAvailable: true },
        ],
        addons: [{ name: "Extra Avocado", price: 65, dietType: DietType.VEG, isAvailable: true }],
      });

    expect(res.status).toBe(200);
    expect(mockPrisma.productVariant.update).toHaveBeenCalledTimes(1);
    expect(mockPrisma.productVariant.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.productAddon.deleteMany).toHaveBeenCalledTimes(1);
    expect(mockPrisma.productAddon.create).toHaveBeenCalledTimes(1);
  });

  it("blocks deleting products with past orders (409) and allows safe deletion when unreferenced", async () => {
    // Referenced by 3 past OrderItems -> 409 Conflict
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    mockPrisma.product.findUnique.mockResolvedValueOnce({
      id: "prod_ordered",
      name: "Paneer Tikka Pizza",
      _count: { orderItems: 3 },
    });

    const blocked = await request(app)
      .delete("/api/admin/products/prod_ordered")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)]);
    expect(blocked.status).toBe(409);
    expect(blocked.body.error).toMatch(/deactivate/i);
    expect(mockPrisma.product.delete).not.toHaveBeenCalled();

    // Unreferenced -> 200 deleted
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    mockPrisma.product.findUnique.mockResolvedValueOnce({
      id: "prod_unused",
      name: "Test Bowl",
      _count: { orderItems: 0 },
    });
    mockPrisma.product.delete.mockResolvedValueOnce({ id: "prod_unused" });

    const deleted = await request(app)
      .delete("/api/admin/products/prod_unused")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)]);
    expect(deleted.status).toBe(200);
    expect(mockPrisma.product.delete).toHaveBeenCalledWith({ where: { id: "prod_unused" } });
  });

  it("validates image data URIs and signs Cloudinary uploads securely", async () => {
    // Signature generation deterministic verification
    const sig = signCloudinaryParams(
      { folder: "akshav-cafe/products", timestamp: 1700000000 },
      "secret123"
    );
    expect(sig).toHaveLength(40);

    // Unsupported image type fails cleanly
    expect(() => validateImageDataUri("data:text/plain;base64,aGVsbG8=")).toThrow();

    // Valid tiny 1x1 PNG
    const validPng =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";
    expect(validateImageDataUri(validPng).mimeType).toBe("image/png");

    // Upload config & signed Cloudinary upload via mocked fetch
    process.env.CLOUDINARY_CLOUD_NAME = "akshav-cloud";
    process.env.CLOUDINARY_API_KEY = "1234567890";
    process.env.CLOUDINARY_API_SECRET = "super-secret";

    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    const cfgRes = await request(app)
      .get("/api/admin/products/upload-config")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)]);
    expect(cfgRes.status).toBe(200);
    expect(cfgRes.body.configured).toBe(true);
    expect(cfgRes.body.cloudName).toBe("akshav-cloud");

    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        secure_url: "https://res.cloudinary.com/akshav-cloud/image/upload/v1/bowl.png",
        public_id: "akshav-cafe/products/bowl",
        width: 800,
        height: 600,
        format: "png",
        bytes: 42000,
      }),
    }) as unknown as typeof fetch;

    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser("admin_1", RoleCode.ADMIN));
    const uploadRes = await request(app)
      .post("/api/admin/products/upload-image")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)])
      .send({ dataUri: validPng });

    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.imageUrl).toBe(
      "https://res.cloudinary.com/akshav-cloud/image/upload/v1/bowl.png"
    );
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "https://api.cloudinary.com/v1_1/akshav-cloud/image/upload",
      expect.objectContaining({ method: "POST" })
    );
  });
});
