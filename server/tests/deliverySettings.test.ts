import { DietType, RoleCode } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAuthCookieName, signAuthToken } from "../src/lib/jwt.js";
import { PERMISSIONS } from "../src/lib/permissions.js";

const mockPrisma = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
  },
  deliveryConfig: {
    findUnique: vi.fn(),
    upsert: vi.fn(),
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
import {
  DEFAULT_DELIVERY_SLOTS,
  getAllowedDeliveryDates,
  normalizeDeliveryConfig,
} from "../src/lib/deliverySettings.js";

const COOKIE_NAME = getAuthCookieName();

function makeUser(options: { id: string; role: RoleCode; permissions: string[] }) {
  return {
    id: options.id,
    email: `${options.id}@akshavcafe.com`,
    fullName: options.role === RoleCode.ADMIN ? "Owner Admin" : "Priya Nair",
    phone: "9876543210",
    passwordHash: "hashed",
    tokenVersion: 0,
    isBlocked: false,
    role: {
      id: `role_${options.role}`,
      code: options.role,
      name: options.role,
      isActive: true,
      permissions: options.permissions.map((key) => ({
        permission: { id: `perm_${key}`, key },
      })),
    },
  };
}

function makeSampleCart() {
  return {
    id: "cart_1",
    userId: "cust_1",
    items: [
      {
        id: "ci_1",
        productId: "prod_1",
        variantId: "var_1",
        addonIds: [],
        configSignature: "var_1::",
        quantity: 1,
        snapshotUnitPrice: 249,
        product: {
          id: "prod_1",
          name: "Avocado Toast",
          slug: "avocado-toast",
          imageUrl: "/images/hero-cafe.jpg",
          dietType: DietType.VEG,
          basePrice: 249,
          discountedPrice: 249,
          isActive: true,
          isAvailable: true,
          prepTimeMins: 12,
          category: { name: "Breakfast", slug: "breakfast", isActive: true },
          variants: [
            {
              id: "var_1",
              label: "2 pieces",
              price: 249,
              discountedPrice: 249,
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

describe("Owner Delivery Settings & Checkout Eligibility", () => {
  const app = createApp();
  const baseConfig = normalizeDeliveryConfig(null);
  const dates = getAllowedDeliveryDates(new Date(), baseConfig.operatingDays);
  const todayDate = dates[0].date;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
    mockPrisma.customerProfile.findUnique.mockResolvedValue(null);
    mockPrisma.checkoutSession.findUnique.mockResolvedValue(null);
    mockPrisma.deliveryConfig.findUnique.mockResolvedValue(baseConfig);
  });

  function cookieFor(userId: string, role: RoleCode) {
    const { token } = signAuthToken({ userId, role, tokenVersion: 0 });
    return `${COOKIE_NAME}=${token}`;
  }

  describe("Admin Delivery Settings APIs (/api/admin/delivery-settings)", () => {
    it("blocks unauthenticated users, customers, and admins lacking delivery:manage", async () => {
      const unauth = await request(app).get("/api/admin/delivery-settings");
      expect(unauth.status).toBe(401);

      mockPrisma.user.findUnique.mockResolvedValueOnce(
        makeUser({ id: "cust_1", role: RoleCode.CUSTOMER, permissions: [PERMISSIONS.MENU_READ] })
      );
      const customerRes = await request(app)
        .get("/api/admin/delivery-settings")
        .set("Cookie", [cookieFor("cust_1", RoleCode.CUSTOMER)]);
      expect(customerRes.status).toBe(403);

      mockPrisma.user.findUnique.mockResolvedValueOnce(
        makeUser({
          id: "admin_limited",
          role: RoleCode.ADMIN,
          permissions: [PERMISSIONS.ADMIN_ACCESS],
        })
      );
      const noPermRes = await request(app)
        .get("/api/admin/delivery-settings")
        .set("Cookie", [cookieFor("admin_limited", RoleCode.ADMIN)]);
      expect(noPermRes.status).toBe(403);
    });

    it("allows authorized ADMIN to read and update delivery settings", async () => {
      const adminUser = makeUser({
        id: "admin_1",
        role: RoleCode.ADMIN,
        permissions: [PERMISSIONS.ADMIN_ACCESS, PERMISSIONS.DELIVERY_MANAGE],
      });
      mockPrisma.user.findUnique.mockResolvedValue(adminUser);

      const getRes = await request(app)
        .get("/api/admin/delivery-settings")
        .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)]);
      expect(getRes.status).toBe(200);
      expect(getRes.body.settings.servicePincodes).toContain("560038");

      const updatedPayload = {
        ...baseConfig,
        isDeliveryEnabled: true,
        isPickupEnabled: true,
        pickupAddress: "12th Main, Indiranagar",
        serviceAreas: ["Indiranagar", "Koramangala"],
        servicePincodes: ["560038", "560034"],
        minOrderAmount: 249,
        deliveryFee: 45,
        freeDeliveryThreshold: 599,
        operatingDays: ["MON", "TUE", "WED", "THU", "FRI"],
        operatingHours: "8:00 AM – 9:00 PM",
        deliverySlots: DEFAULT_DELIVERY_SLOTS,
        isAcceptingOrders: true,
      };
      mockPrisma.deliveryConfig.upsert.mockResolvedValueOnce(updatedPayload);

      const putRes = await request(app)
        .put("/api/admin/delivery-settings")
        .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)])
        .send(updatedPayload);

      expect(putRes.status).toBe(200);
      expect(putRes.body.settings.minOrderAmount).toBe(249);
      expect(putRes.body.settings.servicePincodes).toEqual(["560038", "560034"]);
    });

    it("validates invalid PIN codes and missing pickup address when pickup is enabled", async () => {
      mockPrisma.user.findUnique.mockResolvedValue(
        makeUser({
          id: "admin_1",
          role: RoleCode.ADMIN,
          permissions: [PERMISSIONS.ADMIN_ACCESS, PERMISSIONS.DELIVERY_MANAGE],
        })
      );

      const invalidPinRes = await request(app)
        .put("/api/admin/delivery-settings")
        .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)])
        .send({
          ...baseConfig,
          servicePincodes: ["0123"],
          isPickupEnabled: true,
          pickupAddress: "",
        });

      expect(invalidPinRes.status).toBe(400);
      expect(invalidPinRes.body.error).toBe("Validation failed");
    });

    it("toggles temporary order closure with closureReason", async () => {
      mockPrisma.user.findUnique.mockResolvedValue(
        makeUser({
          id: "admin_1",
          role: RoleCode.ADMIN,
          permissions: [PERMISSIONS.ADMIN_ACCESS, PERMISSIONS.DELIVERY_MANAGE],
        })
      );
      mockPrisma.deliveryConfig.upsert.mockResolvedValueOnce({
        ...baseConfig,
        isAcceptingOrders: false,
        closureReason: "Kitchen sold out for today's batch",
      });

      const res = await request(app)
        .patch("/api/admin/delivery-settings/toggle-orders")
        .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)])
        .send({
          isAcceptingOrders: false,
          closureReason: "Kitchen sold out for today's batch",
        });

      expect(res.status).toBe(200);
      expect(res.body.settings.isAcceptingOrders).toBe(false);
      expect(res.body.settings.closureReason).toBe("Kitchen sold out for today's batch");
    });
  });

  describe("Checkout enforcement of DeliveryConfig settings", () => {
    it("marks unserviceable address PIN codes and rejects delivery outside configured PIN codes", async () => {
      mockPrisma.user.findUnique.mockResolvedValue(
        makeUser({ id: "cust_1", role: RoleCode.CUSTOMER, permissions: [PERMISSIONS.MENU_READ] })
      );
      mockPrisma.deliveryConfig.findUnique.mockResolvedValue({
        ...baseConfig,
        servicePincodes: ["560038", "560034"],
      });
      mockPrisma.cart.findUnique.mockResolvedValue(makeSampleCart());

      const outsideAddress = {
        id: "addr_far",
        userId: "cust_1",
        label: "Far Home",
        recipientName: "Priya",
        contactPhone: "9876543210",
        addressLine1: "Outer Ring Road, Electronic City",
        city: "Bengaluru",
        state: "Karnataka",
        pincode: "560100",
        isDefault: true,
      };
      mockPrisma.address.findMany.mockResolvedValueOnce([outsideAddress]);
      mockPrisma.address.findUnique.mockResolvedValueOnce(outsideAddress);

      const summaryRes = await request(app)
        .get("/api/checkout/summary")
        .set("Cookie", [cookieFor("cust_1", RoleCode.CUSTOMER)]);
      expect(summaryRes.status).toBe(200);
      expect(summaryRes.body.addresses[0].isServiceable).toBe(false);
      expect(summaryRes.body.addresses[0].serviceabilityReason).toMatch(/560100/);

      const submitRes = await request(app)
        .post("/api/checkout/session")
        .set("Cookie", [cookieFor("cust_1", RoleCode.CUSTOMER)])
        .send({
          fulfillmentType: "DELIVERY",
          addressId: "addr_far",
          deliveryDate: todayDate,
          deliverySlot: "ASAP",
        });
      expect(submitRes.status).toBe(400);
      expect(submitRes.body.error).toMatch(/560100/);
    });

    it("enforces operating days and disabled time slots", async () => {
      mockPrisma.user.findUnique.mockResolvedValue(
        makeUser({ id: "cust_1", role: RoleCode.CUSTOMER, permissions: [PERMISSIONS.MENU_READ] })
      );

      // Remove today's weekday from operatingDays
      const closedTodayDays = baseConfig.operatingDays.filter((d) => d !== dates[0].dayCode);
      const tomorrowSlotOnlyConfig = {
        ...baseConfig,
        operatingDays: closedTodayDays,
        deliverySlots: DEFAULT_DELIVERY_SLOTS.map((s) =>
          s.id === "MORNING_08_10" ? { ...s, isActive: false } : s
        ),
      };
      mockPrisma.deliveryConfig.findUnique.mockResolvedValue(tomorrowSlotOnlyConfig);
      mockPrisma.cart.findUnique.mockResolvedValue(makeSampleCart());

      const closedDayRes = await request(app)
        .post("/api/checkout/session")
        .set("Cookie", [cookieFor("cust_1", RoleCode.CUSTOMER)])
        .send({
          fulfillmentType: "PICKUP",
          deliveryDate: todayDate,
          deliverySlot: "LUNCH_12_14",
        });
      expect(closedDayRes.status).toBe(400);
      expect(closedDayRes.body.error).toMatch(/closed/i);

      const inactiveSlotRes = await request(app)
        .post("/api/checkout/session")
        .set("Cookie", [cookieFor("cust_1", RoleCode.CUSTOMER)])
        .send({
          fulfillmentType: "PICKUP",
          deliveryDate: dates[1].date,
          deliverySlot: "MORNING_08_10",
        });
      expect(inactiveSlotRes.status).toBe(400);
      expect(inactiveSlotRes.body.error).toMatch(/disabled|invalid/i);
    });

    it("allows PICKUP with ₹0 delivery fee when DELIVERY is disabled by owner", async () => {
      mockPrisma.user.findUnique.mockResolvedValue(
        makeUser({ id: "cust_1", role: RoleCode.CUSTOMER, permissions: [PERMISSIONS.MENU_READ] })
      );
      mockPrisma.deliveryConfig.findUnique.mockResolvedValue({
        ...baseConfig,
        isDeliveryEnabled: false,
        isPickupEnabled: true,
        pickupAddress: "Akshav Kitchen, Indiranagar",
      });
      mockPrisma.cart.findUnique.mockResolvedValue(makeSampleCart()); // ₹249 subtotal
      mockPrisma.checkoutSession.upsert.mockResolvedValueOnce({
        id: "chk_pickup_1",
        fulfillmentType: "PICKUP",
        subtotal: 249,
        deliveryFee: 0,
        payableTotal: 249,
      });

      const deliveryAttempt = await request(app)
        .post("/api/checkout/session")
        .set("Cookie", [cookieFor("cust_1", RoleCode.CUSTOMER)])
        .send({
          fulfillmentType: "DELIVERY",
          addressId: "addr_1",
          deliveryDate: todayDate,
          deliverySlot: "ASAP",
        });
      expect(deliveryAttempt.status).toBe(409);

      const pickupSuccess = await request(app)
        .post("/api/checkout/session")
        .set("Cookie", [cookieFor("cust_1", RoleCode.CUSTOMER)])
        .send({
          fulfillmentType: "PICKUP",
          deliveryDate: todayDate,
          deliverySlot: "ASAP",
        });
      expect(pickupSuccess.status).toBe(200);
      expect(pickupSuccess.body.fulfillmentType).toBe("PICKUP");
      expect(pickupSuccess.body.pricing.deliveryFee).toBe(0);
      expect(pickupSuccess.body.pricing.payableTotal).toBe(249);
    });
  });
});
