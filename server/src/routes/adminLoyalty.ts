import { LoyaltyTransactionType, ReferralStatus } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { ensureLoyaltyAccount, normalizeLoyaltyConfig } from "../lib/loyalty.js";
import { PERMISSIONS } from "../lib/permissions.js";
import { prisma } from "../lib/prisma.js";
import { requirePermission } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";

const router = Router();
router.use(requirePermission(PERMISSIONS.USERS_MANAGE));

const updateConfigSchema = z.object({
  isLoyaltyEnabled: z.boolean(),
  isReferralsEnabled: z.boolean(),
  pointsPerHundredInr: z.coerce.number().int().min(0).max(50),
  pointValueInr: z.coerce.number().min(0.25).max(10),
  minOrderForEarning: z.coerce.number().int().min(0).max(10000),
  minPointsToRedeem: z.coerce.number().int().min(1).max(5000),
  maxRedemptionPct: z.coerce.number().int().min(1).max(100),
  maxRedeemPointsPerOrder: z.coerce.number().int().min(1).max(10000),
  referrerBonusPoints: z.coerce.number().int().min(0).max(5000),
  refereeBonusPoints: z.coerce.number().int().min(0).max(5000),
  minRefereeOrderAmount: z.coerce.number().int().min(0).max(10000),
  maxReferralsPerUser: z.coerce.number().int().min(1).max(500),
});

const adjustPointsSchema = z.object({
  userId: z.string().trim().min(1),
  pointsDelta: z.coerce
    .number()
    .int()
    .refine((v) => v !== 0 && Math.abs(v) <= 10000, "Adjustment must be non-zero (±10,000 max)."),
  reason: z.string().trim().min(3, "Provide a clear audit reason.").max(250),
});

// GET /api/admin/loyalty/overview — loyalty config, account balances, transactions & referrals
router.get(
  "/overview",
  asyncHandler(async (_req, res) => {
    const [configRecord, accounts, transactions, referrals] = await Promise.all([
      prisma.loyaltyConfig.findUnique({ where: { id: "default" } }),
      prisma.loyaltyAccount.findMany({
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
              phone: true,
              isBlocked: true,
            },
          },
        },
        orderBy: [{ pointsBalance: "desc" }],
        take: 100,
      }),
      prisma.loyaltyTransaction.findMany({
        include: {
          user: { select: { id: true, fullName: true, email: true } },
        },
        orderBy: [{ createdAt: "desc" }],
        take: 100,
      }),
      prisma.referral.findMany({
        include: {
          referrer: { select: { id: true, fullName: true, email: true } },
          referred: { select: { id: true, fullName: true, email: true } },
        },
        orderBy: [{ createdAt: "desc" }],
        take: 100,
      }),
    ]);

    const config = normalizeLoyaltyConfig(configRecord);
    const totalActivePoints = accounts.reduce((sum, a) => sum + a.pointsBalance, 0);
    const totalLifetimeEarned = accounts.reduce((sum, a) => sum + a.lifetimeEarned, 0);
    const totalLifetimeRedeemed = accounts.reduce((sum, a) => sum + a.lifetimeRedeemed, 0);

    res.json({
      config,
      summary: {
        totalAccounts: accounts.length,
        totalActivePoints,
        totalActiveValueInr: Math.floor(totalActivePoints * config.pointValueInr),
        totalLifetimeEarned,
        totalLifetimeRedeemed,
        totalReferrals: referrals.length,
        pendingReferrals: referrals.filter((r) => r.status === ReferralStatus.PENDING).length,
        rewardedReferrals: referrals.filter((r) => r.status === ReferralStatus.QUALIFIED_REWARDED)
          .length,
        blockedFraudReferrals: referrals.filter((r) => r.status === ReferralStatus.BLOCKED_FRAUD)
          .length,
      },
      accounts,
      transactions,
      referrals,
    });
  })
);

// PUT /api/admin/loyalty/config — update loyalty earning, redemption & referral reward rules
router.put(
  "/config",
  asyncHandler(async (req, res) => {
    const data = updateConfigSchema.parse(req.body ?? {});

    const updated = await prisma.loyaltyConfig.upsert({
      where: { id: "default" },
      update: data,
      create: {
        id: "default",
        ...data,
      },
    });

    res.json({
      message: "Loyalty & referral configuration updated.",
      config: normalizeLoyaltyConfig(updated),
    });
  })
);

// POST /api/admin/loyalty/adjust — explicit auditable admin point adjustment
router.post(
  "/adjust",
  asyncHandler(async (req, res) => {
    const adminId = req.auth!.userId;
    const { userId, pointsDelta, reason } = adjustPointsSchema.parse(req.body ?? {});

    const targetUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, fullName: true },
    });
    if (!targetUser) {
      throw new AppError("Customer account not found.", 404);
    }

    const result = await prisma.$transaction(async (tx) => {
      const account = await ensureLoyaltyAccount(tx, userId, targetUser.fullName);
      const nextBalance = account.pointsBalance + pointsDelta;
      if (nextBalance < 0) {
        throw new AppError(
          `Cannot deduct ${Math.abs(pointsDelta)} pts; customer only has ${account.pointsBalance} pts.`,
          409
        );
      }

      const updatedAccount = await tx.loyaltyAccount.update({
        where: { id: account.id },
        data: {
          pointsBalance: nextBalance,
          ...(pointsDelta > 0 ? { lifetimeEarned: { increment: pointsDelta } } : {}),
        },
      });

      const txRecord = await tx.loyaltyTransaction.create({
        data: {
          accountId: account.id,
          userId,
          type: LoyaltyTransactionType.ADMIN_ADJUSTMENT,
          pointsDelta,
          balanceAfter: updatedAccount.pointsBalance,
          description: reason,
          createdByAdminId: adminId,
        },
      });

      return { account: updatedAccount, transaction: txRecord };
    });

    res.status(201).json({
      message: `Adjusted ${targetUser.fullName}'s loyalty balance by ${pointsDelta > 0 ? `+${pointsDelta}` : pointsDelta} pts.`,
      ...result,
    });
  })
);

export default router;
