import { DietType, RoleCode } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAuthCookieName, signAuthToken } from "../src/lib/jwt.js";
import { PERMISSIONS } from "../src/lib/permissions.js";

const mockPrisma = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
  },
  cart: {
    findUnique: vi.fn(),
  },
  address: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
  },
  customerProfile: {
    findUnique: vi.fn(),
  },
  deliveryConfig: {
    findUnique: vi.fn(),
  },
  checkoutSession: {
    findUnique: vi.fn(),
    upsert: vi.fn(),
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
import { getAllowedDeliveryDates } from "../src/routes/checkout.js";

const COOKIE_NAME = getAuthCookieName();

function makeAuthCustomer(id = "cust_1", role: RoleCode = RoleCode.CUSTOMER) {
  return {
    id,
    email: "priya@example.com",
    fullName: "Priya Nair",
    phone: "9876543210",
    passwordHash: "hashed",
    tokenVersion: 0,
    isBlocked: false,
    role: {
      id: `role_${role}`,
      code: role,
      name: role,
      isActive: true,
      permissions: [{ permission: { id: "perm_1", key: PERMISSIONS.MENU_READ } }],
    },
  };
}

function makeDeliveryConfig(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "default",
    cafeName: "Akshav Healthy Cafe",
    tagline: "Zero-maida nourishment",
    serviceAreas: ["Indiranagar", "Koramangala"],
    minOrderAmount: 199,
    deliveryFee: 35,
    freeDeliveryThreshold: 499,
    operatingHours: "7:30 AM – 10:30 PM Daily",
    estimatedDeliveryMins: "30–40 mins",
    whatsappNumber: "+917972413759",
    isAcceptingOrders: true,
    ...overrides,
  };
}

function makeCart(subtotalItemPrice = 219, quantity = 1, isAvailable = true) {
  return {
    id: "cart_1",
    userId: "cust_1",
    items: [
      {
        id: "ci_1",
        productId: "prod_avocado",
        variantId: "var_2pc",
        addonIds: [],
        configSignature: "var_2pc::",
        quantity,
        snapshotUnitPrice: subtotalItemPrice,
        product: {
          id: "prod_avocado",
          name: "Smashed Avocado Toast",
          slug: "avocado-toast",
          imageUrl: "/images/hero-cafe.jpg",
          dietType: DietType.VEG,
          basePrice: subtotalItemPrice,
          discountedPrice: subtotalItemPrice,
          isActive: true,
          isAvailable,
          prepTimeMins: 12,
          category: { name: "Healthy Breakfast", slug: "healthy-breakfast", isActive: true },
          variants: [
            {
              id: "var_2pc",
              label: "2 pieces",
              price: subtotalItemPrice + 30,
              discountedPrice: subtotalItemPrice,
              isDefault: true,
              isAvailable: true,
            },
          ],
          addons: [],
        },
      },
    ],
  };
}

function makeAddress(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "addr_home",
    userId: "cust_1",
    label: "Home",
    recipientName: "Priya Nair",
    contactPhone: "9876543210",
    addressLine1: "Flat 302, Greenleaf Residency",
    addressLine2: "Indiranagar",
    landmark: "Near BDA Complex",
    city: "Bengaluru",
    state: "Karnataka",
    pincode: "560038",
    deliveryNotes: null,
    isDefault: true,
    ...overrides,
  };
}

