import { RoleCode } from "@prisma/client";
import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAuthCookieName, signAuthToken, verifyAuthToken } from "../src/lib/jwt.js";
import { hashPassword, verifyPassword } from "../src/lib/password.js";
import { PERMISSIONS } from "../src/lib/permissions.js";

const mockPrisma = vi.hoisted(() => ({
  revokedToken: {
    findUnique: vi.fn(),
    upsert: vi.fn(),
  },
  user: {
    findUnique: vi.fn(),
    update: vi.fn(),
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
import { authenticate, requirePermission, requireRole } from "../src/middleware/auth.js";
import { errorHandler } from "../src/middleware/errorHandler.js";

const COOKIE_NAME = getAuthCookieName();

function buildUserRecord(options: {
  id?: string;
  roleCode: RoleCode;
  isRoleActive?: boolean;
  isBlocked?: boolean;
  tokenVersion?: number;
  permissions: string[];
}) {
  return {
    id: options.id ?? "user_123",
    email: "test@akshavcafe.com",
    fullName: "Test User",
    phone: "7972413759",
    passwordHash: "hashed",
    tokenVersion: options.tokenVersion ?? 0,
    isBlocked: options.isBlocked ?? false,
    role: {
      id: "role_1",
      code: options.roleCode,
      name: options.roleCode,
      isActive: options.isRoleActive ?? true,
      permissions: options.permissions.map((key) => ({
        permission: { id: `perm_${key}`, key },
      })),
    },
  };
}

describe("Password hashing & JWT utilities", () => {
  it("hashes and verifies passwords securely", async () => {
    const hash = await hashPassword("StrongPass#2026");
    expect(hash).not.toBe("StrongPass#2026");
    expect(await verifyPassword("StrongPass#2026", hash)).toBe(true);
    expect(await verifyPassword("WrongPassword", hash)).toBe(false);
  });

  it("rejects short passwords under 8 characters", async () => {
    await expect(hashPassword("short")).rejects.toThrow(/8 characters/i);
  });

  it("signs and verifies JWT payload with unique jti and tokenVersion", () => {
    const { token, jti } = signAuthToken({
      userId: "user_1",
      role: RoleCode.CUSTOMER,
      tokenVersion: 2,
    });

    const verified = verifyAuthToken(token);
    expect(verified.sub).toBe("user_1");
    expect(verified.role).toBe(RoleCode.CUSTOMER);
    expect(verified.tokenVersion).toBe(2);
    expect(verified.jti).toBe(jti);
  });

  it("throws when verifying tampered JWT", () => {
    const { token } = signAuthToken({
      userId: "user_1",
      role: RoleCode.CUSTOMER,
      tokenVersion: 0,
    });

    expect(() => verifyAuthToken(`${token}tampered`)).toThrow();
  });
});

describe("Authentication middleware & token invalidation", () => {
  const app = createApp();

  beforeEach(() => {
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
    mockPrisma.revokedToken.upsert.mockResolvedValue({});
    mockPrisma.user.update.mockResolvedValue({});
  });

  it("returns 401 when no auth cookie or bearer token is provided", async () => {
    const res = await request(app).get("/api/auth/me");
    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/authentication required/i);
  });

  it("returns 401 when token is malformed", async () => {
    const res = await request(app)
      .get("/api/auth/me")
      .set("Cookie", [`${COOKIE_NAME}=invalid.jwt.value`]);
    expect(res.status).toBe(401);
  });

  it("returns 401 when token JTI has been revoked via logout", async () => {
    const { token } = signAuthToken({
      userId: "cust_1",
      role: RoleCode.CUSTOMER,
      tokenVersion: 0,
    });
    mockPrisma.revokedToken.findUnique.mockResolvedValueOnce({ jti: "revoked" });

    const res = await request(app)
      .get("/api/auth/me")
      .set("Cookie", [`${COOKIE_NAME}=${token}`]);

    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/revoked/i);
  });

  it("returns 401 when user tokenVersion no longer matches token", async () => {
    const { token } = signAuthToken({
      userId: "cust_1",
      role: RoleCode.CUSTOMER,
      tokenVersion: 0,
    });
    mockPrisma.user.findUnique.mockResolvedValueOnce(
      buildUserRecord({
        id: "cust_1",
        roleCode: RoleCode.CUSTOMER,
        tokenVersion: 1,
        permissions: [PERMISSIONS.MENU_READ],
      })
    );

    const res = await request(app)
      .get("/api/auth/me")
      .set("Cookie", [`${COOKIE_NAME}=${token}`]);

    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/invalidated/i);
  });

  it("returns 403 when user account is blocked", async () => {
    const { token } = signAuthToken({
      userId: "cust_blocked",
      role: RoleCode.CUSTOMER,
      tokenVersion: 0,
    });
    mockPrisma.user.findUnique.mockResolvedValueOnce(
      buildUserRecord({
        id: "cust_blocked",
        roleCode: RoleCode.CUSTOMER,
        isBlocked: true,
        permissions: [PERMISSIONS.MENU_READ],
      })
    );

    const res = await request(app)
      .get("/api/auth/me")
      .set("Cookie", [`${COOKIE_NAME}=${token}`]);

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/suspended/i);
  });

  it("returns 403 when assigned future role is still inactive", async () => {
    const { token } = signAuthToken({
      userId: "staff_1",
      role: RoleCode.KITCHEN_STAFF,
      tokenVersion: 0,
    });
    mockPrisma.user.findUnique.mockResolvedValueOnce(
      buildUserRecord({
        id: "staff_1",
        roleCode: RoleCode.KITCHEN_STAFF,
        isRoleActive: false,
        permissions: [PERMISSIONS.ORDERS_MANAGE],
      })
    );

    const res = await request(app)
      .get("/api/auth/me")
      .set("Cookie", [`${COOKIE_NAME}=${token}`]);

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/inactive/i);
  });

  it("attaches user context on valid HTTP-only cookie and revokes token on logout", async () => {
    const { token, jti } = signAuthToken({
      userId: "cust_1",
      role: RoleCode.CUSTOMER,
      tokenVersion: 0,
    });
    const customer = buildUserRecord({
      id: "cust_1",
      roleCode: RoleCode.CUSTOMER,
      permissions: [PERMISSIONS.MENU_READ, PERMISSIONS.ORDERS_CREATE],
    });
    mockPrisma.user.findUnique.mockResolvedValue(customer);

    const meRes = await request(app)
      .get("/api/auth/me")
      .set("Cookie", [`${COOKIE_NAME}=${token}`]);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.role).toBe(RoleCode.CUSTOMER);
    expect(meRes.body.user.permissions).toEqual([PERMISSIONS.MENU_READ, PERMISSIONS.ORDERS_CREATE]);

    const logoutRes = await request(app)
      .post("/api/auth/logout")
      .set("Cookie", [`${COOKIE_NAME}=${token}`]);
    expect(logoutRes.status).toBe(200);
    expect(mockPrisma.revokedToken.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { jti },
      })
    );
    const setCookies = logoutRes.headers["set-cookie"] ?? [];
    expect(setCookies.some((c: string) => c.startsWith(`${COOKIE_NAME}=;`))).toBe(true);
  });

  it("increments tokenVersion on logout-all", async () => {
    const { token } = signAuthToken({
      userId: "cust_1",
      role: RoleCode.CUSTOMER,
      tokenVersion: 0,
    });
    mockPrisma.user.findUnique.mockResolvedValueOnce(
      buildUserRecord({
        id: "cust_1",
        roleCode: RoleCode.CUSTOMER,
        permissions: [PERMISSIONS.MENU_READ],
      })
    );

    const res = await request(app)
      .post("/api/auth/logout-all")
      .set("Cookie", [`${COOKIE_NAME}=${token}`]);

    expect(res.status).toBe(200);
    expect(mockPrisma.user.update).toHaveBeenCalledWith({
      where: { id: "cust_1" },
      data: { tokenVersion: { increment: 1 } },
    });
  });
});

