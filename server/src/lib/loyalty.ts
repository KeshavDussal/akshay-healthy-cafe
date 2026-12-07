import crypto from "node:crypto";
import {
  LoyaltyTransactionType,
  OrderStatus,
  PaymentStatus,
  Prisma,
  PrismaClient,
  ReferralStatus,
} from "@prisma/client";
import { AppError } from "../middleware/errorHandler.js";

export type LoyaltyDbClient = PrismaClient | Prisma.TransactionClient;

export interface NormalizedLoyaltyConfig {
  id: string;
  isLoyaltyEnabled: boolean;
  isReferralsEnabled: boolean;
  pointsPerHundredInr: number;
  pointValueInr: number;
  minOrderForEarning: number;
  minPointsToRedeem: number;
  maxRedemptionPct: number;
  maxRedeemPointsPerOrder: number;
  referrerBonusPoints: number;
  refereeBonusPoints: number;
  minRefereeOrderAmount: number;
  maxReferralsPerUser: number;
}

export function normalizeLoyaltyConfig(
  record?: Partial<NormalizedLoyaltyConfig> | null
): NormalizedLoyaltyConfig {
  return {
    id: record?.id ?? "default",
    isLoyaltyEnabled: record?.isLoyaltyEnabled ?? true,
    isReferralsEnabled: record?.isReferralsEnabled ?? true,
    pointsPerHundredInr: record?.pointsPerHundredInr ?? 5,
    pointValueInr: record?.pointValueInr ?? 1,
    minOrderForEarning: record?.minOrderForEarning ?? 199,
    minPointsToRedeem: record?.minPointsToRedeem ?? 25,
    maxRedemptionPct: record?.maxRedemptionPct ?? 25,
    maxRedeemPointsPerOrder: record?.maxRedeemPointsPerOrder ?? 500,
    referrerBonusPoints: record?.referrerBonusPoints ?? 100,
    refereeBonusPoints: record?.refereeBonusPoints ?? 50,
    minRefereeOrderAmount: record?.minRefereeOrderAmount ?? 249,
    maxReferralsPerUser: record?.maxReferralsPerUser ?? 25,
  };
}

export function normalizeReferralCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function generateReferralCodeCandidate(fullName: string): string {
  const letters = fullName
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .slice(0, 3)
    .padEnd(3, "X");
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i += 1) {
    suffix += alphabet[crypto.randomInt(0, alphabet.length)];
  }
  return `AKV${letters}${suffix}`;
}

