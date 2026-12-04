import { DietType, RoleCode } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAuthCookieName, signAuthToken } from "../src/lib/jwt.js";
import { PERMISSIONS } from "../src/lib/permissions.js";

const mockPrisma = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
  },
  product: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
  },
  cart: {
    findUnique: vi.fn(),
    upsert: vi.fn(),
  },
  cartItem: {
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    deleteMany: vi.fn(),
  },
  revokedToken: {
    findUnique: vi.fn(),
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

function makeProduct(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "prod_avocado",
    name: "Smashed Avocado Multigrain Toast",
    slug: "avocado-toast",
    imageUrl: "/images/hero-cafe.jpg",
    dietType: DietType.VEG,
    basePrice: 249,
    discountedPrice: 219,
    isActive: true,
    isAvailable: true,
    prepTimeMins: 12,
    category: {
      id: "cat_1",
      name: "Healthy Breakfast",
      slug: "healthy-breakfast",
      isActive: true,
    },
    variants: [
      {
        id: "var_2pc",
        label: "2 pieces",
        price: 249,
        discountedPrice: 219,
        isDefault: true,
        isAvailable: true,
        sortOrder: 1,
      },
      {
        id: "var_4pc",
        label: "4 pieces",
        price: 449,
        discountedPrice: 399,
        isDefault: false,
        isAvailable: true,
        sortOrder: 2,
      },
      {
        id: "var_oos",
        label: "6 pieces Party Box",
        price: 629,
        discountedPrice: null,
        isDefault: false,
        isAvailable: false,
        sortOrder: 3,
      },
    ],
    addons: [
      {
        id: "addon_egg",
        name: "Organic Poached Egg",
        price: 45,
        dietType: DietType.NON_VEG,
        isAvailable: true,
      },
      {
        id: "addon_feta",
        name: "Extra Feta & Cherry Tomatoes",
        price: 55,
        dietType: DietType.VEG,
        isAvailable: true,
      },
      {
        id: "addon_oos",
        name: "Seasonal Truffle Drizzle",
        price: 75,
        dietType: DietType.VEG,
        isAvailable: false,
      },
    ],
    ...overrides,
  };
}

