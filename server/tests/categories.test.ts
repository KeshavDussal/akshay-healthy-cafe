import { RoleCode } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAuthCookieName, signAuthToken } from "../src/lib/jwt.js";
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
  category: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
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

function mockAuthenticatedUser(roleCode: RoleCode, permissions: string[]) {
  const { token } = signAuthToken({
    userId: `${roleCode.toLowerCase()}_1`,
    role: roleCode,
    tokenVersion: 0,
  });

  mockPrisma.user.findUnique.mockResolvedValueOnce({
    id: `${roleCode.toLowerCase()}_1`,
    email: "user@akshavcafe.com",
    fullName: "Test User",
    phone: "7972413759",
    passwordHash: "hashed",
    tokenVersion: 0,
    isBlocked: false,
    role: {
      id: "role_1",
      code: roleCode,
      name: roleCode,
      isActive: true,
      permissions: permissions.map((key) => ({ permission: { id: `p_${key}`, key } })),
    },
  });

  return token;
}

function sampleCategory(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "cat_1",
    name: "Healthy Breakfast",
    slug: "healthy-breakfast",
    description: "Morning sourdough & bowls",
    imageUrl: "/images/hero-cafe.jpg",
    sortOrder: 1,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    _count: { products: 2 },
    ...overrides,
  };
}

describe("Public Category browsing endpoints", () => {
  const app = createApp();

  it("GET /api/categories returns active categories ordered by sortOrder", async () => {
    mockPrisma.category.findMany.mockResolvedValueOnce([
      sampleCategory({ id: "cat_1", name: "Healthy Breakfast", sortOrder: 1 }),
      sampleCategory({
        id: "cat_2",
        name: "Healthy Snacks",
        slug: "healthy-snacks",
        sortOrder: 2,
      }),
    ]);

    const res = await request(app).get("/api/categories");
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0]).toMatchObject({
      name: "Healthy Breakfast",
      sortOrder: 1,
      productCount: 2,
    });
    expect(mockPrisma.category.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { isActive: true },
      })
    );
  });

  it("GET /api/categories/:slug returns 404 when missing or inactive", async () => {
    mockPrisma.category.findFirst.mockResolvedValueOnce(null);

    const res = await request(app).get("/api/categories/unknown-cat");
    expect(res.status).toBe(404);
  });
});