describe("Authorization rules & admin API protection", () => {
  const app = createApp();

  beforeEach(() => {
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
  });

  it("blocks unauthenticated callers from /api/admin/status with 401", async () => {
    const res = await request(app).get("/api/admin/status");
    expect(res.status).toBe(401);
  });

  it("blocks CUSTOMER role from /api/admin/status with 403", async () => {
    const { token } = signAuthToken({
      userId: "cust_1",
      role: RoleCode.CUSTOMER,
      tokenVersion: 0,
    });
    mockPrisma.user.findUnique.mockResolvedValueOnce(
      buildUserRecord({
        id: "cust_1",
        roleCode: RoleCode.CUSTOMER,
        permissions: [PERMISSIONS.MENU_READ, PERMISSIONS.ORDERS_CREATE],
      })
    );

    const res = await request(app)
      .get("/api/admin/status")
      .set("Cookie", [`${COOKIE_NAME}=${token}`]);

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/insufficient role privileges/i);
  });

  it("blocks ADMIN missing admin:access permission with 403", async () => {
    const { token } = signAuthToken({
      userId: "admin_1",
      role: RoleCode.ADMIN,
      tokenVersion: 0,
    });
    mockPrisma.user.findUnique.mockResolvedValueOnce(
      buildUserRecord({
        id: "admin_1",
        roleCode: RoleCode.ADMIN,
        permissions: [PERMISSIONS.MENU_READ],
      })
    );

    const res = await request(app)
      .get("/api/admin/status")
      .set("Cookie", [`${COOKIE_NAME}=${token}`]);

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/missing required permission/i);
  });

  it("allows ADMIN with admin:access permission onto /api/admin/status", async () => {
    const { token } = signAuthToken({
      userId: "admin_1",
      role: RoleCode.ADMIN,
      tokenVersion: 0,
    });
    mockPrisma.user.findUnique.mockResolvedValueOnce(
      buildUserRecord({
        id: "admin_1",
        roleCode: RoleCode.ADMIN,
        permissions: [PERMISSIONS.ADMIN_ACCESS, PERMISSIONS.MENU_WRITE],
      })
    );

    const res = await request(app)
      .get("/api/admin/status")
      .set("Cookie", [`${COOKIE_NAME}=${token}`]);

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.role).toBe(RoleCode.ADMIN);
  });

  it("supports extensible future roles (KITCHEN_STAFF / DELIVERY_EXECUTIVE) via RBAC permissions", async () => {
    const testApp = express();
    testApp.use(express.json());
    testApp.get(
      "/kitchen/orders",
      authenticate,
      requireRole(RoleCode.ADMIN, RoleCode.KITCHEN_STAFF),
      requirePermission(PERMISSIONS.ORDERS_MANAGE),
      (req, res) => {
        res.json({ ok: true, role: req.auth?.role });
      }
    );
    testApp.use(errorHandler);

    const { token: staffToken } = signAuthToken({
      userId: "kitchen_1",
      role: RoleCode.KITCHEN_STAFF,
      tokenVersion: 0,
    });

    mockPrisma.user.findUnique.mockResolvedValueOnce(
      buildUserRecord({
        id: "kitchen_1",
        roleCode: RoleCode.KITCHEN_STAFF,
        isRoleActive: true,
        permissions: [PERMISSIONS.MENU_READ, PERMISSIONS.ORDERS_MANAGE],
      })
    );

    const kitchenRes = await request(testApp)
      .get("/kitchen/orders")
      .set("Authorization", `Bearer ${staffToken}`);
    expect(kitchenRes.status).toBe(200);
    expect(kitchenRes.body.role).toBe(RoleCode.KITCHEN_STAFF);

    // Same KITCHEN_STAFF cannot access ADMIN-only endpoints
    mockPrisma.user.findUnique.mockResolvedValueOnce(
      buildUserRecord({
        id: "kitchen_1",
        roleCode: RoleCode.KITCHEN_STAFF,
        isRoleActive: true,
        permissions: [PERMISSIONS.MENU_READ, PERMISSIONS.ORDERS_MANAGE],
      })
    );
    const adminRes = await request(app)
      .get("/api/admin/status")
      .set("Authorization", `Bearer ${staffToken}`);
    expect(adminRes.status).toBe(403);
  });
});