describe("Shopping Cart Backend & Validation", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
    mockPrisma.$transaction.mockImplementation(async (callbackOrOps: unknown) => {
      if (typeof callbackOrOps === "function") {
        return (callbackOrOps as (tx: typeof mockPrisma) => Promise<unknown>)(mockPrisma);
      }
      if (Array.isArray(callbackOrOps)) {
        return Promise.all(callbackOrOps);
      }
      return callbackOrOps;
    });
  });

  function authCookie(userId = "cust_1", role: RoleCode = RoleCode.CUSTOMER) {
    const { token } = signAuthToken({ userId, role, tokenVersion: 0 });
    return `${COOKIE_NAME}=${token}`;
  }

  describe("Guest Cart Validation (POST /api/cart/validate)", () => {
    it("calculates authoritative item totals, subtotal, price changes, and excludes unavailable items", async () => {
      mockPrisma.product.findMany.mockResolvedValueOnce([
        makeProduct(),
        makeProduct({
          id: "prod_soldout",
          name: "Seasonal Berry Bowl",
          slug: "berry-bowl",
          isAvailable: false,
          variants: [],
          addons: [],
        }),
      ]);

      const res = await request(app)
        .post("/api/cart/validate")
        .send({
          items: [
            {
              key: "guest_1",
              productId: "prod_avocado",
              variantId: "var_4pc",
              addonIds: ["addon_egg", "addon_feta"],
              quantity: 2,
              snapshotUnitPrice: 469, // old unit price before price increased to 499 (399 + 45 + 55)
            },
            {
              key: "guest_2",
              productId: "prod_soldout",
              quantity: 1,
              snapshotUnitPrice: 249,
            },
          ],
        });

      expect(res.status).toBe(200);
      expect(res.body.mode).toBe("guest");
      expect(res.body.itemCount).toBe(2);
      expect(res.body.availableItemCount).toBe(1);
      expect(res.body.unavailableItemCount).toBe(1);
      expect(res.body.hasPriceChanges).toBe(true);
      expect(res.body.hasUnavailableItems).toBe(true);

      // Available item: 4pc (449 MRP -> 399 selling) + egg (45) + feta (55) = 499/unit (549 original) * 2
      expect(res.body.items[0]).toMatchObject({
        unitOriginalPrice: 549,
        unitPrice: 499,
        previousUnitPrice: 469,
        priceChanged: true,
        priceChangeDirection: "increased",
        lineOriginalTotal: 1098,
        lineTotal: 998,
        lineSavings: 100,
        isAvailable: true,
      });

      expect(res.body.items[1]).toMatchObject({
        isAvailable: false,
        lineTotal: 0,
      });

      expect(res.body.totalQuantity).toBe(2);
      expect(res.body.originalSubtotal).toBe(1098);
      expect(res.body.subtotal).toBe(998);
      expect(res.body.totalSavings).toBe(100);
    });
  });

  describe("Authenticated Customer Cart Persistence & Validation", () => {
    it("requires authentication and restricts non-customer/unauthorized roles", async () => {
      const unauth = await request(app).get("/api/cart");
      expect(unauth.status).toBe(401);

      mockPrisma.user.findUnique.mockResolvedValueOnce(
        makeAuthCustomer("kitchen_1", RoleCode.KITCHEN_STAFF)
      );
      const forbidden = await request(app)
        .get("/api/cart")
        .set("Cookie", [authCookie("kitchen_1", RoleCode.KITCHEN_STAFF)]);
      expect(forbidden.status).toBe(403);
    });

    it("prevents adding unavailable products, unavailable variants, or unavailable add-ons", async () => {
      mockPrisma.user.findUnique.mockResolvedValue(makeAuthCustomer());

      mockPrisma.product.findUnique.mockResolvedValueOnce(makeProduct({ isAvailable: false }));
      const soldOutProd = await request(app)
        .post("/api/cart/items")
        .set("Cookie", [authCookie()])
        .send({ productId: "prod_avocado", quantity: 1 });
      expect(soldOutProd.status).toBe(409);

      mockPrisma.product.findUnique.mockResolvedValueOnce(makeProduct());
      const unavailVariant = await request(app)
        .post("/api/cart/items")
        .set("Cookie", [authCookie()])
        .send({ productId: "prod_avocado", variantId: "var_oos", quantity: 1 });
      expect(unavailVariant.status).toBe(409);

      mockPrisma.product.findUnique.mockResolvedValueOnce(makeProduct());
      const unavailAddon = await request(app)
        .post("/api/cart/items")
        .set("Cookie", [authCookie()])
        .send({
          productId: "prod_avocado",
          variantId: "var_2pc",
          addonIds: ["addon_oos"],
          quantity: 1,
        });
      expect(unavailAddon.status).toBe(409);

      mockPrisma.product.findUnique.mockResolvedValueOnce(makeProduct());
      const foreignVariant = await request(app)
        .post("/api/cart/items")
        .set("Cookie", [authCookie()])
        .send({ productId: "prod_avocado", variantId: "var_other_product", quantity: 1 });
      expect(foreignVariant.status).toBe(400);
    });

    it("adds valid item, persists snapshotUnitPrice, increments identical configuration, and returns reconciled cart", async () => {
      mockPrisma.user.findUnique.mockResolvedValue(makeAuthCustomer());
      mockPrisma.product.findUnique.mockResolvedValueOnce(makeProduct());
      mockPrisma.cart.upsert.mockResolvedValueOnce({ id: "cart_1", userId: "cust_1" });
      mockPrisma.cartItem.findUnique.mockResolvedValueOnce(null);
      mockPrisma.cartItem.create.mockResolvedValueOnce({ id: "ci_1" });

      // After create, fetchReconciledCustomerCart runs:
      mockPrisma.cart.findUnique.mockResolvedValueOnce({
        id: "cart_1",
        userId: "cust_1",
        items: [
          {
            id: "ci_1",
            productId: "prod_avocado",
            variantId: "var_2pc",
            addonIds: ["addon_egg"],
            configSignature: "var_2pc::addon_egg",
            quantity: 2,
            snapshotUnitPrice: 264, // 219 + 45
            product: makeProduct(),
          },
        ],
      });

      const res = await request(app)
        .post("/api/cart/items")
        .set("Cookie", [authCookie()])
        .send({
          productId: "prod_avocado",
          variantId: "var_2pc",
          addonIds: ["addon_egg", "addon_egg"], // deduplicated
          quantity: 2,
          unitPrice: 1, // tampered client field ignored
          subtotal: 2,
        });

      expect(res.status).toBe(201);
      expect(mockPrisma.cartItem.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            cartId: "cart_1",
            productId: "prod_avocado",
            variantId: "var_2pc",
            addonIds: ["addon_egg"],
            configSignature: "var_2pc::addon_egg",
            quantity: 2,
            snapshotUnitPrice: 264,
          }),
        })
      );
      expect(res.body.cart.subtotal).toBe(528);
      expect(res.body.cart.totalQuantity).toBe(2);
    });

    it("flags price changes on GET /api/cart and acknowledges them via POST /api/cart/acknowledge-prices", async () => {
      mockPrisma.user.findUnique.mockResolvedValue(makeAuthCustomer());

      const updatedProduct = makeProduct({
        variants: [
          {
            id: "var_2pc",
            label: "2 pieces",
            price: 269,
            discountedPrice: 239, // bumped from 219 -> 239 (+20)
            isDefault: true,
            isAvailable: true,
            sortOrder: 1,
          },
        ],
      });

      mockPrisma.cart.findUnique.mockResolvedValueOnce({
        id: "cart_1",
        userId: "cust_1",
        items: [
          {
            id: "ci_1",
            productId: "prod_avocado",
            variantId: "var_2pc",
            addonIds: [],
            configSignature: "var_2pc::",
            quantity: 2,
            snapshotUnitPrice: 219,
            product: updatedProduct,
          },
        ],
      });

      const getRes = await request(app).get("/api/cart").set("Cookie", [authCookie()]);
      expect(getRes.status).toBe(200);
      expect(getRes.body.hasPriceChanges).toBe(true);
      expect(getRes.body.items[0]).toMatchObject({
        previousUnitPrice: 219,
        unitPrice: 239,
        priceChanged: true,
        priceChangeDirection: "increased",
        lineTotal: 478,
      });

      // Acknowledge prices:
      mockPrisma.cart.findUnique
        .mockResolvedValueOnce({
          id: "cart_1",
          userId: "cust_1",
          items: [
            {
              id: "ci_1",
              productId: "prod_avocado",
              variantId: "var_2pc",
              addonIds: [],
              configSignature: "var_2pc::",
              quantity: 2,
              snapshotUnitPrice: 219,
              product: updatedProduct,
            },
          ],
        })
        .mockResolvedValueOnce({
          id: "cart_1",
          userId: "cust_1",
          items: [
            {
              id: "ci_1",
              productId: "prod_avocado",
              variantId: "var_2pc",
              addonIds: [],
              configSignature: "var_2pc::",
              quantity: 2,
              snapshotUnitPrice: 239,
              product: updatedProduct,
            },
          ],
        });
      mockPrisma.cartItem.update.mockResolvedValueOnce({});

      const ackRes = await request(app)
        .post("/api/cart/acknowledge-prices")
        .set("Cookie", [authCookie()]);
      expect(ackRes.status).toBe(200);
      expect(ackRes.body.cart.hasPriceChanges).toBe(false);
    });

    it("enforces item ownership when updating quantity or deleting cart items", async () => {
      mockPrisma.user.findUnique.mockResolvedValue(makeAuthCustomer("cust_1"));
      mockPrisma.cartItem.findUnique.mockResolvedValue({
        id: "ci_other",
        productId: "prod_avocado",
        variantId: "var_2pc",
        addonIds: [],
        cart: { userId: "cust_other" },
      });

      const patchRes = await request(app)
        .patch("/api/cart/items/ci_other")
        .set("Cookie", [authCookie("cust_1")])
        .send({ quantity: 3 });
      expect(patchRes.status).toBe(403);

      const deleteRes = await request(app)
        .delete("/api/cart/items/ci_other")
        .set("Cookie", [authCookie("cust_1")]);
      expect(deleteRes.status).toBe(403);
      expect(mockPrisma.cartItem.delete).not.toHaveBeenCalled();
    });

    it("removes item when quantity is updated to 0", async () => {
      mockPrisma.user.findUnique.mockResolvedValue(makeAuthCustomer());
      mockPrisma.cartItem.findUnique.mockResolvedValueOnce({
        id: "ci_1",
        productId: "prod_avocado",
        variantId: "var_2pc",
        addonIds: [],
        cart: { userId: "cust_1" },
      });
      mockPrisma.cartItem.delete.mockResolvedValueOnce({});
      mockPrisma.cart.findUnique.mockResolvedValueOnce({
        id: "cart_1",
        userId: "cust_1",
        items: [],
      });

      const res = await request(app)
        .patch("/api/cart/items/ci_1")
        .set("Cookie", [authCookie()])
        .send({ quantity: 0 });

      expect(res.status).toBe(200);
      expect(mockPrisma.cartItem.delete).toHaveBeenCalledWith({ where: { id: "ci_1" } });
      expect(res.body.cart.items).toEqual([]);
      expect(res.body.cart.subtotal).toBe(0);
    });

    it("merges valid guest items into customer cart while skipping unavailable ones", async () => {
      mockPrisma.user.findUnique.mockResolvedValue(makeAuthCustomer());
      mockPrisma.cart.upsert.mockResolvedValueOnce({ id: "cart_1", userId: "cust_1" });

      mockPrisma.product.findUnique
        .mockResolvedValueOnce(makeProduct())
        .mockResolvedValueOnce(makeProduct({ id: "prod_oos", isAvailable: false }));

      mockPrisma.cartItem.findUnique.mockResolvedValueOnce(null);
      mockPrisma.cartItem.create.mockResolvedValueOnce({});
      mockPrisma.cart.findUnique.mockResolvedValueOnce({
        id: "cart_1",
        userId: "cust_1",
        items: [
          {
            id: "ci_merged",
            productId: "prod_avocado",
            variantId: "var_2pc",
            addonIds: [],
            configSignature: "var_2pc::",
            quantity: 2,
            snapshotUnitPrice: 219,
            product: makeProduct(),
          },
        ],
      });

      const res = await request(app)
        .post("/api/cart/merge")
        .set("Cookie", [authCookie()])
        .send({
          items: [
            {
              productId: "prod_avocado",
              variantId: "var_2pc",
              addonIds: [],
              quantity: 2,
              snapshotUnitPrice: 219,
            },
            {
              productId: "prod_oos",
              quantity: 1,
            },
          ],
        });

      expect(res.status).toBe(200);
      expect(res.body.mergedCount).toBe(1);
      expect(res.body.skippedCount).toBe(1);
      expect(res.body.cart.subtotal).toBe(438);
    });
  });
});
