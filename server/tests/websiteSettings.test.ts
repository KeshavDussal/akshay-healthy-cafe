import { RoleCode } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAuthCookieName, signAuthToken } from "../src/lib/jwt.js";
import { PERMISSIONS } from "../src/lib/permissions.js";

const mockPrisma = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  revokedToken: { findUnique: vi.fn() },
  websiteSettings: {
    findUnique: vi.fn(),
    upsert: vi.fn(),
  },
  deliveryConfig: {
    findUnique: vi.fn(),
    upsert: vi.fn(),
  },
  offerBanner: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  $transaction: vi.fn(),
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

function makeAuthUser(id: string, role: RoleCode, permissions: string[]) {
  return {
    id,
    email: `${id}@akshav.test`,
    fullName: role === RoleCode.ADMIN ? "Owner Admin" : "Customer",
    phone: "9876543210",
    roleId: `role-${role.toLowerCase()}`,
    isActive: true,
    isBlocked: false,
    tokenVersion: 0,
    role: {
      code: role,
      isActive: true,
      permissions: permissions.map((key) => ({ permission: { key } })),
    },
  };
}

const SAMPLE_WEBSITE = {
  id: "default",
  cafeName: "Akshav Healthy Cafe",
  brandSubtitle: "Home Cloud Kitchen",
  tagline: "Zero-maida nourishment",
  logoUrl: "https://res.cloudinary.com/demo/image/upload/logo.png",
  faviconUrl: "https://res.cloudinary.com/demo/image/upload/favicon.png",
  heroBadgeText: "Small-Batch Kitchen",
  heroHeadline: "Fresh healthy bowls.",
  heroSubheadline: "Delivered warm every day.",
  contactPhone: "+91 79724 13759",
  contactEmail: "hello@akshavhealthycafe.com",
  contactAddress: "Indiranagar, Bengaluru",
  whatsappNumber: "+91 79724 13759",
  instagramUrl: "https://instagram.com/akshav",
  facebookUrl: null,
  youtubeUrl: null,
  announcementEnabled: true,
  announcementType: "PROMO",
  announcementText: "Sunday special millet bowls live now!",
  announcementLinkLabel: "Order Now",
  announcementLinkUrl: "/menu",
  internalAdminNotes: "PRIVATE OWNER SECRET NOTE — DO NOT EXPOSE TO PUBLIC",
  updatedByAdminId: "admin-super-secret-id",
  updatedAt: new Date("2026-12-07T12:00:00Z"),
};

const SAMPLE_DELIVERY = {
  id: "default",
  cafeName: "Akshav Healthy Cafe",
  tagline: "Zero-maida nourishment",
  isDeliveryEnabled: true,
  isPickupEnabled: true,
  pickupAddress: "Indiranagar",
  serviceAreas: ["Indiranagar", "Koramangala"],
  servicePincodes: ["560038", "560034"],
  minOrderAmount: 199,
  deliveryFee: 35,
  freeDeliveryThreshold: 499,
  operatingDays: ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"],
  operatingHours: "7:30 AM – 10:30 PM Daily",
  estimatedDeliveryMins: "30–40 mins",
  whatsappNumber: "+91 79724 13759",
  isAcceptingOrders: true,
  closureReason: null,
};

