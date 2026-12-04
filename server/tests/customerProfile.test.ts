import { DietType, RoleCode } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAuthCookieName, signAuthToken } from "../src/lib/jwt.js";
import { PERMISSIONS } from "../src/lib/permissions.js";

const mockPrisma = vi.hoisted(() => ({
  user: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  address: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    delete: vi.fn(),
  },
  revokedToken: {
    findUnique: vi.fn(),
    upsert: vi.fn(),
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

const COOKIE_NAME = getAuthCookieName();

function makeAuthCustomer(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "cust_1",
    roleId: "role_customer",
    fullName: "Priya Nair",
    email: "priya@example.com",
    phone: "9876543210",
    passwordHash: "hashed",
    tokenVersion: 0,
    isBlocked: false,
    createdAt: new Date("2026-12-01T10:00:00Z"),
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
    customerProfile: {
      dietPreference: DietType.VEG,
      deliveryInstructions: "Leave at doorstep",
      whatsappOptIn: true,
      updatedAt: new Date("2026-12-02T10:00:00Z"),
    },
    _count: {
      addresses: 2,
    },
    ...overrides,
  };
}

function makeAddress(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "addr_1",
    userId: "cust_1",
    label: "Home",
    recipientName: "Priya Nair",
    contactPhone: "9876543210",
    addressLine1: "Flat 302, Greenleaf Residency, 12th Main",
    addressLine2: "HAL 2nd Stage, Indiranagar",
    landmark: "Near BDA Complex",
    city: "Bengaluru",
    state: "Karnataka",
    pincode: "560038",
    deliveryNotes: "Call upon arrival",
    isDefault: true,
    createdAt: new Date("2026-12-02T10:00:00Z"),
    updatedAt: new Date("2026-12-02T10:00:00Z"),
    ...overrides,
  };
}

describe("Customer Profile & Delivery Addresses", () => {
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

  function customerCookie(userId = "cust_1", role: RoleCode = RoleCode.CUSTOMER) {
    const { token } = signAuthToken({ userId, role, tokenVersion: 0 });
    return `${COOKIE_NAME}=${token}`;
  }

  describe("Profile management (/api/customer/profile)", () => {
    it("rejects unauthenticated requests with 401 and unauthorized roles with 403", async () => {
      const unauth = await request(app).get("/api/customer/profile");
      expect(unauth.status).toBe(401);

      mockPrisma.user.findUnique.mockResolvedValueOnce(
        makeAuthCustomer({
          id: "kitchen_1",
          role: {
            id: "role_kitchen",
            code: RoleCode.KITCHEN_STAFF,
            name: "Kitchen Staff",
            isActive: true,
            permissions: [],
          },
        })
      );

      const wrongRole = await request(app)
        .get("/api/customer/profile")
        .set("Cookie", [customerCookie("kitchen_1", RoleCode.KITCHEN_STAFF)]);
      expect(wrongRole.status).toBe(403);
    });

    it("returns full customer profile including diet preferences and address count", async () => {
      mockPrisma.user.findUnique.mockResolvedValue(makeAuthCustomer());

      const res = await request(app).get("/api/customer/profile").set("Cookie", [customerCookie()]);

      expect(res.status).toBe(200);
      expect(res.body.profile).toMatchObject({
        id: "cust_1",
        fullName: "Priya Nair",
        email: "priya@example.com",
        phone: "9876543210",
        dietPreference: DietType.VEG,
        deliveryInstructions: "Leave at doorstep",
        whatsappOptIn: true,
        addressCount: 2,
      });
    });

    it("updates email, normalized mobile number, and kitchen preferences", async () => {
      mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthCustomer());
      mockPrisma.user.findFirst.mockResolvedValue(null);
      mockPrisma.user.update.mockResolvedValueOnce(
        makeAuthCustomer({
          fullName: "Priya K Nair",
          email: "priya.updated@example.com",
          phone: "9888877777",
          customerProfile: {
            dietPreference: DietType.NON_VEG,
            deliveryInstructions: "Ring once",
            whatsappOptIn: false,
          },
        })
      );

      const res = await request(app)
        .patch("/api/customer/profile")
        .set("Cookie", [customerCookie()])
        .send({
          fullName: "Priya K Nair",
          email: "Priya.Updated@example.com ",
          phone: "+91 98888-77777",
          dietPreference: DietType.NON_VEG,
          deliveryInstructions: "Ring once",
          whatsappOptIn: false,
        });

      expect(res.status).toBe(200);
      expect(res.body.profile).toMatchObject({
        fullName: "Priya K Nair",
        email: "priya.updated@example.com",
        phone: "9888877777",
        dietPreference: DietType.NON_VEG,
        deliveryInstructions: "Ring once",
        whatsappOptIn: false,
      });
    });

    it("rejects duplicate email or duplicate mobile with 409", async () => {
      mockPrisma.user.findUnique.mockResolvedValue(makeAuthCustomer());
      mockPrisma.user.findFirst.mockResolvedValueOnce({ id: "other_user" });

      const emailDup = await request(app)
        .patch("/api/customer/profile")
        .set("Cookie", [customerCookie()])
        .send({ email: "taken@example.com" });

      expect(emailDup.status).toBe(409);
      expect(emailDup.body.error).toMatch(/email/i);

      mockPrisma.user.findFirst.mockResolvedValueOnce({ id: "other_user" });

      const phoneDup = await request(app)
        .patch("/api/customer/profile")
        .set("Cookie", [customerCookie()])
        .send({ phone: "9876500000" });

      expect(phoneDup.status).toBe(409);
      expect(phoneDup.body.error).toMatch(/mobile number/i);
    });
  });

  describe("Delivery addresses CRUD & isolation (/api/customer/addresses)", () => {
    it("lists only addresses belonging to authenticated customer", async () => {
      mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthCustomer());
      mockPrisma.address.findMany.mockResolvedValueOnce([
        makeAddress({ id: "addr_1", isDefault: true }),
        makeAddress({ id: "addr_2", label: "Work", isDefault: false }),
      ]);

      const res = await request(app)
        .get("/api/customer/addresses")
        .set("Cookie", [customerCookie("cust_1")]);

      expect(res.status).toBe(200);
      expect(res.body.addresses).toHaveLength(2);
      expect(mockPrisma.address.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: "cust_1" },
        })
      );
    });

    it("validates address fields and rejects invalid pincodes or phone numbers", async () => {
      mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthCustomer());

      const res = await request(app)
        .post("/api/customer/addresses")
        .set("Cookie", [customerCookie()])
        .send({
          label: "Home",
          recipientName: "Priya Nair",
          contactPhone: "1234",
          addressLine1: "Too",
          city: "Bengaluru",
          state: "Karnataka",
          pincode: "012345",
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("Validation failed");
    });

    it("auto-defaults the first address and swaps previous default when new default is added", async () => {
      mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthCustomer());
      mockPrisma.address.count.mockResolvedValueOnce(0);
      mockPrisma.address.create.mockResolvedValueOnce(makeAddress({ isDefault: true }));

      const firstRes = await request(app)
        .post("/api/customer/addresses")
        .set("Cookie", [customerCookie()])
        .send({
          label: "Home",
          recipientName: "Priya Nair",
          contactPhone: "+91 9876543210",
          addressLine1: "Flat 302, Greenleaf Residency",
          city: "Bengaluru",
          state: "Karnataka",
          pincode: "560038",
          isDefault: false, // Even false gets defaulted on first address
        });

      expect(firstRes.status).toBe(201);
      expect(mockPrisma.address.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ userId: "cust_1", isDefault: true }),
        })
      );

      // Adding second address marked isDefault: true unsets previous default
      mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthCustomer());
      mockPrisma.address.count.mockResolvedValueOnce(1);
      mockPrisma.address.updateMany.mockResolvedValueOnce({ count: 1 });
      mockPrisma.address.create.mockResolvedValueOnce(
        makeAddress({ id: "addr_2", label: "Work", isDefault: true })
      );

      const secondRes = await request(app)
        .post("/api/customer/addresses")
        .set("Cookie", [customerCookie()])
        .send({
          label: "Work",
          recipientName: "Priya Nair",
          contactPhone: "9876543210",
          addressLine1: "WeWork Galaxy, Residency Road",
          city: "Bengaluru",
          state: "Karnataka",
          pincode: "560025",
          isDefault: true,
        });

      expect(secondRes.status).toBe(201);
      expect(mockPrisma.address.updateMany).toHaveBeenCalledWith({
        where: { userId: "cust_1", isDefault: true },
        data: { isDefault: false },
      });
    });

    it("forbids editing, deleting, or setting default on another customer's address", async () => {
      mockPrisma.user.findUnique.mockResolvedValue(makeAuthCustomer({ id: "cust_1" }));
      mockPrisma.address.findUnique.mockResolvedValue(
        makeAddress({ id: "addr_other", userId: "cust_other" })
      );

      const patchRes = await request(app)
        .patch("/api/customer/addresses/addr_other")
        .set("Cookie", [customerCookie("cust_1")])
        .send({ city: "Mumbai" });
      expect(patchRes.status).toBe(403);

      const defaultRes = await request(app)
        .patch("/api/customer/addresses/addr_other/default")
        .set("Cookie", [customerCookie("cust_1")]);
      expect(defaultRes.status).toBe(403);

      const deleteRes = await request(app)
        .delete("/api/customer/addresses/addr_other")
        .set("Cookie", [customerCookie("cust_1")]);
      expect(deleteRes.status).toBe(403);
      expect(mockPrisma.address.delete).not.toHaveBeenCalled();
    });

    it("sets default address via PATCH /api/customer/addresses/:id/default", async () => {
      mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthCustomer());
      mockPrisma.address.findUnique.mockResolvedValueOnce(
        makeAddress({ id: "addr_2", userId: "cust_1", isDefault: false })
      );
      mockPrisma.address.updateMany.mockResolvedValueOnce({ count: 1 });
      mockPrisma.address.update.mockResolvedValueOnce(
        makeAddress({ id: "addr_2", userId: "cust_1", isDefault: true })
      );

      const res = await request(app)
        .patch("/api/customer/addresses/addr_2/default")
        .set("Cookie", [customerCookie()]);

      expect(res.status).toBe(200);
      expect(res.body.address.isDefault).toBe(true);
      expect(mockPrisma.address.updateMany).toHaveBeenCalledWith({
        where: { userId: "cust_1", isDefault: true },
        data: { isDefault: false },
      });
    });

    it("promotes another saved address to default when deleting current default", async () => {
      mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthCustomer());
      mockPrisma.address.findUnique.mockResolvedValueOnce(
        makeAddress({ id: "addr_1", userId: "cust_1", isDefault: true })
      );
      mockPrisma.address.delete.mockResolvedValueOnce({});
      mockPrisma.address.findFirst.mockResolvedValueOnce(
        makeAddress({ id: "addr_2", userId: "cust_1", isDefault: false })
      );
      mockPrisma.address.update.mockResolvedValueOnce(
        makeAddress({ id: "addr_2", userId: "cust_1", isDefault: true })
      );

      const res = await request(app)
        .delete("/api/customer/addresses/addr_1")
        .set("Cookie", [customerCookie()]);

      expect(res.status).toBe(200);
      expect(mockPrisma.address.delete).toHaveBeenCalledWith({ where: { id: "addr_1" } });
      expect(mockPrisma.address.update).toHaveBeenCalledWith({
        where: { id: "addr_2" },
        data: { isDefault: true },
      });
    });
  });
});
