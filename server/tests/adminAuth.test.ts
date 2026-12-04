import { RoleCode } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAuthCookieName, getAuthCookieOptions, signAuthToken } from "../src/lib/jwt.js";
import { hashPassword } from "../src/lib/password.js";
import { PERMISSIONS } from "../src/lib/permissions.js";

const mockPrisma = vi.hoisted(() => ({
  role: {
    findUnique: vi.fn(),
  },
  user: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  category: {
    findMany: vi.fn(),
  },
  deliveryConfig: {
    findUnique: vi.fn(),
  },
  revokedToken: {
    findUnique: vi.fn(),
    upsert: vi.fn(),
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

function makeAdminRecord(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "admin_1",
    roleId: "role_admin",
    fullName: "Akshav Owner",
    email: "owner@akshavcafe.com",
    phone: "9988776655",
    passwordHash: "$2a$12$placeholder",
    tokenVersion: 0,
    isBlocked: false,
    createdAt: new Date("2026-12-01T10:00:00Z"),
    role: {
      id: "role_admin",
      code: RoleCode.ADMIN,
      name: "Owner / Admin",
      isActive: true,
      permissions: [
        { permission: { id: "perm_admin", key: PERMISSIONS.ADMIN_ACCESS } },
        { permission: { id: "perm_menu_write", key: PERMISSIONS.MENU_WRITE } },
        { permission: { id: "perm_delivery", key: PERMISSIONS.DELIVERY_MANAGE } },
      ],
    },
    ...overrides,
  };
}

function makeCustomerRecord(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "cust_1",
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

function cookieFor(userId: string, role: RoleCode, tokenVersion = 0) {
  const { token } = signAuthToken({ userId, role, tokenVersion });
  return `${COOKIE_NAME}=${token}`;
}

describe("Admin Authentication & Authorization", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
  });

  it("blocks admin provisioning through public /api/auth/register (403)", async () => {
    const res = await request(app).post("/api/auth/register").send({
      fullName: "Rogue Admin",
      email: "rogue@example.com",
      phone: "9111122223",
      password: "Password123",
      role: "ADMIN",
    });

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/restricted to customer accounts/i);
  });

  it("authenticates an authorized ADMIN via POST /api/auth/admin/login and sets HTTP-only cookie", async () => {
    const passwordHash = await hashPassword("OwnerSecure99!");
    mockPrisma.user.findFirst.mockResolvedValueOnce(makeAdminRecord({ passwordHash }));

    const res = await request(app).post("/api/auth/admin/login").send({
      identifier: "Owner@AkshavCafe.com",
      password: "OwnerSecure99!",
    });

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({
      id: "admin_1",
      email: "owner@akshavcafe.com",
      role: RoleCode.ADMIN,
    });
    expect(res.body.user.permissions).toContain(PERMISSIONS.ADMIN_ACCESS);

    const cookies = res.headers["set-cookie"] as unknown as string[] | undefined;
    expect(cookies).toBeDefined();
    expect(cookies?.[0]).toContain(`${COOKIE_NAME}=`);
    expect(cookies?.[0]).toContain("HttpOnly");
    expect(cookies?.[0]).toContain("SameSite=Lax");
  });

  it("rejects CUSTOMER credentials on POST /api/auth/admin/login with 403 and sets no cookie", async () => {
    const passwordHash = await hashPassword("CustomerPass99!");
    mockPrisma.user.findFirst.mockResolvedValueOnce(makeCustomerRecord({ passwordHash }));

    const res = await request(app).post("/api/auth/admin/login").send({
      identifier: "priya@example.com",
      password: "CustomerPass99!",
    });

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/restricted to authorized owner\/admin/i);
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("rejects invalid password, blocked admin, or admin missing admin:access permission", async () => {
    const passwordHash = await hashPassword("OwnerSecure99!");

    mockPrisma.user.findFirst.mockResolvedValueOnce(makeAdminRecord({ passwordHash }));
    const wrongPass = await request(app).post("/api/auth/admin/login").send({
      identifier: "owner@akshavcafe.com",
      password: "WrongPassword1",
    });
    expect(wrongPass.status).toBe(401);

    mockPrisma.user.findFirst.mockResolvedValueOnce(
      makeAdminRecord({ passwordHash, isBlocked: true })
    );
    const blocked = await request(app).post("/api/auth/admin/login").send({
      identifier: "owner@akshavcafe.com",
      password: "OwnerSecure99!",
    });
    expect(blocked.status).toBe(403);

    mockPrisma.user.findFirst.mockResolvedValueOnce(
      makeAdminRecord({
        passwordHash,
        role: {
          id: "role_admin",
          code: RoleCode.ADMIN,
          name: "Limited Admin",
          isActive: true,
          permissions: [],
        },
      })
    );
    const missingPerm = await request(app).post("/api/auth/admin/login").send({
      identifier: "owner@akshavcafe.com",
      password: "OwnerSecure99!",
    });
    expect(missingPerm.status).toBe(403);
  });

  it("restricts customers and anonymous visitors from /api/auth/admin/* and /api/admin/* endpoints", async () => {
    const unauthStatus = await request(app).get("/api/admin/status");
    expect(unauthStatus.status).toBe(401);

    const unauthSession = await request(app).get("/api/auth/admin/session");
    expect(unauthSession.status).toBe(401);

    // Customer trying to access admin APIs gets 403
    for (const endpoint of [
      "/api/admin/status",
      "/api/admin/categories",
      "/api/admin/delivery-settings",
      "/api/auth/admin/session",
    ]) {
      mockPrisma.user.findUnique.mockResolvedValueOnce(makeCustomerRecord());
      const customerRes = await request(app)
        .get(endpoint)
        .set("Cookie", [cookieFor("cust_1", RoleCode.CUSTOMER)]);
      expect(customerRes.status).toBe(403);
    }

    // Authenticated ADMIN succeeds on admin session & status endpoints
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAdminRecord());
    const adminSessionRes = await request(app)
      .get("/api/auth/admin/session")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)]);
    expect(adminSessionRes.status).toBe(200);
    expect(adminSessionRes.body.user.role).toBe(RoleCode.ADMIN);
    expect(adminSessionRes.body.session.jti).toBeTypeOf("string");
    expect(adminSessionRes.body.session.expiresAt).toBeTypeOf("string");
  });

  it("revokes JTI on POST /api/auth/admin/logout and clears auth cookie", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAdminRecord());
    mockPrisma.revokedToken.upsert.mockResolvedValueOnce({ jti: "revoked" });

    const res = await request(app)
      .post("/api/auth/admin/logout")
      .set("Cookie", [cookieFor("admin_1", RoleCode.ADMIN)]);

    expect(res.status).toBe(200);
    expect(mockPrisma.revokedToken.upsert).toHaveBeenCalledTimes(1);
    const cookies = res.headers["set-cookie"] as unknown as string[] | undefined;
    expect(cookies?.[0]).toContain(`${COOKIE_NAME}=;`);
  });

  it("invalidates all active admin sessions via POST /api/auth/admin/logout-all", async () => {
    const staleCookie = cookieFor("admin_1", RoleCode.ADMIN, 0);

    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAdminRecord({ tokenVersion: 0 }));
    mockPrisma.user.update.mockResolvedValueOnce(makeAdminRecord({ tokenVersion: 1 }));

    const logoutAllRes = await request(app)
      .post("/api/auth/admin/logout-all")
      .set("Cookie", [staleCookie]);

    expect(logoutAllRes.status).toBe(200);
    expect(mockPrisma.user.update).toHaveBeenCalledWith({
      where: { id: "admin_1" },
      data: { tokenVersion: { increment: 1 } },
    });

    // Old token carrying tokenVersion=0 is now rejected with 401
    mockPrisma.user.findUnique.mockResolvedValueOnce(makeAdminRecord({ tokenVersion: 1 }));
    const staleRes = await request(app).get("/api/admin/status").set("Cookie", [staleCookie]);
    expect(staleRes.status).toBe(401);
  });

  it("sets strict secure cookie attributes in production mode", () => {
    const previousNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const opts = getAuthCookieOptions(60_000);
      expect(opts.httpOnly).toBe(true);
      expect(opts.secure).toBe(true);
      expect(opts.sameSite).toBe("lax");
      expect(opts.path).toBe("/");
    } finally {
      process.env.NODE_ENV = previousNodeEnv;
    }
  });
});