describe("Website Settings System", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
    mockPrisma.$transaction.mockImplementation(
      async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => cb(mockPrisma)
    );
  });

  describe("Public Website Settings Security Projection", () => {
    it("returns customer-facing settings & active banners while hiding admin-only fields", async () => {
      const app = createApp();
      mockPrisma.websiteSettings.findUnique.mockResolvedValueOnce(SAMPLE_WEBSITE);
      mockPrisma.deliveryConfig.findUnique.mockResolvedValueOnce(SAMPLE_DELIVERY);
      mockPrisma.offerBanner.findMany.mockResolvedValueOnce([
        {
          id: "b-1",
          code: "AKSHAV15",
          title: "15% Off First Order",
          subtitle: "Orders above ₹299",
          discountLabel: "15% OFF",
          ctaLabel: "Order Now",
          ctaUrl: "/menu",
          imageUrl: null,
          isActive: true,
          sortOrder: 0,
        },
        {
          id: "b-hidden",
          code: "HIDDEN50",
          title: "Inactive Promo",
          subtitle: "Should not appear publicly",
          discountLabel: "50% OFF",
          isActive: false,
          sortOrder: 1,
        },
      ]);

      const res = await request(app).get("/api/website-settings");

      expect(res.status).toBe(200);
      expect(res.body.settings.cafeName).toBe("Akshav Healthy Cafe");
      expect(res.body.settings.logoUrl).toBe(
        "https://res.cloudinary.com/demo/image/upload/logo.png"
      );
      expect(res.body.settings.announcement).toEqual({
        enabled: true,
        type: "PROMO",
        text: "Sunday special millet bowls live now!",
        linkLabel: "Order Now",
        linkUrl: "/menu",
      });
      expect(res.body.settings.promotionalBanners).toHaveLength(1);
      expect(res.body.settings.promotionalBanners[0].code).toBe("AKSHAV15");

      // Sensitive / admin-only fields must never leak publicly
      expect(res.body.settings.internalAdminNotes).toBeUndefined();
      expect(res.body.settings.updatedByAdminId).toBeUndefined();
      expect(res.body.settings.servicePincodes).toBeUndefined();
      expect(JSON.stringify(res.body)).not.toContain("PRIVATE OWNER SECRET NOTE");
    });
  });

  describe("Admin RBAC, Configuration, Closure & Promotional Banners", () => {
    it("enforces admin role and admin:access permission on /api/admin/website-settings", async () => {
      const app = createApp();

      const unauth = await request(app).get("/api/admin/website-settings");
      expect(unauth.status).toBe(401);

      mockPrisma.user.findUnique.mockResolvedValueOnce(
        makeAuthUser("cust-1", RoleCode.CUSTOMER, [])
      );
      const custRes = await request(app)
        .get("/api/admin/website-settings")
        .set("Cookie", cookieFor("cust-1", RoleCode.CUSTOMER));
      expect(custRes.status).toBe(403);
    });

    it("rejects unsafe javascript: URLs and updates WebsiteSettings + DeliveryConfig atomically", async () => {
      const app = createApp();
      const adminUser = makeAuthUser("admin-1", RoleCode.ADMIN, [PERMISSIONS.ADMIN_ACCESS]);

      const basePayload = {
        cafeName: "Akshav Kitchen",
        brandSubtitle: "Organic Cloud Kitchen",
        tagline: "Fresh meals made to order",
        logoUrl: "https://res.cloudinary.com/demo/image/upload/newlogo.png",
        faviconUrl: null,
        heroBadgeText: "100% Whole Ingredients",
        heroHeadline: "Fresh meals crafted daily.",
        heroSubheadline: "Zero refined flour or sugar in any kitchen batch.",
        contactPhone: "+91 98765 43210",
        contactEmail: "care@akshavhealthycafe.com",
        contactAddress: "HAL 2nd Stage, Indiranagar",
        whatsappNumber: "+91 98765 43210",
        instagramUrl: "https://instagram.com/akshavcafe",
        facebookUrl: null,
        youtubeUrl: null,
        operatingDays: ["MON", "TUE", "WED", "THU", "FRI", "SAT"],
        operatingHours: "8:00 AM – 10:00 PM",
        isDeliveryEnabled: true,
        isPickupEnabled: true,
        estimatedDeliveryMins: "25–35 mins",
        isAcceptingOrders: true,
        closureReason: null,
        announcementEnabled: true,
        announcementType: "INFO",
        announcementText: "Sunday special Millet Pizza back today!",
        announcementLinkLabel: "Order Now",
        announcementLinkUrl: "/menu",
        internalAdminNotes: "Staff rotation verified",
      };

      // Reject unsafe URL protocol
      mockPrisma.user.findUnique.mockResolvedValueOnce(adminUser);
      const badUrlRes = await request(app)
        .put("/api/admin/website-settings")
        .set("Cookie", cookieFor("admin-1", RoleCode.ADMIN))
        .send({ ...basePayload, instagramUrl: "javascript:alert(1)" });
      expect(badUrlRes.status).toBe(400);

      // Valid save syncs both models
      mockPrisma.user.findUnique.mockResolvedValueOnce(adminUser);
      mockPrisma.deliveryConfig.findUnique.mockResolvedValueOnce(SAMPLE_DELIVERY);
      mockPrisma.websiteSettings.upsert.mockResolvedValueOnce({
        ...SAMPLE_WEBSITE,
        ...basePayload,
      });
      mockPrisma.deliveryConfig.upsert.mockResolvedValueOnce({
        ...SAMPLE_DELIVERY,
        cafeName: "Akshav Kitchen",
        operatingHours: "8:00 AM – 10:00 PM",
      });
      mockPrisma.offerBanner.findMany.mockResolvedValueOnce([]);

      const okRes = await request(app)
        .put("/api/admin/website-settings")
        .set("Cookie", cookieFor("admin-1", RoleCode.ADMIN))
        .send(basePayload);

      expect(okRes.status).toBe(200);
      expect(okRes.body.settings.cafeName).toBe("Akshav Kitchen");
      expect(okRes.body.settings.internalAdminNotes).toBe("Staff rotation verified");
    });

    it("enforces closure reason on temporary website closure and manages promo banners", async () => {
      const app = createApp();
      const adminUser = makeAuthUser("admin-1", RoleCode.ADMIN, [PERMISSIONS.ADMIN_ACCESS]);

      // Reject closing website without reason
      mockPrisma.user.findUnique.mockResolvedValueOnce(adminUser);
      const missingReason = await request(app)
        .patch("/api/admin/website-settings/closure")
        .set("Cookie", cookieFor("admin-1", RoleCode.ADMIN))
        .send({ isAcceptingOrders: false, closureReason: "" });
      expect(missingReason.status).toBe(400);

      // Close website with valid reason
      mockPrisma.user.findUnique.mockResolvedValueOnce(adminUser);
      mockPrisma.deliveryConfig.findUnique.mockResolvedValueOnce(SAMPLE_DELIVERY);
      mockPrisma.deliveryConfig.upsert.mockResolvedValueOnce({
        ...SAMPLE_DELIVERY,
        isAcceptingOrders: false,
        closureReason: "Festival holiday — reopening tomorrow at 8 AM.",
      });

      const closedRes = await request(app)
        .patch("/api/admin/website-settings/closure")
        .set("Cookie", cookieFor("admin-1", RoleCode.ADMIN))
        .send({
          isAcceptingOrders: false,
          closureReason: "Festival holiday — reopening tomorrow at 8 AM.",
        });

      expect(closedRes.status).toBe(200);
      expect(closedRes.body.isAcceptingOrders).toBe(false);

      // Create homepage promotional banner
      mockPrisma.user.findUnique.mockResolvedValueOnce(adminUser);
      mockPrisma.offerBanner.findUnique.mockResolvedValueOnce(null);
      mockPrisma.offerBanner.create.mockResolvedValueOnce({
        id: "banner-new",
        code: "WINTER20",
        title: "Winter Warmth Offer",
        subtitle: "Flat 20% off soup & millet bowls",
        discountLabel: "20% OFF",
        ctaLabel: "Explore Bowls",
        ctaUrl: "/menu",
        imageUrl: null,
        isActive: true,
        sortOrder: 0,
      });

      const createRes = await request(app)
        .post("/api/admin/website-settings/banners")
        .set("Cookie", cookieFor("admin-1", RoleCode.ADMIN))
        .send({
          code: "winter20",
          title: "Winter Warmth Offer",
          subtitle: "Flat 20% off soup & millet bowls",
          discountLabel: "20% OFF",
          ctaLabel: "Explore Bowls",
          ctaUrl: "/menu",
        });

      expect(createRes.status).toBe(201);
      expect(createRes.body.banner.code).toBe("WINTER20");
    });
  });
});