export async function ensureLoyaltyAccount(
  db: LoyaltyDbClient,
  userId: string,
  fullName = "GUEST"
) {
  const existing = await db.loyaltyAccount.findUnique({ where: { userId } });
  if (existing) return existing;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = generateReferralCodeCandidate(fullName);
    try {
      return await db.loyaltyAccount.create({
        data: {
          userId,
          referralCode: code,
          pointsBalance: 0,
          lifetimeEarned: 0,
          lifetimeRedeemed: 0,
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        const again = await db.loyaltyAccount.findUnique({ where: { userId } });
        if (again) return again;
        continue;
      }
      throw err;
    }
  }

  throw new AppError("Could not allocate a unique referral code. Please retry.", 500);
}

export function computeEarnedPointsForOrder(params: {
  netItemsSubtotalInr: number;
  config: NormalizedLoyaltyConfig;
}): number {
  const { netItemsSubtotalInr, config } = params;
  if (!config.isLoyaltyEnabled || netItemsSubtotalInr < config.minOrderForEarning) {
    return 0;
  }
  return Math.max(0, Math.floor((netItemsSubtotalInr * config.pointsPerHundredInr) / 100));
}

export function computeMaxRedeemablePointsForOrder(params: {
  pointsBalance: number;
  netSubtotalAfterCoupon: number;
  config: NormalizedLoyaltyConfig;
}): { maxPointsAllowed: number; maxDiscountInr: number } {
  const { pointsBalance, netSubtotalAfterCoupon, config } = params;
  if (
    !config.isLoyaltyEnabled ||
    pointsBalance < config.minPointsToRedeem ||
    netSubtotalAfterCoupon <= 0
  ) {
    return { maxPointsAllowed: 0, maxDiscountInr: 0 };
  }

  const maxPctDiscountInr = Math.floor((netSubtotalAfterCoupon * config.maxRedemptionPct) / 100);
  const maxPointsByOrderPct =
    config.pointValueInr > 0 ? Math.floor(maxPctDiscountInr / config.pointValueInr) : 0;

  const maxPointsAllowed = Math.max(
    0,
    Math.min(pointsBalance, config.maxRedeemPointsPerOrder, maxPointsByOrderPct)
  );
  const maxDiscountInr = Math.min(
    netSubtotalAfterCoupon,
    Math.floor(maxPointsAllowed * config.pointValueInr)
  );

  return { maxPointsAllowed, maxDiscountInr };
}

export async function validateCheckoutPointsRedemption(params: {
  db: LoyaltyDbClient;
  userId: string;
  requestedPoints: number;
  netSubtotalAfterCoupon: number;
}): Promise<{
  redeemPoints: number;
  loyaltyDiscount: number;
  pointsBalance: number;
  accountId: string;
}> {
  const { db, userId, requestedPoints, netSubtotalAfterCoupon } = params;

  const configRecord = await db.loyaltyConfig.findUnique({ where: { id: "default" } });
  const config = normalizeLoyaltyConfig(configRecord);
  const account = await ensureLoyaltyAccount(db, userId);

  if (requestedPoints === 0) {
    return {
      redeemPoints: 0,
      loyaltyDiscount: 0,
      pointsBalance: account.pointsBalance,
      accountId: account.id,
    };
  }

  if (!Number.isInteger(requestedPoints) || requestedPoints < 0) {
    throw new AppError("Loyalty points to redeem must be a positive whole number.", 400);
  }

  if (!config.isLoyaltyEnabled) {
    throw new AppError("Loyalty point redemption is currently paused.", 400);
  }

  if (requestedPoints < config.minPointsToRedeem) {
    throw new AppError(
      `Minimum ${config.minPointsToRedeem} points required to redeem at checkout.`,
      400
    );
  }

  if (requestedPoints > config.maxRedeemPointsPerOrder) {
    throw new AppError(
      `Maximum ${config.maxRedeemPointsPerOrder} points can be redeemed per order.`,
      400
    );
  }

  if (requestedPoints > account.pointsBalance) {
    throw new AppError(
      `Insufficient loyalty balance (${account.pointsBalance} pts available).`,
      409
    );
  }

  const { maxPointsAllowed, maxDiscountInr } = computeMaxRedeemablePointsForOrder({
    pointsBalance: account.pointsBalance,
    netSubtotalAfterCoupon,
    config,
  });

  if (requestedPoints > maxPointsAllowed) {
    throw new AppError(
      `Up to ${maxPointsAllowed} points (₹${maxDiscountInr}, ${config.maxRedemptionPct}% cap) can be applied on this order.`,
      400
    );
  }

  const loyaltyDiscount = Math.min(
    netSubtotalAfterCoupon,
    Math.floor(requestedPoints * config.pointValueInr)
  );

  return {
    redeemPoints: requestedPoints,
    loyaltyDiscount,
    pointsBalance: account.pointsBalance,
    accountId: account.id,
  };
}

export async function debitLoyaltyPointsForOrder(params: {
  tx: Prisma.TransactionClient;
  userId: string;
  orderId: string;
  orderNumber: string;
  redeemPoints: number;
  loyaltyDiscount: number;
}): Promise<void> {
  const { tx, userId, orderId, orderNumber, redeemPoints, loyaltyDiscount } = params;
  if (redeemPoints <= 0) return;

  const account = await ensureLoyaltyAccount(tx, userId);

  // Atomic conditional debit prevents race-condition double spending
  const debited = await tx.loyaltyAccount.updateMany({
    where: {
      id: account.id,
      pointsBalance: { gte: redeemPoints },
    },
    data: {
      pointsBalance: { decrement: redeemPoints },
      lifetimeRedeemed: { increment: redeemPoints },
    },
  });

  if (debited.count === 0) {
    throw new AppError("Insufficient loyalty points balance for concurrent checkout.", 409);
  }

  const updated = await tx.loyaltyAccount.findUnique({
    where: { id: account.id },
    select: { pointsBalance: true },
  });

  await tx.loyaltyTransaction.create({
    data: {
      accountId: account.id,
      userId,
      type: LoyaltyTransactionType.REDEEM_CHECKOUT,
      pointsDelta: -redeemPoints,
      balanceAfter: updated?.pointsBalance ?? 0,
      orderId,
      orderNumber,
      description: `Redeemed ${redeemPoints} points for ₹${loyaltyDiscount} off order ${orderNumber}.`,
    },
  });
}

export async function applyReferralCodeForUser(params: {
  tx: Prisma.TransactionClient;
  referredUserId: string;
  rawReferralCode: string;
}) {
  const { tx, referredUserId, rawReferralCode } = params;
  const code = normalizeReferralCode(rawReferralCode);

  if (!/^[A-Z0-9_-]{4,24}$/.test(code)) {
    throw new AppError("Invalid referral code format.", 400);
  }

  const [configRecord, referredUser, existingReferral, priorOrdersCount, referrerAccount] =
    await Promise.all([
      tx.loyaltyConfig.findUnique({ where: { id: "default" } }),
      tx.user.findUnique({
        where: { id: referredUserId },
        select: { id: true, email: true, phone: true, isBlocked: true, fullName: true },
      }),
      tx.referral.findUnique({ where: { referredUserId } }),
      tx.order.count({
        where: {
          userId: referredUserId,
          status: { notIn: [OrderStatus.CANCELLED, OrderStatus.REJECTED] },
        },
      }),
      tx.loyaltyAccount.findUnique({
        where: { referralCode: code },
        include: {
          user: {
            select: { id: true, email: true, phone: true, isBlocked: true, fullName: true },
          },
        },
      }),
    ]);

  const config = normalizeLoyaltyConfig(configRecord);
  if (!config.isReferralsEnabled) {
    throw new AppError("Referral program is currently paused.", 400);
  }

  if (!referredUser || referredUser.isBlocked) {
    throw new AppError("Account is not eligible for referrals.", 403);
  }

  if (existingReferral) {
    throw new AppError("A referral code has already been linked to your account.", 409);
  }

  if (priorOrdersCount > 0) {
    throw new AppError("Referral codes can only be applied before placing your first order.", 409);
  }

  if (!referrerAccount) {
    throw new AppError(`Referral code "${code}" does not exist.`, 404);
  }

  // Fraud prevention checks
  if (referrerAccount.userId === referredUserId) {
    throw new AppError("Self-referral is not permitted.", 400);
  }

  if (referrerAccount.user.isBlocked) {
    throw new AppError("This referral code is currently ineligible.", 403);
  }

  const sameEmail = referrerAccount.user.email.toLowerCase() === referredUser.email.toLowerCase();
  const samePhone = Boolean(
    referrerAccount.user.phone &&
    referredUser.phone &&
    referrerAccount.user.phone === referredUser.phone
  );

  if (sameEmail || samePhone) {
    throw new AppError(
      "Referral rejected: duplicate contact details detected for fraud prevention.",
      409
    );
  }

  const totalReferrerUses = await tx.referral.count({
    where: {
      referrerUserId: referrerAccount.userId,
      status: { in: [ReferralStatus.PENDING, ReferralStatus.QUALIFIED_REWARDED] },
    },
  });

  if (totalReferrerUses >= config.maxReferralsPerUser) {
    throw new AppError("This referral code has reached its maximum invitation limit.", 409);
  }

  return tx.referral.create({
    data: {
      referrerUserId: referrerAccount.userId,
      referredUserId,
      referralCodeUsed: code,
      status: ReferralStatus.PENDING,
    },
  });
}

/**
 * Credits order earning points and settles any qualifying pending referral rewards
 * strictly after an order reaches DELIVERED with a non-failed/non-refunded payment.
 */
export async function processLoyaltyAndReferralOnDelivery(params: {
  tx: Prisma.TransactionClient;
  orderId: string;
}): Promise<{ earnedPoints: number; referralRewarded: boolean }> {
  const { tx, orderId } = params;

  const order = await tx.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      orderNumber: true,
      userId: true,
      status: true,
      paymentStatus: true,
      subtotal: true,
      couponDiscount: true,
      loyaltyDiscount: true,
      customerPhone: true,
      user: { select: { id: true, fullName: true, phone: true, isBlocked: true } },
    },
  });

  if (
    !order ||
    order.status !== OrderStatus.DELIVERED ||
    order.paymentStatus === PaymentStatus.FAILED ||
    order.paymentStatus === PaymentStatus.REFUNDED ||
    order.user.isBlocked
  ) {
    return { earnedPoints: 0, referralRewarded: false };
  }

  const configRecord = await tx.loyaltyConfig.findUnique({ where: { id: "default" } });
  const config = normalizeLoyaltyConfig(configRecord);

  // 1) Award order loyalty points once (idempotent via unique orderId+type check)
  let earnedPoints = 0;
  const existingEarnTx = await tx.loyaltyTransaction.findFirst({
    where: { orderId: order.id, type: LoyaltyTransactionType.EARN_ORDER },
  });

  if (!existingEarnTx) {
    const netQualifyingSubtotal = Math.max(
      0,
      order.subtotal - order.couponDiscount - order.loyaltyDiscount
    );
    earnedPoints = computeEarnedPointsForOrder({
      netItemsSubtotalInr: netQualifyingSubtotal,
      config,
    });

    if (earnedPoints > 0) {
      const account = await ensureLoyaltyAccount(tx, order.userId, order.user.fullName);
      const updatedAccount = await tx.loyaltyAccount.update({
        where: { id: account.id },
        data: {
          pointsBalance: { increment: earnedPoints },
          lifetimeEarned: { increment: earnedPoints },
        },
      });

      await tx.loyaltyTransaction.create({
        data: {
          accountId: account.id,
          userId: order.userId,
          type: LoyaltyTransactionType.EARN_ORDER,
          pointsDelta: earnedPoints,
          balanceAfter: updatedAccount.pointsBalance,
          orderId: order.id,
          orderNumber: order.orderNumber,
          description: `Earned ${earnedPoints} loyalty points from delivered order ${order.orderNumber}.`,
        },
      });

      await tx.order.update({
        where: { id: order.id },
        data: { loyaltyPointsEarned: earnedPoints },
      });

      await tx.customerNotification.create({
        data: {
          userId: order.userId,
          orderId: order.id,
          orderNumber: order.orderNumber,
          title: `You earned ${earnedPoints} Loyalty Points!`,
          message: `Order ${order.orderNumber} was delivered — ${earnedPoints} pts added to your Akshav Rewards balance.`,
        },
      });
    }
  }

  // 2) Check pending referral eligibility for this customer's first delivered order
  let referralRewarded = false;
  if (config.isReferralsEnabled) {
    const pendingRef = await tx.referral.findUnique({
      where: { referredUserId: order.userId },
      include: {
        referrer: { select: { id: true, fullName: true, phone: true, isBlocked: true } },
      },
    });

    if (pendingRef && pendingRef.status === ReferralStatus.PENDING) {
      const sameContact = Boolean(
        pendingRef.referrer.phone &&
        (pendingRef.referrer.phone === order.user.phone ||
          pendingRef.referrer.phone === order.customerPhone)
      );

      if (pendingRef.referrer.isBlocked || sameContact) {
        await tx.referral.update({
          where: { id: pendingRef.id },
          data: {
            status: ReferralStatus.BLOCKED_FRAUD,
            fraudReason: "Blocked by anti-fraud check (shared phone or suspended account).",
          },
        });
      } else if (order.subtotal >= config.minRefereeOrderAmount) {
        const referrerAccount = await ensureLoyaltyAccount(
          tx,
          pendingRef.referrerUserId,
          pendingRef.referrer.fullName
        );
        const refereeAccount = await ensureLoyaltyAccount(tx, order.userId, order.user.fullName);

        const now = new Date();
        if (config.referrerBonusPoints > 0) {
          const updatedReferrer = await tx.loyaltyAccount.update({
            where: { id: referrerAccount.id },
            data: {
              pointsBalance: { increment: config.referrerBonusPoints },
              lifetimeEarned: { increment: config.referrerBonusPoints },
            },
          });

          await tx.loyaltyTransaction.create({
            data: {
              accountId: referrerAccount.id,
              userId: pendingRef.referrerUserId,
              type: LoyaltyTransactionType.REFERRAL_BONUS_REFERRER,
              pointsDelta: config.referrerBonusPoints,
              balanceAfter: updatedReferrer.pointsBalance,
              orderId: order.id,
              orderNumber: order.orderNumber,
              referralId: pendingRef.id,
              description: `Referral reward: ${order.user.fullName} completed qualifying order ${order.orderNumber}.`,
            },
          });

          await tx.customerNotification.create({
            data: {
              userId: pendingRef.referrerUserId,
              title: `Referral Bonus: +${config.referrerBonusPoints} Points!`,
              message: `${order.user.fullName}'s first order was delivered — you earned ${config.referrerBonusPoints} loyalty points!`,
            },
          });
        }

        if (config.refereeBonusPoints > 0) {
          const updatedReferee = await tx.loyaltyAccount.update({
            where: { id: refereeAccount.id },
            data: {
              pointsBalance: { increment: config.refereeBonusPoints },
              lifetimeEarned: { increment: config.refereeBonusPoints },
            },
          });

          await tx.loyaltyTransaction.create({
            data: {
              accountId: refereeAccount.id,
              userId: order.userId,
              type: LoyaltyTransactionType.REFERRAL_BONUS_REFEREE,
              pointsDelta: config.refereeBonusPoints,
              balanceAfter: updatedReferee.pointsBalance,
              referralId: pendingRef.id,
              description: `Welcome referral bonus for completing your first qualifying order (${order.orderNumber}).`,
            },
          });
        }

        await tx.referral.update({
          where: { id: pendingRef.id },
          data: {
            status: ReferralStatus.QUALIFIED_REWARDED,
            qualifyingOrderId: order.id,
            qualifyingOrderNumber: order.orderNumber,
            referrerRewardPoints: config.referrerBonusPoints,
            refereeRewardPoints: config.refereeBonusPoints,
            qualifiedAt: now,
          },
        });

        referralRewarded = true;
      }
    }
  }

  return { earnedPoints, referralRewarded };
}