describe("Checkout Validation & Pricing API", () => {
  const app = createApp();
  const allowedDates = getAllowedDeliveryDates();
  const todayDate = allowedDates[0].date;
  const tomorrowDate = allowedDates[1].date;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
    mockPrisma.customerProfile.findUnique.mockResolvedValue({ deliveryInstructions: "Ring once" });
    mockPrisma.checkoutSession.findUnique.mockResolvedValue(null);
    mockPrisma.deliveryConfig.findUnique.mockResolvedValue(makeDeliveryConfig());
  });

  function authCookie(userId = "cust_1", role: RoleCode = RoleCode.CUSTOMER) {
    const { token } = signAuthToken({ userId, role, tokenVersion: 0 });
    return `${COOKIE_NAME}=${token}`;
  }

  describe("GET /api/checkout/summary", () => {
    it("enforces authentication and blocks unauthorized roles", async () => {
      const unauth = await request(app).get("/api/checkout/summary");
      expect(unauth.status).toBe(401);

      mockPrisma.user.findUnique.mockResolvedValueOnce(
        makeAuthCustomer("staff_1", RoleCode.KITCHEN_STAFF)
      );
      const forbidden = await request(app)
        .get("/api/checkout/summary")
        .set("Cookie", [authCookie("staff_1", RoleCode.KITCHEN_STAFF)]);
      expect(forbidden.status).toBe(403);
    });

    it("calculates delivery charges, minimum order requirement, and free delivery threshold", async () => {
      mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthCustomer());
      mockPrisma.cart.findUnique.mockResolvedValueOnce(makeCart(219, 1)); // ₹219: >= 199 min, < 499 free delivery
      mockPrisma.address.findMany.mockResolvedValueOnce([makeAddress()]);

      const res = await request(app).get("/api/checkout/summary").set("Cookie", [authCookie()]);

      expect(res.status).toBe(200);
      expect(res.body.pricing).toMatchObject({
        subtotal: 219,
        minOrderAmount: 199,
        meetsMinOrder: true,
        deliveryFee: 35,
        isFreeDelivery: false,
        amountToFreeDelivery: 280,
        payableTotal: 254,
      });
      expect(res.body.canPlaceOrder).toBe(true);
      expect(res.body.blockers).toEqual([]);
    });

    it("applies zero delivery fee when subtotal meets freeDeliveryThreshold", async () => {
      mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthCustomer());
      mockPrisma.cart.findUnique.mockResolvedValueOnce(makeCart(260, 2)); // ₹520 >= ₹499
      mockPrisma.address.findMany.mockResolvedValueOnce([makeAddress()]);

      const res = await request(app).get("/api/checkout/summary").set("Cookie", [authCookie()]);

      expect(res.status).toBe(200);
      expect(res.body.pricing).toMatchObject({
        subtotal: 520,
        deliveryFee: 0,
        isFreeDelivery: true,
        payableTotal: 520,
      });
    });
  });

  describe("POST /api/checkout/session", () => {
    it("rejects checkout below minimum order amount", async () => {
      mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthCustomer());
      mockPrisma.cart.findUnique.mockResolvedValueOnce(makeCart(129, 1)); // ₹129 < ₹199
      mockPrisma.address.findUnique.mockResolvedValueOnce(makeAddress());

      const res = await request(app)
        .post("/api/checkout/session")
        .set("Cookie", [authCookie()])
        .send({
          addressId: "addr_home",
          deliveryDate: todayDate,
          deliverySlot: "ASAP",
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/minimum order amount is ₹199/i);
    });

    it("rejects empty carts and carts containing unavailable items", async () => {
      mockPrisma.user.findUnique.mockResolvedValue(makeAuthCustomer());
      mockPrisma.address.findUnique.mockResolvedValue(makeAddress());

      mockPrisma.cart.findUnique.mockResolvedValueOnce({
        id: "cart_1",
        userId: "cust_1",
        items: [],
      });
      const emptyRes = await request(app)
        .post("/api/checkout/session")
        .set("Cookie", [authCookie()])
        .send({ addressId: "addr_home", deliveryDate: todayDate, deliverySlot: "ASAP" });
      expect(emptyRes.status).toBe(400);

      mockPrisma.cart.findUnique.mockResolvedValueOnce(makeCart(249, 1, false));
      const unavailRes = await request(app)
        .post("/api/checkout/session")
        .set("Cookie", [authCookie()])
        .send({ addressId: "addr_home", deliveryDate: todayDate, deliverySlot: "ASAP" });
      expect(unavailRes.status).toBe(409);
    });

    it("rejects ASAP delivery slot on future delivery dates", async () => {
      mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthCustomer());

      const res = await request(app)
        .post("/api/checkout/session")
        .set("Cookie", [authCookie()])
        .send({
          addressId: "addr_home",
          deliveryDate: tomorrowDate,
          deliverySlot: "ASAP",
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/today's date/i);
    });

    it("forbids selecting another customer's delivery address", async () => {
      mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthCustomer("cust_1"));
      mockPrisma.cart.findUnique.mockResolvedValueOnce(makeCart(250, 1));
      mockPrisma.address.findUnique.mockResolvedValueOnce(
        makeAddress({ id: "addr_other", userId: "cust_other" })
      );

      const res = await request(app)
        .post("/api/checkout/session")
        .set("Cookie", [authCookie("cust_1")])
        .send({
          addressId: "addr_other",
          deliveryDate: todayDate,
          deliverySlot: "LUNCH_12_14",
        });

      expect(res.status).toBe(403);
    });

    it("rejects checkout when kitchen orders are paused", async () => {
      mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthCustomer());
      mockPrisma.deliveryConfig.findUnique.mockResolvedValueOnce(
        makeDeliveryConfig({ isAcceptingOrders: false })
      );
      mockPrisma.cart.findUnique.mockResolvedValueOnce(makeCart(250, 1));
      mockPrisma.address.findUnique.mockResolvedValueOnce(makeAddress());

      const res = await request(app)
        .post("/api/checkout/session")
        .set("Cookie", [authCookie()])
        .send({
          addressId: "addr_home",
          deliveryDate: todayDate,
          deliverySlot: "ASAP",
        });

      expect(res.status).toBe(409);
    });

    it("persists validated checkout draft with server-computed payableTotal without creating a confirmed order", async () => {
      mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthCustomer());
      mockPrisma.cart.findUnique.mockResolvedValueOnce(makeCart(219, 2)); // ₹438 + ₹35 fee = ₹473
      mockPrisma.address.findUnique.mockResolvedValueOnce(makeAddress());
      mockPrisma.checkoutSession.upsert.mockResolvedValueOnce({
        id: "chk_draft_1",
        userId: "cust_1",
        addressId: "addr_home",
        deliveryDate: tomorrowDate,
        deliverySlot: "DINNER_19_21",
        deliveryInstructions: "Leave at security desk",
        subtotal: 438,
        deliveryFee: 35,
        payableTotal: 473,
      });

      const res = await request(app)
        .post("/api/checkout/session")
        .set("Cookie", [authCookie()])
        .send({
          addressId: "addr_home",
          deliveryDate: tomorrowDate,
          deliverySlot: "DINNER_19_21",
          deliveryInstructions: "  Leave at security desk  ",
          // Tampered client totals must be ignored:
          subtotal: 1,
          deliveryFee: 0,
          payableTotal: 1,
        });

      expect(res.status).toBe(200);
      expect(res.body.readyForOrderPlacement).toBe(true);
      expect(res.body.draftId).toBe("chk_draft_1");
      expect(res.body.pricing.subtotal).toBe(438);
      expect(res.body.pricing.deliveryFee).toBe(35);
      expect(res.body.pricing.payableTotal).toBe(473);
      expect(mockPrisma.checkoutSession.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({
            subtotal: 438,
            deliveryFee: 35,
            payableTotal: 473,
          }),
        })
      );
    });
  });
});
