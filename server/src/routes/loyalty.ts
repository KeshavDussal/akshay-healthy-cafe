import { RoleCode } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import {
  applyReferralCodeForUser,
  ensureLoyaltyAccount,
  normalizeLoyaltyConfig,
} from "../lib/loyalty.js";
import { prisma } from "../lib/prisma.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/errorHandler.js";

const router = Router();
router.use(authenticate, requireRole(RoleCode.CUSTOMER, RoleCode.ADMIN));

const applyReferralBodySchema = z.object({
  referralCode: z.string().trim().min(4, "Enter a valid referral code.").max(24),
});

// GET /api/loyalty/dashboard — customer loyalty balance, earning rules, ledger & referral tracking
router.get(
  "/dashboard",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;

    const [user, configRecord] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, fullName: true, email: true, phone: true },
      }),
      prisma.loyaltyConfig.findUnique({ where: { id: "default" } }),
    ]);

    const config = normalizeLoyaltyConfig(configRecord);
    const account = await ensureLoyaltyAccount(prisma, userId, user?.fullName ?? "GUEST");

    const [transactions, referralsMade, referredBy] = await Promise.all([
      prisma.loyaltyTransaction.findMany({
        where: { userId },
        orderBy: [{ createdAt: "desc" }],
        take: 50,
      }),
      prisma.referral.findMany({
        where: { referrerUserId: userId },
        include: {
          referred: {
            select: { id: true, fullName: true, createdAt: true },
          },
        },
        orderBy: [{ createdAt: "desc" }],
      }),
      prisma.referral.findUnique({
        where: { referredUserId: userId },
        include: {
          referrer: {
            select: { fullName: true },
          },
        },
      }),
    ]);

    res.json({
      account: {
        id: account.id,
        pointsBalance: account.pointsBalance,
        estimatedValueInr: Math.floor(account.pointsBalance * config.pointValueInr),
        lifetimeEarned: account.lifetimeEarned,
        lifetimeRedeemed: account.lifetimeRedeemed,
        referralCode: account.referralCode,
      },
      config,
      transactions,
      referrals: {
        totalInvited: referralsMade.length,
        qualifiedCount: referralsMade.filter((r) => r.status === "QUALIFIED_REWARDED").length,
        pendingCount: referralsMade.filter((r) => r.status === "PENDING").length,
        totalBonusEarned: referralsMade.reduce((sum, r) => sum + r.referrerRewardPoints, 0),
        referredBy: referredBy
          ? {
              referralCodeUsed: referredBy.referralCodeUsed,
              referrerName: referredBy.referrer.fullName,
              status: referredBy.status,
              refereeRewardPoints: referredBy.refereeRewardPoints,
              qualifiedAt: referredBy.qualifiedAt,
            }
          : null,
        items: referralsMade.map((r) => ({
          id: r.id,
          referredName: r.referred.fullName,
          joinedAt: r.referred.createdAt,
          status: r.status,
          qualifyingOrderNumber: r.qualifyingOrderNumber,
          referrerRewardPoints: r.referrerRewardPoints,
          qualifiedAt: r.qualifiedAt,
          fraudReason: r.fraudReason,
        })),
      },
    });
  })
);

// POST /api/loyalty/referral/apply — apply a referral code if eligible (never after ordering)
router.post(
  "/referral/apply",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const { referralCode } = applyReferralBodySchema.parse(req.body ?? {});

    const createdReferral = await prisma.$transaction((tx) =>
      applyReferralCodeForUser({
        tx,
        referredUserId: userId,
        rawReferralCode: referralCode,
      })
    );

    res.status(201).json({
      message: `Referral code ${createdReferral.referralCodeUsed} linked! Bonus points unlock once your first qualifying order is delivered.`,
      referral: createdReferral,
    });
  })
);

export default router;
