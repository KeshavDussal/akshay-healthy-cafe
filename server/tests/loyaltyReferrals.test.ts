import {
  DietType,
  LoyaltyTransactionType,
  OrderStatus,
  PaymentStatus,
  ReferralStatus,
  RoleCode,
} from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAuthCookieName, signAuthToken } from "../src/lib/jwt.js";
import {
  computeMaxRedeemablePointsForOrder,
  debitLoyaltyPointsForOrder,
  normalizeLoyaltyConfig,
  processLoyaltyAndReferralOnDelivery,
  reverseRedeemedLoyaltyPointsOnCancel,
} from "../src/lib/loyalty.js";
import { PERMISSIONS } from "../src/lib/permissions.js";

const mockPrisma = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
  },
  revokedToken: {
    findUnique: vi.fn(),
  },
  loyaltyConfig: {
    findUnique: vi.fn(),
    upsert: vi.fn(),
  },
  loyaltyAccount: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
  loyaltyTransaction: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
  },
  referral: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  order: {
    findUnique: vi.fn(),
    update: vi.fn(),
    count: vi.fn(),
  },
  cart: {
    findUnique: vi.fn(),
  },
  deliveryConfig: {
    findUnique: vi.fn(),
  },
  checkoutSession: {
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  coupon: {
    findUnique: vi.fn(),
  },
  couponUsage: {
    count: vi.fn(),
  },
  customerNotification: {
    create: vi.fn(),
  },
  orderStatusHistory: {
    create: vi.fn(),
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

function makeAuthUser(
  id: string,
  role: RoleCode,
  permissions: string[],
  overrides: { fullName?: string; email?: string; phone?: string; isBlocked?: boolean } = {}
) {
  return {
    id,
    email: overrides.email ?? `${id}@akshav.test`,
    fullName: overrides.fullName ?? "Test User",
    phone: overrides.phone ?? "9876543210",
    roleId: `role-${role.toLowerCase()}`,
    isActive: true,
    isBlocked: overrides.isBlocked ?? false,
    tokenVersion: 0,
    role: {
      code: role,
      isActive: true,
      permissions: permissions.map((code) => ({
        permission: { key: code },
      })),
    },
  };
}

const DEFAULT_CONFIG_REC = {
  id: "default",
  isLoyaltyEnabled: true,
  isReferralsEnabled: true,
  pointsPerHundredInr: 5,
  pointValueInr: 1,
  minOrderForEarning: 199,
  minPointsToRedeem: 25,
  maxRedemptionPct: 25,
  maxRedeemPointsPerOrder: 500,
  referrerBonusPoints: 100,
  refereeBonusPoints: 50,
  minRefereeOrderAmount: 249,
  maxReferralsPerUser: 25,
};

describe("Loyalty & Referral System", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
    mockPrisma.loyaltyConfig.findUnique.mockResolvedValue(DEFAULT_CONFIG_REC);
    mockPrisma.deliveryConfig.findUnique.mockResolvedValue(null);
    mockPrisma.$transaction.mockImplementation(
      async (arg: ((tx: typeof mockPrisma) => Promise<unknown>) | Array<Promise<unknown>>) => {
        if (typeof arg === "function") {
          return arg(mockPrisma);
        }
        return Promise.all(arg);
      }
    );
  });

  describe("Customer Loyalty Dashboard & Referral Code Generation", () => {
    it("blocks unauthenticated dashboard requests with 401", async () => {
      const app = createApp();
      const res = await request(app).get("/api/loyalty/dashboard");
      expect(res.status).toBe(401);
    });

    it("auto-provisions an account with an AKV referral code and returns ledger + referrals", async () => {
      const app = createApp();
      const customerId = "cust-priya";

      mockPrisma.user.findUnique
        .mockResolvedValueOnce(
          makeAuthUser(customerId, RoleCode.CUSTOMER, [], { fullName: "Priya Nair" })
        )
        .mockResolvedValueOnce({
          id: customerId,
          fullName: "Priya Nair",
          email: "priya@akshav.test",
          phone: "9876543210",
        });

      mockPrisma.loyaltyAccount.findUnique.mockResolvedValueOnce(null); // initial lookup triggers creation

      mockPrisma.loyaltyAccount.create.mockResolvedValueOnce({
        id: "loy-acc-1",
        userId: customerId,
        pointsBalance: 0,
        lifetimeEarned: 0,
        lifetimeRedeemed: 0,
        referralCode: "AKVPRIYA1",
      });

      mockPrisma.loyaltyTransaction.findMany.mockResolvedValueOnce([]);
      mockPrisma.referral.findMany.mockResolvedValueOnce([
        {
          id: "ref-1",
          referrerUserId: customerId,
          referredUserId: "cust-arjun",
          referralCodeUsed: "AKVPRIYA1",
          status: ReferralStatus.QUALIFIED_REWARDED,
          qualifyingOrderNumber: "AKV-20261207-111111",
          referrerRewardPoints: 100,
          refereeRewardPoints: 50,
          qualifiedAt: new Date("2026-12-06T10:00:00Z"),
          fraudReason: null,
          referred: {
            id: "cust-arjun",
            fullName: "Arjun Verma",
            createdAt: new Date("2026-12-05T10:00:00Z"),
          },
        },
      ]);
      mockPrisma.referral.findUnique.mockResolvedValueOnce(null);

      const res = await request(app)
        .get("/api/loyalty/dashboard")
        .set("Cookie", cookieFor(customerId, RoleCode.CUSTOMER));

      expect(res.status).toBe(200);
      expect(res.body.account.referralCode).toBe("AKVPRIYA1");
      expect(res.body.referrals.totalInvited).toBe(1);
      expect(res.body.referrals.qualifiedCount).toBe(1);
      expect(res.body.referrals.totalBonusEarned).toBe(100);
    });
  });

  describe("Referral Tracking & Anti-Fraud Prevention", () => {
    it("rejects self-referral attempts with 400", async () => {
      const app = createApp();
      const customerId = "cust-self";

      mockPrisma.user.findUnique
        .mockResolvedValueOnce(makeAuthUser(customerId, RoleCode.CUSTOMER, []))
        .mockResolvedValueOnce({
          id: customerId,
          email: "self@akshav.test",
          phone: "9876543210",
          isBlocked: false,
          fullName: "Self User",
        });

      mockPrisma.referral.findUnique.mockResolvedValueOnce(null);
      mockPrisma.order.count.mockResolvedValueOnce(0);
      mockPrisma.loyaltyAccount.findUnique.mockResolvedValueOnce({
        id: "loy-self",
        userId: customerId,
        referralCode: "AKVSELF99",
        user: {
          id: customerId,
          email: "self@akshav.test",
          phone: "9876543210",
          isBlocked: false,
          fullName: "Self User",
        },
      });

      const res = await request(app)
        .post("/api/loyalty/referral/apply")
        .set("Cookie", cookieFor(customerId, RoleCode.CUSTOMER))
        .send({ referralCode: "AKVSELF99" });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/self-referral/i);
    });

    it("rejects referral if referrer & referee share the same phone number (duplicate account fraud)", async () => {
      const app = createApp();
      const refereeId = "cust-referee-dup";

      mockPrisma.user.findUnique
        .mockResolvedValueOnce(makeAuthUser(refereeId, RoleCode.CUSTOMER, []))
        .mockResolvedValueOnce({
          id: refereeId,
          email: "newalt@akshav.test",
          phone: "9811122233",
          isBlocked: false,
          fullName: "Alt Account",
        });

      mockPrisma.referral.findUnique.mockResolvedValueOnce(null);
      mockPrisma.order.count.mockResolvedValueOnce(0);
      mockPrisma.loyaltyAccount.findUnique.mockResolvedValueOnce({
        id: "loy-owner",
        userId: "cust-original",
        referralCode: "AKVORIG88",
        user: {
          id: "cust-original",
          email: "orig@akshav.test",
          phone: "9811122233",
          isBlocked: false,
          fullName: "Original Account",
        },
      });

      const res = await request(app)
        .post("/api/loyalty/referral/apply")
        .set("Cookie", cookieFor(refereeId, RoleCode.CUSTOMER))
        .send({ referralCode: "AKVORIG88" });

      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/duplicate contact details/i);
    });

    it("rejects applying a referral code after customer already has a non-cancelled order", async () => {
      const app = createApp();
      const customerId = "cust-existing-buyer";

      mockPrisma.user.findUnique
        .mockResolvedValueOnce(makeAuthUser(customerId, RoleCode.CUSTOMER, []))
        .mockResolvedValueOnce({
          id: customerId,
          email: "buyer@akshav.test",
          phone: "9822233344",
          isBlocked: false,
          fullName: "Existing Buyer",
        });

      mockPrisma.referral.findUnique.mockResolvedValueOnce(null);
      mockPrisma.order.count.mockResolvedValueOnce(2);
      mockPrisma.loyaltyAccount.findUnique.mockResolvedValueOnce({
        id: "loy-friend",
        userId: "cust-friend",
        referralCode: "AKVFRIEND1",
        user: {
          id: "cust-friend",
          email: "friend@akshav.test",
          phone: "9899988877",
          isBlocked: false,
          fullName: "Friend",
        },
      });

      const res = await request(app)
        .post("/api/loyalty/referral/apply")
        .set("Cookie", cookieFor(customerId, RoleCode.CUSTOMER))
        .send({ referralCode: "AKVFRIEND1" });

      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/before placing your first order/i);
    });

    it("links a valid referral as PENDING (no instant rewards until first qualifying delivery)", async () => {
      const app = createApp();
      const newUserId = "cust-brandnew";

      mockPrisma.user.findUnique
        .mockResolvedValueOnce(makeAuthUser(newUserId, RoleCode.CUSTOMER, []))
        .mockResolvedValueOnce({
          id: newUserId,
          email: "brandnew@akshav.test",
          phone: "9844455566",
          isBlocked: false,
          fullName: "Brand New",
        });

      mockPrisma.referral.findUnique.mockResolvedValueOnce(null);
      mockPrisma.order.count.mockResolvedValueOnce(0);
      mockPrisma.loyaltyAccount.findUnique.mockResolvedValueOnce({
        id: "loy-ref",
        userId: "cust-referrer",
        referralCode: "AKVPRIYA1",
        user: {
          id: "cust-referrer",
          email: "priya@akshav.test",
          phone: "9876543210",
          isBlocked: false,
          fullName: "Priya",
        },
      });
      mockPrisma.referral.count.mockResolvedValueOnce(2);
      mockPrisma.referral.create.mockResolvedValueOnce({
        id: "ref-new-1",
        referrerUserId: "cust-referrer",
        referredUserId: newUserId,
        referralCodeUsed: "AKVPRIYA1",
        status: ReferralStatus.PENDING,
      });

      const res = await request(app)
        .post("/api/loyalty/referral/apply")
        .set("Cookie", cookieFor(newUserId, RoleCode.CUSTOMER))
        .send({ referralCode: "akvpriya1" });

      expect(res.status).toBe(201);
      expect(res.body.referral.status).toBe(ReferralStatus.PENDING);
    });
  });

  describe("Checkout Points Redemption, Caps & Concurrency Protection", () => {
    it("computes strict max redeemable caps from % limit, per-order limit, and balance", () => {
      const config = normalizeLoyaltyConfig(DEFAULT_CONFIG_REC);
      // 25% of ₹400 = ₹100 => max 100 pts even though balance is 400 pts
      const capped = computeMaxRedeemablePointsForOrder({
        pointsBalance: 400,
        netSubtotalAfterCoupon: 400,
        config,
      });
      expect(capped).toEqual({ maxPointsAllowed: 100, maxDiscountInr: 100 });
    });

    it("validates checkout redemption server-side and updates checkout draft pricing", async () => {
      const app = createApp();
      const userId = "cust-redeemer";

      mockPrisma.user.findUnique.mockResolvedValueOnce(makeAuthUser(userId, RoleCode.CUSTOMER, []));
      mockPrisma.cart.findUnique.mockResolvedValueOnce({
        id: "cart-1",
        userId,
        items: [
          {
            id: "ci-1",
            productId: "prod-1",
            quantity: 2,
            configSignature: "base::none",
            variantId: null,
            addonIds: [],
            snapshotUnitPrice: 200,
            product: {
              id: "prod-1",
              name: "Protein Bowl",
              slug: "protein-bowl",
              imageUrl: "/bowl.jpg",
              dietType: DietType.VEG,
              isActive: true,
              isAvailable: true,
              basePrice: 200,
              discountedPrice: null,
              category: { name: "Bowls", slug: "bowls", isActive: true },
              variants: [],
              addons: [],
            },
            variant: null,
          },
        ],
      });
      mockPrisma.checkoutSession.findUnique.mockResolvedValueOnce({
        id: "draft-1",
        userId,
        couponCode: null,
      });
      mockPrisma.loyaltyAccount.findUnique.mockResolvedValueOnce({
        id: "acc-redeem",
        userId,
        pointsBalance: 200,
        lifetimeEarned: 200,
        lifetimeRedeemed: 0,
        referralCode: "AKVREDEEM",
      });
      mockPrisma.checkoutSession.update.mockResolvedValueOnce({});

      // 2 * 200 = ₹400 subtotal => max 25% = 100 pts; requesting 80 pts succeeds
      const okRes = await request(app)
        .post("/api/checkout/loyalty/validate")
        .set("Cookie", cookieFor(userId, RoleCode.CUSTOMER))
        .send({ redeemPoints: 80, fulfillmentType: "DELIVERY" });

      expect(okRes.status).toBe(200);
      expect(okRes.body.redeemPoints).toBe(80);
      expect(okRes.body.loyaltyDiscount).toBe(80);
      expect(okRes.body.pricing.payableTotal).toBe(355); // 400 - 80 + 35 default delivery fee
    });

    it("prevents race-condition double spend when atomic conditional balance debit returns count = 0", async () => {
      mockPrisma.loyaltyAccount.findUnique.mockResolvedValueOnce({
        id: "acc-race",
        userId: "cust-race",
        pointsBalance: 100,
      });
      mockPrisma.loyaltyAccount.updateMany.mockResolvedValueOnce({ count: 0 });

      await expect(
        debitLoyaltyPointsForOrder({
          tx: mockPrisma as unknown as Parameters<typeof debitLoyaltyPointsForOrder>[0]["tx"],
          userId: "cust-race",
          orderId: "ord-race",
          orderNumber: "AKV-20261207-999999",
          redeemPoints: 100,
          loyaltyDiscount: 100,
        })
      ).rejects.toThrow(/concurrent checkout/i);

      expect(mockPrisma.loyaltyTransaction.create).not.toHaveBeenCalled();
    });
  });

  describe("Delivery Settlement, Referral Unlock, Idempotency & Cancellation Reversal", () => {
    it("awards order points, unlocks referral rewards on first qualifying delivery, and ignores duplicates", async () => {
      const txMock = mockPrisma as unknown as Parameters<
        typeof processLoyaltyAndReferralOnDelivery
      >[0]["tx"];

      // Net qualifying subtotal = 500 - 50 - 50 = 400 => floor(400 / 100) * 5 = 20 pts
      mockPrisma.order.findUnique.mockResolvedValueOnce({
        id: "ord-deliv-1",
        orderNumber: "AKV-20261207-555555",
        userId: "cust-new",
        status: OrderStatus.DELIVERED,
        paymentStatus: PaymentStatus.PAID,
        subtotal: 500,
        couponDiscount: 50,
        loyaltyDiscount: 50,
        customerPhone: "9812345678",
        user: {
          id: "cust-new",
          fullName: "New Customer",
          phone: "9812345678",
          isBlocked: false,
        },
      });
      mockPrisma.loyaltyTransaction.findFirst.mockResolvedValueOnce(null);
      mockPrisma.loyaltyAccount.findUnique
        .mockResolvedValueOnce({ id: "acc-new", userId: "cust-new", pointsBalance: 0 }) // earn ensureLoyaltyAccount
        .mockResolvedValueOnce({ id: "acc-ref", userId: "cust-ref", pointsBalance: 40 }) // referrer ensure
        .mockResolvedValueOnce({ id: "acc-new", userId: "cust-new", pointsBalance: 20 }); // referee ensure
      mockPrisma.loyaltyAccount.update
        .mockResolvedValueOnce({ id: "acc-new", pointsBalance: 20 }) // +20 earned
        .mockResolvedValueOnce({ id: "acc-ref", pointsBalance: 140 }) // +100 referrer bonus
        .mockResolvedValueOnce({ id: "acc-new", pointsBalance: 70 }); // +50 referee bonus
      mockPrisma.referral.findUnique.mockResolvedValueOnce({
        id: "ref-pending",
        referrerUserId: "cust-ref",
        referredUserId: "cust-new",
        status: ReferralStatus.PENDING,
        referrer: {
          id: "cust-ref",
          fullName: "Referrer",
          phone: "9899999999",
          isBlocked: false,
        },
      });

      const firstRun = await processLoyaltyAndReferralOnDelivery({
        tx: txMock,
        orderId: "ord-deliv-1",
      });

      expect(firstRun).toEqual({ earnedPoints: 20, referralRewarded: true });
      expect(mockPrisma.order.update).toHaveBeenCalledWith({
        where: { id: "ord-deliv-1" },
        data: { loyaltyPointsEarned: 20 },
      });
      expect(mockPrisma.referral.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "ref-pending" },
          data: expect.objectContaining({
            status: ReferralStatus.QUALIFIED_REWARDED,
            referrerRewardPoints: 100,
            refereeRewardPoints: 50,
          }),
        })
      );

      // Replay idempotency check: second invocation sees existing EARN_ORDER & QUALIFIED_REWARDED referral
      mockPrisma.order.findUnique.mockResolvedValueOnce({
        id: "ord-deliv-1",
        orderNumber: "AKV-20261207-555555",
        userId: "cust-new",
        status: OrderStatus.DELIVERED,
        paymentStatus: PaymentStatus.PAID,
        subtotal: 500,
        couponDiscount: 50,
        loyaltyDiscount: 50,
        customerPhone: "9812345678",
        user: {
          id: "cust-new",
          fullName: "New Customer",
          phone: "9812345678",
          isBlocked: false,
        },
      });
      mockPrisma.loyaltyTransaction.findFirst.mockResolvedValueOnce({ id: "already-earned" });
      mockPrisma.referral.findUnique.mockResolvedValueOnce({
        id: "ref-pending",
        status: ReferralStatus.QUALIFIED_REWARDED,
        referrer: { id: "cust-ref", fullName: "Referrer", phone: "9899999999", isBlocked: false },
      });

      const secondRun = await processLoyaltyAndReferralOnDelivery({
        tx: txMock,
        orderId: "ord-deliv-1",
      });

      expect(secondRun).toEqual({ earnedPoints: 0, referralRewarded: false });
    });

    it("refunds redeemed points cleanly once on cancellation and skips duplicates", async () => {
      const txMock = mockPrisma as unknown as Parameters<
        typeof reverseRedeemedLoyaltyPointsOnCancel
      >[0]["tx"];

      mockPrisma.order.findUnique.mockResolvedValueOnce({
        id: "ord-cancel-1",
        orderNumber: "AKV-20261207-333333",
        userId: "cust-cancel",
        loyaltyPointsRedeemed: 75,
        user: { fullName: "Cancel User" },
      });
      mockPrisma.loyaltyTransaction.findFirst.mockResolvedValueOnce(null);
      mockPrisma.loyaltyAccount.findUnique.mockResolvedValueOnce({
        id: "acc-cancel",
        userId: "cust-cancel",
        pointsBalance: 25,
      });
      mockPrisma.loyaltyAccount.update.mockResolvedValueOnce({
        id: "acc-cancel",
        pointsBalance: 100,
      });

      const refunded = await reverseRedeemedLoyaltyPointsOnCancel({
        tx: txMock,
        orderId: "ord-cancel-1",
        reason: "Customer requested cancel",
      });

      expect(refunded).toBe(75);
      expect(mockPrisma.loyaltyTransaction.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          type: LoyaltyTransactionType.REFUND_REVERSAL,
          pointsDelta: 75,
          balanceAfter: 100,
          orderId: "ord-cancel-1",
        }),
      });
    });
  });

  describe("Admin Configuration, Audit Adjustments & RBAC", () => {
    it("denies non-admin customers (403) and allows authorized admin config updates", async () => {
      const app = createApp();

      // Customer blocked with 403
      mockPrisma.user.findUnique.mockResolvedValueOnce(
        makeAuthUser("cust-1", RoleCode.CUSTOMER, [])
      );
      const denied = await request(app)
        .get("/api/admin/loyalty/overview")
        .set("Cookie", cookieFor("cust-1", RoleCode.CUSTOMER));
      expect(denied.status).toBe(403);

      // Admin without users:manage permission blocked with 403
      mockPrisma.user.findUnique.mockResolvedValueOnce(
        makeAuthUser("kitchen-1", RoleCode.ADMIN, [PERMISSIONS.ADMIN_ACCESS])
      );
      const deniedPerm = await request(app)
        .put("/api/admin/loyalty/config")
        .set("Cookie", cookieFor("kitchen-1", RoleCode.ADMIN))
        .send(DEFAULT_CONFIG_REC);
      expect(deniedPerm.status).toBe(403);

      // Authorized admin updates rules
      mockPrisma.user.findUnique.mockResolvedValueOnce(
        makeAuthUser("admin-1", RoleCode.ADMIN, [
          PERMISSIONS.ADMIN_ACCESS,
          PERMISSIONS.USERS_MANAGE,
        ])
      );
      mockPrisma.loyaltyConfig.upsert.mockResolvedValueOnce({
        ...DEFAULT_CONFIG_REC,
        pointsPerHundredInr: 10,
      });

      const okRes = await request(app)
        .put("/api/admin/loyalty/config")
        .set("Cookie", cookieFor("admin-1", RoleCode.ADMIN))
        .send({
          ...DEFAULT_CONFIG_REC,
          pointsPerHundredInr: 10,
        });

      expect(okRes.status).toBe(200);
      expect(okRes.body.config.pointsPerHundredInr).toBe(10);
    });

    it("records auditable admin point adjustments and prevents negative balances", async () => {
      const app = createApp();
      const adminAuth = makeAuthUser("admin-1", RoleCode.ADMIN, [
        PERMISSIONS.ADMIN_ACCESS,
        PERMISSIONS.USERS_MANAGE,
      ]);

      // Reject deduction larger than balance
      mockPrisma.user.findUnique
        .mockResolvedValueOnce(adminAuth)
        .mockResolvedValueOnce({ id: "cust-low", fullName: "Low Balance" });
      mockPrisma.loyaltyAccount.findUnique.mockResolvedValueOnce({
        id: "acc-low",
        userId: "cust-low",
        pointsBalance: 10,
      });

      const overDeduct = await request(app)
        .post("/api/admin/loyalty/adjust")
        .set("Cookie", cookieFor("admin-1", RoleCode.ADMIN))
        .send({ userId: "cust-low", pointsDelta: -50, reason: "Duplicate credit correction" });
      expect(overDeduct.status).toBe(409);

      // Valid positive adjustment creates audit entry
      mockPrisma.user.findUnique
        .mockResolvedValueOnce(adminAuth)
        .mockResolvedValueOnce({ id: "cust-ok", fullName: "Priya" });
      mockPrisma.loyaltyAccount.findUnique.mockResolvedValueOnce({
        id: "acc-ok",
        userId: "cust-ok",
        pointsBalance: 100,
      });
      mockPrisma.loyaltyAccount.update.mockResolvedValueOnce({
        id: "acc-ok",
        pointsBalance: 150,
      });
      mockPrisma.loyaltyTransaction.create.mockResolvedValueOnce({
        id: "tx-adj-1",
        type: LoyaltyTransactionType.ADMIN_ADJUSTMENT,
        pointsDelta: 50,
        balanceAfter: 150,
        description: "Goodwill recovery bonus",
      });

      const okAdj = await request(app)
        .post("/api/admin/loyalty/adjust")
        .set("Cookie", cookieFor("admin-1", RoleCode.ADMIN))
        .send({ userId: "cust-ok", pointsDelta: 50, reason: "Goodwill recovery bonus" });

      expect(okAdj.status).toBe(201);
      expect(okAdj.body.transaction.pointsDelta).toBe(50);
    });
  });
});