/**
 * Refunds redeemed points back to customer if an order is cancelled or rejected,
 * and ensures zero duplicate refund transactions.
 */
export async function reverseRedeemedLoyaltyPointsOnCancel(params: {
  tx: Prisma.TransactionClient;
  orderId: string;
  reason: string;
}): Promise<number> {
  const { tx, orderId, reason } = params;

  const order = await tx.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      orderNumber: true,
      userId: true,
      loyaltyPointsRedeemed: true,
      user: { select: { fullName: true } },
    },
  });

  if (!order || order.loyaltyPointsRedeemed <= 0) {
    return 0;
  }

  const alreadyReversed = await tx.loyaltyTransaction.findFirst({
    where: { orderId: order.id, type: LoyaltyTransactionType.REFUND_REVERSAL },
  });
  if (alreadyReversed) {
    return 0;
  }

  const account = await ensureLoyaltyAccount(tx, order.userId, order.user.fullName);
  const updated = await tx.loyaltyAccount.update({
    where: { id: account.id },
    data: {
      pointsBalance: { increment: order.loyaltyPointsRedeemed },
      lifetimeEarned: { increment: order.loyaltyPointsRedeemed },
    },
  });

  await tx.loyaltyTransaction.create({
    data: {
      accountId: account.id,
      userId: order.userId,
      type: LoyaltyTransactionType.REFUND_REVERSAL,
      pointsDelta: order.loyaltyPointsRedeemed,
      balanceAfter: updated.pointsBalance,
      orderId: order.id,
      orderNumber: order.orderNumber,
      description: `Refunded ${order.loyaltyPointsRedeemed} redeemed points for order ${order.orderNumber} (${reason}).`,
    },
  });

  return order.loyaltyPointsRedeemed;
}