describe("Admin Category CRUD & authorization", () => {
  const app = createApp();

  beforeEach(() => {
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
  });

  it("rejects unauthenticated and CUSTOMER requests to /api/admin/categories", async () => {
    const anonRes = await request(app).get("/api/admin/categories");
    expect(anonRes.status).toBe(401);

    const customerToken = mockAuthenticatedUser(RoleCode.CUSTOMER, [PERMISSIONS.MENU_READ]);
    const custRes = await request(app)
      .get("/api/admin/categories")
      .set("Cookie", [`${COOKIE_NAME}=${customerToken}`]);
    expect(custRes.status).toBe(403);
  });

  it("rejects ADMIN without menu:write permission on POST /api/admin/categories", async () => {
    const readOnlyAdmin = mockAuthenticatedUser(RoleCode.ADMIN, [
      PERMISSIONS.ADMIN_ACCESS,
      PERMISSIONS.MENU_READ,
    ]);

    const res = await request(app)
      .post("/api/admin/categories")
      .set("Cookie", [`${COOKIE_NAME}=${readOnlyAdmin}`])
      .send({ name: "Healthy Bowls" });

    expect(res.status).toBe(403);
  });

  it("validates category names and rejects invalid image URLs with 400", async () => {
    const adminToken = mockAuthenticatedUser(RoleCode.ADMIN, [
      PERMISSIONS.ADMIN_ACCESS,
      PERMISSIONS.MENU_WRITE,
    ]);

    const badNameRes = await request(app)
      .post("/api/admin/categories")
      .set("Cookie", [`${COOKIE_NAME}=${adminToken}`])
      .send({ name: "A" });
    expect(badNameRes.status).toBe(400);

    const adminToken2 = mockAuthenticatedUser(RoleCode.ADMIN, [
      PERMISSIONS.ADMIN_ACCESS,
      PERMISSIONS.MENU_WRITE,
    ]);
    const badImgRes = await request(app)
      .post("/api/admin/categories")
      .set("Cookie", [`${COOKIE_NAME}=${adminToken2}`])
      .send({ name: "Healthy Bowls", imageUrl: "ftp://invalid-url" });
    expect(badImgRes.status).toBe(400);
  });

  it("prevents case-insensitive duplicate category names with 409", async () => {
    const adminToken = mockAuthenticatedUser(RoleCode.ADMIN, [
      PERMISSIONS.ADMIN_ACCESS,
      PERMISSIONS.MENU_WRITE,
    ]);

    mockPrisma.category.findFirst.mockResolvedValueOnce({
      id: "cat_1",
      name: "Healthy Pizza",
      slug: "healthy-pizza",
    });

    const res = await request(app)
      .post("/api/admin/categories")
      .set("Cookie", [`${COOKIE_NAME}=${adminToken}`])
      .send({ name: "healthy pizza" });

    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already exists/i);
  });

  it("creates a new category with imageUrl and sortOrder", async () => {
    const adminToken = mockAuthenticatedUser(RoleCode.ADMIN, [
      PERMISSIONS.ADMIN_ACCESS,
      PERMISSIONS.MENU_WRITE,
    ]);

    mockPrisma.category.findFirst.mockResolvedValueOnce(null);
    mockPrisma.category.create.mockResolvedValueOnce(
      sampleCategory({
        id: "cat_new",
        name: "Healthy Bowls",
        slug: "healthy-bowls",
        imageUrl: "/images/bowl-fresh.jpg",
        sortOrder: 5,
        _count: { products: 0 },
      })
    );

    const res = await request(app)
      .post("/api/admin/categories")
      .set("Cookie", [`${COOKIE_NAME}=${adminToken}`])
      .send({
        name: "Healthy Bowls",
        description: "Nutrient-packed seasonal salads",
        imageUrl: "/images/bowl-fresh.jpg",
        sortOrder: 5,
      });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      id: "cat_new",
      name: "Healthy Bowls",
      slug: "healthy-bowls",
      sortOrder: 5,
    });
  });

  it("toggles category activation via PATCH /api/admin/categories/:id/status", async () => {
    const adminToken = mockAuthenticatedUser(RoleCode.ADMIN, [
      PERMISSIONS.ADMIN_ACCESS,
      PERMISSIONS.MENU_WRITE,
    ]);

    mockPrisma.category.findUnique.mockResolvedValueOnce(sampleCategory({ id: "cat_1" }));
    mockPrisma.category.update.mockResolvedValueOnce(
      sampleCategory({ id: "cat_1", isActive: false })
    );

    const res = await request(app)
      .patch("/api/admin/categories/cat_1/status")
      .set("Cookie", [`${COOKIE_NAME}=${adminToken}`])
      .send({ isActive: false });

    expect(res.status).toBe(200);
    expect(res.body.isActive).toBe(false);
  });

  it("reorders categories via PATCH /api/admin/categories/reorder", async () => {
    const adminToken = mockAuthenticatedUser(RoleCode.ADMIN, [
      PERMISSIONS.ADMIN_ACCESS,
      PERMISSIONS.MENU_WRITE,
    ]);

    mockPrisma.category.findMany
      .mockResolvedValueOnce([{ id: "cat_2" }, { id: "cat_1" }])
      .mockResolvedValueOnce([
        sampleCategory({ id: "cat_2", sortOrder: 1 }),
        sampleCategory({ id: "cat_1", sortOrder: 2 }),
      ]);
    mockPrisma.$transaction.mockResolvedValueOnce([]);

    const res = await request(app)
      .patch("/api/admin/categories/reorder")
      .set("Cookie", [`${COOKIE_NAME}=${adminToken}`])
      .send({ orderedIds: ["cat_2", "cat_1"] });

    expect(res.status).toBe(200);
    expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
    expect(res.body[0].id).toBe("cat_2");
  });

  it("blocks deleting a category with assigned products (409) and deletes empty ones (200)", async () => {
    const adminToken1 = mockAuthenticatedUser(RoleCode.ADMIN, [
      PERMISSIONS.ADMIN_ACCESS,
      PERMISSIONS.MENU_WRITE,
    ]);
    mockPrisma.category.findUnique.mockResolvedValueOnce(
      sampleCategory({ id: "cat_1", _count: { products: 3 } })
    );

    const blockedRes = await request(app)
      .delete("/api/admin/categories/cat_1")
      .set("Cookie", [`${COOKIE_NAME}=${adminToken1}`]);
    expect(blockedRes.status).toBe(409);

    const adminToken2 = mockAuthenticatedUser(RoleCode.ADMIN, [
      PERMISSIONS.ADMIN_ACCESS,
      PERMISSIONS.MENU_WRITE,
    ]);
    mockPrisma.category.findUnique.mockResolvedValueOnce(
      sampleCategory({ id: "cat_empty", _count: { products: 0 } })
    );
    mockPrisma.category.delete.mockResolvedValueOnce({ id: "cat_empty" });

    const deletedRes = await request(app)
      .delete("/api/admin/categories/cat_empty")
      .set("Cookie", [`${COOKIE_NAME}=${adminToken2}`]);
    expect(deletedRes.status).toBe(200);
  });
});
