import { DietType } from "@prisma/client";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

const mockPrisma = vi.hoisted(() => ({
  product: {
    count: vi.fn(),
    findMany: vi.fn(),
    findFirst: vi.fn(),
  },
  category: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
  },
  revokedToken: { findUnique: vi.fn(), upsert: vi.fn() },
  user: { findUnique: vi.fn(), update: vi.fn() },
  $queryRaw: vi.fn(),
}));

vi.mock("../src/lib/prisma.js", () => ({
  prisma: mockPrisma,
  connectDatabase: vi.fn(),
  disconnectDatabase: vi.fn(),
  checkDatabaseHealth: vi.fn().mockResolvedValue({ connected: true, latencyMs: 1 }),
}));

import { createApp } from "../src/app.js";

function sampleDetailProduct(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "prod_makhana",
    name: "A2 Ghee Roasted Makhana",
    slug: "ghee-roasted-makhana",
    description: "Hand-picked fox nuts roasted in Bilona A2 ghee.",
    ingredients: ["Organic Phool Makhana", "Bilona A2 Cow Ghee", "Himalayan Pink Salt"],
    dietType: DietType.VEG,
    imageUrl: "/images/snack-makhana.jpg",
    basePrice: 149,
    discountedPrice: 129,
    isActive: true,
    isAvailable: true,
    isTodaysSpecial: false,
    isBestseller: true,
    popularityScore: 89,
    dailyStockLimit: 40,
    prepTimeMins: 10,
    preparationNote: "Slow-roasted in small batches using iron kadhai.",
    calories: 180,
    proteinGrams: 6,
    category: {
      id: "cat_snacks",
      name: "Healthy Snacks",
      slug: "healthy-snacks",
      description: "Roasted healthy snacks",
      sortOrder: 4,
    },
    variants: [
      {
        id: "var_50g",
        label: "50g",
        price: 149,
        discountedPrice: 129,
        isDefault: true,
        isAvailable: true,
        sortOrder: 1,
      },
      {
        id: "var_100g",
        label: "100g",
        price: 279,
        discountedPrice: 239,
        isDefault: false,
        isAvailable: true,
        sortOrder: 2,
      },
      {
        id: "var_250g_oos",
        label: "250g Family Jar",
        price: 629,
        discountedPrice: 549,
        isDefault: false,
        isAvailable: false,
        sortOrder: 3,
      },
    ],
    addons: [
      {
        id: "addon_periperi",
        name: "Peri-Peri Herb Dusting",
        price: 15,
        dietType: DietType.VEG,
        isAvailable: true,
      },
      {
        id: "addon_jar",
        name: "Glass Jar Gift Packaging",
        price: 40,
        dietType: DietType.VEG,
        isAvailable: true,
      },
      {
        id: "addon_unavail",
        name: "Seasonal Truffle Drizzle",
        price: 60,
        dietType: DietType.VEG,
        isAvailable: false,
      },
    ],
    ...overrides,
  };
}

