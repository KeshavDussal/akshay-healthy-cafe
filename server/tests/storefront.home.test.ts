import request from "supertest";
import { describe, expect, it, vi } from "vitest";

const mockPrisma = vi.hoisted(() => ({
  deliveryConfig: { findUnique: vi.fn() },
  offerBanner: { findMany: vi.fn() },
  category: { findMany: vi.fn() },
  product: { findMany: vi.fn() },
  customerReview: { findMany: vi.fn() },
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

describe("GET /api/home storefront homepage payload", () => {
  it("returns delivery config, offers, categories, specials, bestsellers, and reviews", async () => {
    mockPrisma.deliveryConfig.findUnique.mockResolvedValueOnce({
      id: "default",
      cafeName: "Akshav Healthy Cafe",
      serviceAreas: ["Indiranagar", "Koramangala"],
      minOrderAmount: 199,
      deliveryFee: 35,
      freeDeliveryThreshold: 499,
      operatingHours: "7:30 AM – 10:30 PM Daily",
      estimatedDeliveryMins: "30–40 mins",
      whatsappNumber: "+91 79724 13759",
      isAcceptingOrders: true,
    });
    mockPrisma.offerBanner.findMany.mockResolvedValueOnce([
      {
        id: "off_1",
        code: "AKSHAV15",
        title: "15% Off First Order",
        subtitle: "Above ₹299",
        discountLabel: "15% OFF",
      },
    ]);
    mockPrisma.category.findMany.mockResolvedValueOnce([
      {
        id: "cat_1",
        name: "Healthy Breakfast",
        slug: "healthy-breakfast",
        description: "Sourdough toasts",
        imageUrl: "/images/hero-cafe.jpg",
        _count: { products: 1 },
      },
    ]);
    mockPrisma.product.findMany
      .mockResolvedValueOnce([{ id: "prod_1", name: "Avocado Toast", slug: "avocado-toast" }])
      .mockResolvedValueOnce([{ id: "prod_1", name: "Avocado Toast", slug: "avocado-toast" }]);
    mockPrisma.customerReview.findMany.mockResolvedValueOnce([
      {
        id: "rev_1",
        customerName: "Priya Nair",
        location: "Indiranagar",
        rating: 5,
        comment: "Fresh and delicious.",
        productOrdered: "Avocado Toast",
      },
    ]);

    const app = createApp();
    const res = await request(app).get("/api/home");

    expect(res.status).toBe(200);
    expect(res.body.deliveryConfig.cafeName).toBe("Akshav Healthy Cafe");
    expect(res.body.offers).toHaveLength(1);
    expect(res.body.categories[0].productCount).toBe(1);
    expect(res.body.todaysSpecials).toHaveLength(1);
    expect(res.body.bestsellers).toHaveLength(1);
    expect(res.body.reviews).toHaveLength(1);
  });

  it("serves dynamic XML sitemap with active categories and products", async () => {
    mockPrisma.category.findMany.mockResolvedValueOnce([
      { slug: "healthy-breakfast", updatedAt: new Date("2026-12-10T00:00:00.000Z") },
    ]);
    mockPrisma.product.findMany.mockResolvedValueOnce([
      { slug: "smashed-avocado-toast", updatedAt: new Date("2026-12-12T00:00:00.000Z") },
    ]);

    const app = createApp();
    const res = await request(app).get("/api/sitemap.xml");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("application/xml");
    expect(res.text).toContain("<urlset");
    expect(res.text).toContain("https://akshavhealthycafe.com/menu?category=healthy-breakfast");
    expect(res.text).toContain("https://akshavhealthycafe.com/products/smashed-avocado-toast");
  });
});
