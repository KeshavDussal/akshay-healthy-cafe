import { RoleCode } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAuthCookieName, signAuthToken } from "../src/lib/jwt.js";
import { hashPassword, verifyPassword } from "../src/lib/password.js";
import { PERMISSIONS } from "../src/lib/permissions.js";

const mockPrisma = vi.hoisted(() => ({
  role: {
    findUnique: vi.fn(),
  },
  user: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  revokedToken: {
    findUnique: vi.fn(),
    upsert: vi.fn(),
  },
  passwordResetToken: {
    findUnique: vi.fn(),
    updateMany: vi.fn(),
    create: vi.fn(),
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
import { hashResetToken } from "../src/routes/auth.js";

const COOKIE_NAME = getAuthCookieName();

function makeUserRecord(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "cust_100",
    roleId: "role_customer",
    fullName: "Priya Nair",
    email: "priya@example.com",
    phone: "9876543210",
    passwordHash: "$2a$12$placeholder",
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
    ...overrides,
  };
}

describe("Customer Registration & Authentication", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
    mockPrisma.revokedToken.upsert.mockResolvedValue({});
    mockPrisma.passwordResetToken.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.passwordResetToken.create.mockResolvedValue({});
    mockPrisma.$transaction.mockImplementation(async (callback: unknown) => {
      if (typeof callback === "function") {
        return (callback as (tx: typeof mockPrisma) => Promise<unknown>)(mockPrisma);
      }
      return callback;
    });
  });

  describe("POST /api/auth/register", () => {
    it("registers a CUSTOMER user, hashes password, normalizes phone/email, and sets HTTP-only cookie", async () => {
      mockPrisma.user.findFirst.mockResolvedValueOnce(null);
      mockPrisma.role.findUnique.mockResolvedValueOnce({
        id: "role_customer",
        code: RoleCode.CUSTOMER,
        isActive: true,
      });

      let savedPasswordHash = "";
      mockPrisma.user.create.mockImplementationOnce(async ({ data }) => {
        savedPasswordHash = data.passwordHash;
        return makeUserRecord({
          fullName: data.fullName,
          email: data.email,
          phone: data.phone,
          passwordHash: data.passwordHash,
        });
      });

      const res = await request(app).post("/api/auth/register").send({
        fullName: "Priya Nair",
        email: "Priya.Nair@Example.COM ",
        phone: "+91 98765-43210",
        password: "HealthyPass99",
      });

      expect(res.status).toBe(201);
      expect(res.body.user).toEqual({
        id: "cust_100",
        email: "priya.nair@example.com",
        fullName: "Priya Nair",
        phone: "9876543210",
        role: RoleCode.CUSTOMER,
        permissions: [
          PERMISSIONS.MENU_READ,
          PERMISSIONS.ORDERS_CREATE,
          PERMISSIONS.ORDERS_READ_OWN,
        ],
      });

      expect(savedPasswordHash).not.toBe("HealthyPass99");
      expect(await verifyPassword("HealthyPass99", savedPasswordHash)).toBe(true);

      const cookies = res.headers["set-cookie"] ?? [];
      expect(
        cookies.some((c: string) => c.startsWith(`${COOKIE_NAME}=`) && c.includes("HttpOnly"))
      ).toBe(true);
    });

    it("blocks public registration for ADMIN or non-CUSTOMER roles with 403", async () => {
      const res = await request(app).post("/api/auth/register").send({
        fullName: "Rogue Admin",
        email: "admin@akshavcafe.com",
        phone: "9876543211",
        password: "AdminPass99",
        role: RoleCode.ADMIN,
      });

      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/restricted to customer/i);
      expect(mockPrisma.user.create).not.toHaveBeenCalled();
    });

    it("rejects duplicate email with 409", async () => {
      mockPrisma.user.findFirst.mockResolvedValueOnce({
        email: "priya@example.com",
        phone: "9999988888",
      });

      const res = await request(app).post("/api/auth/register").send({
        fullName: "Priya Duplicate",
        email: "priya@example.com",
        phone: "9876543212",
        password: "HealthyPass99",
      });

      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/email/i);
    });

    it("rejects duplicate mobile number with 409", async () => {
      mockPrisma.user.findFirst.mockResolvedValueOnce({
        email: "other@example.com",
        phone: "9876543210",
      });

      const res = await request(app).post("/api/auth/register").send({
        fullName: "Another Customer",
        email: "newuser@example.com",
        phone: "9876543210",
        password: "HealthyPass99",
      });

      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/mobile number/i);
    });

    it("rejects invalid mobile numbers and weak passwords with 400", async () => {
      const res = await request(app).post("/api/auth/register").send({
        fullName: "Valid Name",
        email: "valid@example.com",
        phone: "12345",
        password: "weak",
      });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("Validation failed");
    });
  });

  describe("POST /api/auth/login", () => {
    it("authenticates customer by mobile number and issues HTTP-only cookie", async () => {
      const hash = await hashPassword("FreshMeal2026");
      mockPrisma.user.findFirst.mockResolvedValueOnce(
        makeUserRecord({
          phone: "9876543210",
          passwordHash: hash,
        })
      );

      const res = await request(app).post("/api/auth/login").send({
        identifier: "+91 9876543210",
        password: "FreshMeal2026",
      });

      expect(res.status).toBe(200);
      expect(res.body.user.email).toBe("priya@example.com");
      expect(res.body.user.phone).toBe("9876543210");
      expect(res.body.user.role).toBe(RoleCode.CUSTOMER);

      const cookies = res.headers["set-cookie"] ?? [];
      expect(
        cookies.some((c: string) => c.startsWith(`${COOKIE_NAME}=`) && c.includes("HttpOnly"))
      ).toBe(true);
    });

    it("returns generic 401 when password is incorrect", async () => {
      const hash = await hashPassword("FreshMeal2026");
      mockPrisma.user.findFirst.mockResolvedValueOnce(makeUserRecord({ passwordHash: hash }));

      const res = await request(app).post("/api/auth/login").send({
        identifier: "priya@example.com",
        password: "WrongPassword1",
      });

      expect(res.status).toBe(401);
      expect(res.body.error).toBe("Invalid email/mobile or password.");
    });

    it("returns 403 for suspended customer accounts", async () => {
      const hash = await hashPassword("FreshMeal2026");
      mockPrisma.user.findFirst.mockResolvedValueOnce(
        makeUserRecord({ passwordHash: hash, isBlocked: true })
      );

      const res = await request(app).post("/api/auth/login").send({
        identifier: "priya@example.com",
        password: "FreshMeal2026",
      });

      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/suspended/i);
    });
  });

  describe("Protected Customer Routes (/api/customer/profile)", () => {
    it("rejects unauthenticated access to /api/customer/profile with 401", async () => {
      const res = await request(app).get("/api/customer/profile");
      expect(res.status).toBe(401);
    });

    it("allows authenticated CUSTOMER to read and update their profile while keeping admin routes forbidden", async () => {
      const { token } = signAuthToken({
        userId: "cust_100",
        role: RoleCode.CUSTOMER,
        tokenVersion: 0,
      });

      const customer = makeUserRecord();
      mockPrisma.user.findUnique.mockResolvedValue(customer);

      const profileRes = await request(app)
        .get("/api/customer/profile")
        .set("Cookie", [`${COOKIE_NAME}=${token}`]);

      expect(profileRes.status).toBe(200);
      expect(profileRes.body.profile.email).toBe("priya@example.com");

      mockPrisma.user.findFirst.mockResolvedValueOnce(null);
      mockPrisma.user.update.mockResolvedValueOnce(
        makeUserRecord({ fullName: "Priya K. Nair", phone: "9888877777" })
      );

      const patchRes = await request(app)
        .patch("/api/customer/profile")
        .set("Cookie", [`${COOKIE_NAME}=${token}`])
        .send({ fullName: "Priya K. Nair", phone: "9888877777" });

      expect(patchRes.status).toBe(200);
      expect(patchRes.body.profile.fullName).toBe("Priya K. Nair");
      expect(patchRes.body.profile.phone).toBe("9888877777");

      const adminRes = await request(app)
        .get("/api/admin/overview")
        .set("Cookie", [`${COOKIE_NAME}=${token}`]);
      expect(adminRes.status).toBe(403);
    });
  });

  describe("POST /api/auth/change-password", () => {
    it("updates password hash, increments tokenVersion, revokes old JTI, and rotates cookie", async () => {
      const oldHash = await hashPassword("OldPass2026");
      const { token, jti } = signAuthToken({
        userId: "cust_100",
        role: RoleCode.CUSTOMER,
        tokenVersion: 0,
      });

      const customer = makeUserRecord({ passwordHash: oldHash, tokenVersion: 0 });
      mockPrisma.user.findUnique.mockResolvedValue(customer);

      let updatedHash = "";
      mockPrisma.user.update.mockImplementationOnce(async ({ data }) => {
        updatedHash = data.passwordHash;
        return makeUserRecord({ passwordHash: data.passwordHash, tokenVersion: 1 });
      });

      const res = await request(app)
        .post("/api/auth/change-password")
        .set("Cookie", [`${COOKIE_NAME}=${token}`])
        .send({
          currentPassword: "OldPass2026",
          newPassword: "NewStrongPass2026",
        });

      expect(res.status).toBe(200);
      expect(await verifyPassword("NewStrongPass2026", updatedHash)).toBe(true);
      expect(mockPrisma.revokedToken.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ where: { jti } })
      );
      const cookies = res.headers["set-cookie"] ?? [];
      expect(
        cookies.some((c: string) => c.startsWith(`${COOKIE_NAME}=`) && c.includes("HttpOnly"))
      ).toBe(true);
    });

    it("rejects incorrect current password with 401", async () => {
      const oldHash = await hashPassword("OldPass2026");
      const { token } = signAuthToken({
        userId: "cust_100",
        role: RoleCode.CUSTOMER,
        tokenVersion: 0,
      });
      mockPrisma.user.findUnique.mockResolvedValue(makeUserRecord({ passwordHash: oldHash }));

      const res = await request(app)
        .post("/api/auth/change-password")
        .set("Cookie", [`${COOKIE_NAME}=${token}`])
        .send({
          currentPassword: "WrongCurrent1",
          newPassword: "NewStrongPass2026",
        });

      expect(res.status).toBe(401);
      expect(res.body.error).toMatch(/incorrect/i);
    });
  });

  describe("Forgot & Reset Password flow", () => {
    it("returns generic 200 for unknown emails without issuing a reset token", async () => {
      mockPrisma.user.findUnique.mockResolvedValueOnce(null);

      const res = await request(app)
        .post("/api/auth/forgot-password")
        .send({ email: "nobody@example.com" });

      expect(res.status).toBe(200);
      expect(res.body.devResetToken).toBeUndefined();
      expect(mockPrisma.passwordResetToken.create).not.toHaveBeenCalled();
    });

    it("generates hashed reset token on forgot-password and resets password + invalidates sessions", async () => {
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: "cust_100",
        email: "priya@example.com",
        isBlocked: false,
      });

      let storedTokenHash = "";
      mockPrisma.passwordResetToken.create.mockImplementationOnce(async ({ data }) => {
        storedTokenHash = data.tokenHash;
        return { id: "prt_1", ...data };
      });

      const forgotRes = await request(app)
        .post("/api/auth/forgot-password")
        .send({ email: "Priya@example.com" });

      expect(forgotRes.status).toBe(200);
      const devToken = forgotRes.body.devResetToken as string;
      expect(devToken).toBeTruthy();
      expect(storedTokenHash).toBe(hashResetToken(devToken));
      expect(storedTokenHash).not.toBe(devToken);

      mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce({
        id: "prt_1",
        userId: "cust_100",
        tokenHash: storedTokenHash,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        usedAt: null,
        user: { id: "cust_100", isBlocked: false },
      });

      let resetHash = "";
      mockPrisma.user.update.mockImplementationOnce(async ({ data }) => {
        resetHash = data.passwordHash;
        return makeUserRecord({ passwordHash: data.passwordHash, tokenVersion: 1 });
      });

      const resetRes = await request(app).post("/api/auth/reset-password").send({
        token: devToken,
        newPassword: "ResetPassword99",
      });

      expect(resetRes.status).toBe(200);
      expect(await verifyPassword("ResetPassword99", resetHash)).toBe(true);
      expect(mockPrisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "cust_100" },
          data: expect.objectContaining({ tokenVersion: { increment: 1 } }),
        })
      );
    });

    it("rejects expired or already used reset tokens with 400", async () => {
      mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce({
        id: "prt_expired",
        userId: "cust_100",
        tokenHash: hashResetToken("a".repeat(32)),
        expiresAt: new Date(Date.now() - 60_000),
        usedAt: null,
        user: { id: "cust_100", isBlocked: false },
      });

      const res = await request(app)
        .post("/api/auth/reset-password")
        .send({
          token: "a".repeat(32),
          newPassword: "ValidReset99",
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/invalid or has expired/i);
    });
  });

  describe("GET /api/auth/session", () => {
    it("returns 200 with authenticated=false and user=null when unauthenticated", async () => {
      const res = await request(app).get("/api/auth/session");

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ authenticated: false, user: null });
    });

    it("returns 200 with authenticated=true and user details when valid cookie is present", async () => {
      const { token } = signAuthToken({
        userId: "cust_100",
        role: RoleCode.CUSTOMER,
        tokenVersion: 0,
      });
      mockPrisma.user.findUnique.mockResolvedValueOnce(makeUserRecord());

      const res = await request(app)
        .get("/api/auth/session")
        .set("Cookie", [`${COOKIE_NAME}=${token}`]);

      expect(res.status).toBe(200);
      expect(res.body.authenticated).toBe(true);
      expect(res.body.user.email).toBe("priya@example.com");
    });
  });
});
