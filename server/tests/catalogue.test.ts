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

function sampleProduct(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "prod_1",
    name: "Smashed Avocado Multigrain Toast",
    slug: "avocado-toast",
    description: "Creamy Hass avocado on sourdough.",
    ingredients: ["Avocado", "Sourdough"],
    dietType: DietType.VEG,
    imageUrl: "/images/hero-cafe.jpg",
    basePrice: 249,
    discountedPrice: 219,
    isActive: true,
    isAvailable: true,
    isTodaysSpecial: true,
    isBestseller: true,
    popularityScore: 98,
    dailyStockLimit: 25,
    prepTimeMins: 12,
    calories: 320,
    proteinGrams: 11,
    category: {
      id: "cat_1",
      name: "Healthy Breakfast",
      slug: "healthy-breakfast",
      description: "Morning nutrition",
      sortOrder: 1,
    },
    variants: [
      { id: "var_1", label: "2 pieces", price: 249, discountedPrice: 219, isDefault: true },
    ],
    addons: [],
    ...overrides,
  };
}

describe("Customer Product Catalogue endpoints", () => {
  const app = createApp();

  it("GET /api/products enforces active/available filtering and returns paginated metadata", async () => {
    mockPrisma.product.count.mockResolvedValueOnce(7);
    mockPrisma.product.findMany.mockResolvedValueOnce([
      sampleProduct({ id: "prod_1" }),
      sampleProduct({ id: "prod_2", name: "Ghee Roasted Makhana", slug: "ghee-roasted-makhana" }),
    ]);

    const res = await request(app).get("/api/products?page=2&limit=2&sort=popular");

    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(2);
    expect(res.body.pagination).toEqual({
      page: 2,
      limit: 2,
      totalItems: 7,
      totalPages: 4,
    });
    expect(mockPrisma.product.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          isActive: true,
          isAvailable: true,
          category: { isActive: true },
        }),
        skip: 2,
        take: 2,
      })
    );
  });

  it("applies category, diet, and search filters cleanly", async () => {
    mockPrisma.product.count.mockResolvedValueOnce(1);
    mockPrisma.product.findMany.mockResolvedValueOnce([
      sampleProduct({
        id: "prod_chicken",
        name: "Herb-Grilled Chicken Sourdough Pizza",
        dietType: DietType.NON_VEG,
      }),
    ]);

    const res = await request(app).get(
      "/api/products?category=healthy-pizza&diet=NON_VEG&search=chicken"
    );

    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(mockPrisma.product.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          isActive: true,
          isAvailable: true,
          dietType: DietType.NON_VEG,
          category: { slug: "healthy-pizza", isActive: true },
        }),
      })
    );
  });

  it("sorts accurately by effective discounted price ascending and descending", async () => {
    const low = sampleProduct({
      id: "prod_low",
      name: "Makhana",
      basePrice: 149,
      discountedPrice: 129,
      variants: [{ id: "v1", label: "50g", price: 149, discountedPrice: 129, isDefault: true }],
    });
    const high = sampleProduct({
      id: "prod_high",
      name: "Chicken Pizza",
      basePrice: 389,
      discountedPrice: 349,
      variants: [
        { id: "v2", label: "4 pieces", price: 389, discountedPrice: 349, isDefault: true },
      ],
    });
    const mid = sampleProduct({
      id: "prod_mid",
      name: "Avocado Toast",
      basePrice: 249,
      discountedPrice: 219,
      variants: [
        { id: "v3", label: "2 pieces", price: 249, discountedPrice: 219, isDefault: true },
      ],
    });

    mockPrisma.product.findMany.mockResolvedValueOnce([high, low, mid]);
    const ascRes = await request(app).get("/api/products?sort=price_asc&limit=10");
    expect(ascRes.status).toBe(200);
    expect(ascRes.body.items.map((p: { id: string }) => p.id)).toEqual([
      "prod_low",
      "prod_mid",
      "prod_high",
    ]);

    mockPrisma.product.findMany.mockResolvedValueOnce([low, mid, high]);
    const descRes = await request(app).get("/api/products?sort=price_desc&limit=10");
    expect(descRes.status).toBe(200);
    expect(descRes.body.items.map((p: { id: string }) => p.id)).toEqual([
      "prod_high",
      "prod_mid",
      "prod_low",
    ]);
  });

  it("GET /api/products/:slug returns 404 for inactive or unavailable products", async () => {
    mockPrisma.product.findFirst.mockResolvedValueOnce(null);

    const res = await request(app).get("/api/products/hidden-dish");
    expect(res.status).toBe(404);
    expect(mockPrisma.product.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          slug: "hidden-dish",
          isActive: true,
          isAvailable: true,
          category: { isActive: true },
        },
      })
    );
  });
});