describe("Product Details & Backend Selection Validation", () => {
  const app = createApp();

  it("GET /api/products/:slug returns preparation note and all variants including unavailable ones", async () => {
    mockPrisma.product.findFirst.mockResolvedValueOnce(sampleDetailProduct());

    const res = await request(app).get("/api/products/ghee-roasted-makhana");

    expect(res.status).toBe(200);
    expect(res.body.preparationNote).toContain("iron kadhai");
    expect(res.body.variants).toHaveLength(3);
    expect(res.body.variants[2].isAvailable).toBe(false);
    expect(mockPrisma.product.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          slug: "ghee-roasted-makhana",
          isActive: true,
          isAvailable: true,
          category: { isActive: true },
        }),
        include: expect.objectContaining({
          variants: { orderBy: { sortOrder: "asc" } },
          addons: { orderBy: { price: "asc" } },
        }),
      })
    );
  });

  it("GET /api/products/:slug returns 404 when product is not found", async () => {
    mockPrisma.product.findFirst.mockResolvedValueOnce(null);

    const res = await request(app).get("/api/products/missing-dish");

    expect(res.status).toBe(404);
  });

  it("POST /api/products/:slug/validate-selection calculates authoritative pricing and ignores tampered client totals", async () => {
    mockPrisma.product.findFirst.mockResolvedValueOnce(sampleDetailProduct());

    const res = await request(app)
      .post("/api/products/ghee-roasted-makhana/validate-selection")
      .send({
        variantId: "var_100g",
        addonIds: ["addon_periperi", "addon_jar", "addon_periperi"], // includes duplicate ID
        quantity: 3,
        // Attempt to tamper with client-submitted totals:
        unitPrice: 1,
        addonsTotal: 0,
        totalPrice: 3,
      });

    expect(res.status).toBe(200);
    expect(res.body.valid).toBe(true);
    expect(res.body.selectedVariant.id).toBe("var_100g");
    expect(res.body.selectedAddons).toHaveLength(2);
    expect(res.body.quantity).toBe(3);
    // 100g variant: price 279, discounted 239; add-ons: 15 + 40 = 55
    // unitOriginal = 279 + 55 = 334, unitPrice = 239 + 55 = 294, unitSavings = 40
    // totalOriginal = 1002, totalPrice = 882, totalSavings = 120
    expect(res.body.pricing).toEqual({
      variantOriginalPrice: 279,
      variantPrice: 239,
      addonsTotal: 55,
      unitOriginalPrice: 334,
      unitPrice: 294,
      unitSavings: 40,
      totalOriginalPrice: 1002,
      totalPrice: 882,
      totalSavings: 120,
      currency: "INR",
    });
  });

  it("POST /api/products/:slug/validate-selection supports base product pricing without variants", async () => {
    mockPrisma.product.findFirst.mockResolvedValueOnce(
      sampleDetailProduct({
        basePrice: 220,
        discountedPrice: 190,
        variants: [],
        addons: [],
      })
    );

    const res = await request(app)
      .post("/api/products/ghee-roasted-makhana/validate-selection")
      .send({
        quantity: 2,
      });

    expect(res.status).toBe(200);
    expect(res.body.selectedVariant).toBeNull();
    expect(res.body.pricing.totalOriginalPrice).toBe(440);
    expect(res.body.pricing.totalPrice).toBe(380);
    expect(res.body.pricing.totalSavings).toBe(60);
  });

  it("POST /api/products/:slug/validate-selection rejects unavailable variants with 409", async () => {
    mockPrisma.product.findFirst.mockResolvedValueOnce(sampleDetailProduct());

    const res = await request(app)
      .post("/api/products/ghee-roasted-makhana/validate-selection")
      .send({
        variantId: "var_250g_oos",
        quantity: 1,
      });

    expect(res.status).toBe(409);
    expect(res.body.error).toContain("unavailable");
  });

  it("POST /api/products/:slug/validate-selection rejects foreign variant IDs with 400", async () => {
    mockPrisma.product.findFirst.mockResolvedValueOnce(sampleDetailProduct());

    const res = await request(app)
      .post("/api/products/ghee-roasted-makhana/validate-selection")
      .send({
        variantId: "var_other_product",
        quantity: 1,
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain("does not belong");
  });

  it("POST /api/products/:slug/validate-selection rejects unavailable add-ons with 409", async () => {
    mockPrisma.product.findFirst.mockResolvedValueOnce(sampleDetailProduct());

    const res = await request(app)
      .post("/api/products/ghee-roasted-makhana/validate-selection")
      .send({
        variantId: "var_50g",
        addonIds: ["addon_unavail"],
        quantity: 1,
      });

    expect(res.status).toBe(409);
    expect(res.body.error).toContain("unavailable");
  });

  it("POST /api/products/:slug/validate-selection rejects foreign add-on IDs with 400", async () => {
    mockPrisma.product.findFirst.mockResolvedValueOnce(sampleDetailProduct());

    const res = await request(app)
      .post("/api/products/ghee-roasted-makhana/validate-selection")
      .send({
        variantId: "var_50g",
        addonIds: ["addon_does_not_exist"],
        quantity: 1,
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain("do not belong");
  });

  it("POST /api/products/:slug/validate-selection rejects unavailable products with 409", async () => {
    mockPrisma.product.findFirst.mockResolvedValueOnce(sampleDetailProduct({ isAvailable: false }));

    const res = await request(app)
      .post("/api/products/ghee-roasted-makhana/validate-selection")
      .send({
        quantity: 1,
      });

    expect(res.status).toBe(409);
  });

  it("POST /api/products/:slug/validate-selection rejects out-of-range quantities with 400", async () => {
    const resZero = await request(app)
      .post("/api/products/ghee-roasted-makhana/validate-selection")
      .send({ quantity: 0 });
    expect(resZero.status).toBe(400);

    const resTooHigh = await request(app)
      .post("/api/products/ghee-roasted-makhana/validate-selection")
      .send({ quantity: 25 });
    expect(resTooHigh.status).toBe(400);
  });
});
