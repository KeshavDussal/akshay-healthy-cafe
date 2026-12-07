import { CouponDiscountType, OrderStatus, Prisma, PrismaClient } from "@prisma/client";
import { AppError } from "../middleware/errorHandler.js";

export type DbClient = PrismaClient | Prisma.TransactionClient;

export type CouponLifecycleStatus = "ACTIVE" | "SCHEDULED" | "EXPIRED" | "DISABLED" | "EXHAUSTED";

export interface EvaluableCartItem {
  productId: string;
  productName?: string;
  lineTotal: number;
  isAvailable: boolean;
}

export interface AppliedCouponSummary {
  id: string;
  code: string;
  title: string;
  description: string | null;
  discountType: CouponDiscountType;
  discountValue: number;
  maxDiscountAmount: number | null;
  minOrderAmount: number;
  isFirstOrderOnly: boolean;
  isStackable: boolean;
  productSpecific: boolean;
  applicableProductNames: string[];
  eligibleSubtotal: number;
  discountAmount: number;
}

export interface CouponEvaluationResult {
  couponId: string;
  couponCode: string;
  discountAmount: number;
  eligibleSubtotal: number;
  summary: AppliedCouponSummary;
}

export interface CheckoutCouponOffer {
  id: string;
  code: string;
  title: string;
  description: string | null;
  discountType: CouponDiscountType;
  discountValue: number;
  maxDiscountAmount: number | null;
  minOrderAmount: number;
  isFirstOrderOnly: boolean;
  isStackable: boolean;
  productSpecific: boolean;
  applicableProductNames: string[];
  expiresAt: Date | null;
  isEligible: boolean;
  ineligibleReason: string | null;
  estimatedDiscount: number;
}

export function normalizeCouponCode(raw: string): string {
  return raw.trim().toUpperCase();
}

/**
 * Enforces single-coupon policy and rejects attempts to apply or combine multiple
 * incompatible coupon codes (e.g., arrays with >1 code, comma/semicolon/whitespace separated lists).
 */
export function parseSingleCouponCodeInput(input: {
  couponCode?: unknown;
  couponCodes?: unknown;
}): string | null {
  if (Array.isArray(input.couponCodes)) {
    const cleaned = input.couponCodes
      .map((c) => (typeof c === "string" ? normalizeCouponCode(c) : ""))
      .filter(Boolean);
    const unique = Array.from(new Set(cleaned));
    if (unique.length > 1) {
      throw new AppError(
        "Multiple coupons cannot be stacked on one order. Remove the active coupon before applying another.",
        409
      );
    }
    if (unique.length === 1 && (input.couponCode === undefined || input.couponCode === null)) {
      input = { ...input, couponCode: unique[0] };
    }
  }

  if (input.couponCode === undefined || input.couponCode === null) {
    return null;
  }

  if (typeof input.couponCode !== "string") {
    throw new AppError("Invalid coupon code format.", 400);
  }

  const normalized = normalizeCouponCode(input.couponCode);
  if (!normalized) {
    return null;
  }

  if (/[,;+\s&|]/.test(normalized)) {
    throw new AppError(
      "Only one promotional coupon can be applied per order. Multiple or combined codes are not allowed.",
      409
    );
  }

  if (!/^[A-Z0-9_-]{3,32}$/.test(normalized)) {
    throw new AppError(
      "Coupon code must be 3–32 characters using letters, numbers, hyphens, or underscores.",
      400
    );
  }

  return normalized;
}

export function getCouponLifecycleStatus(
  coupon: {
    isActive: boolean;
    startsAt: Date | null;
    expiresAt: Date | null;
    usageLimit: number | null;
    usageCount: number;
  },
  now = new Date()
): CouponLifecycleStatus {
  if (!coupon.isActive) return "DISABLED";
  if (coupon.expiresAt && coupon.expiresAt < now) return "EXPIRED";
  if (coupon.startsAt && coupon.startsAt > now) return "SCHEDULED";
  if (coupon.usageLimit !== null && coupon.usageCount >= coupon.usageLimit) return "EXHAUSTED";
  return "ACTIVE";
}

export function computeCouponDiscountAmount(params: {
  discountType: CouponDiscountType;
  discountValue: number;
  maxDiscountAmount: number | null;
  eligibleSubtotal: number;
  cartSubtotal: number;
}): number {
  const { discountType, discountValue, maxDiscountAmount, eligibleSubtotal, cartSubtotal } = params;
  if (eligibleSubtotal <= 0 || cartSubtotal <= 0) {
    return 0;
  }

  let rawDiscount =
    discountType === CouponDiscountType.PERCENTAGE
      ? Math.round((eligibleSubtotal * discountValue) / 100)
      : discountValue;

  if (maxDiscountAmount !== null && maxDiscountAmount > 0) {
    rawDiscount = Math.min(rawDiscount, maxDiscountAmount);
  }

  return Math.max(0, Math.min(rawDiscount, eligibleSubtotal, cartSubtotal));
}

export async function validateAndEvaluateCoupon(params: {
  db: DbClient;
  userId: string;
  rawCouponCode: unknown;
  rawCouponCodes?: unknown;
  replaceExistingCode?: unknown;
  cartItems: EvaluableCartItem[];
  cartSubtotal: number;
  now?: Date;
}): Promise<CouponEvaluationResult> {
  const {
    db,
    userId,
    rawCouponCode,
    rawCouponCodes,
    replaceExistingCode,
    cartItems,
    cartSubtotal,
    now = new Date(),
  } = params;

  const code = parseSingleCouponCodeInput({
    couponCode: rawCouponCode,
    couponCodes: rawCouponCodes,
  });

  if (!code) {
    throw new AppError("Please enter a coupon code.", 400);
  }

  // Explicitly block silent stacking if a caller sends an active existing code that differs
  if (typeof replaceExistingCode === "string" && replaceExistingCode.trim().length > 0) {
    const existingNorm = normalizeCouponCode(replaceExistingCode);
    if (existingNorm !== code) {
      throw new AppError(
        `Coupon "${existingNorm}" is already applied. Remove it first before applying "${code}".`,
        409
      );
    }
  }

  const coupon = await db.coupon.findUnique({
    where: { code },
    include: {
      applicableProducts: {
        include: {
          product: {
            select: { id: true, name: true, slug: true },
          },
        },
      },
    },
  });

  if (!coupon) {
    throw new AppError(`Coupon code "${code}" is invalid or does not exist.`, 404);
  }

  if (!coupon.isActive) {
    throw new AppError(`Coupon "${coupon.code}" is currently disabled.`, 400);
  }

  if (coupon.startsAt && coupon.startsAt > now) {
    throw new AppError(
      `Coupon "${coupon.code}" is not active yet. Starts on ${coupon.startsAt.toLocaleDateString("en-IN", { dateStyle: "medium" })}.`,
      400
    );
  }

  if (coupon.expiresAt && coupon.expiresAt < now) {
    throw new AppError(`Coupon "${coupon.code}" has expired.`, 400);
  }

  if (coupon.usageLimit !== null && coupon.usageCount >= coupon.usageLimit) {
    throw new AppError(`Coupon "${coupon.code}" has reached its total redemption limit.`, 409);
  }

  if (coupon.perUserLimit !== null) {
    const userRedemptions = await db.couponUsage.count({
      where: {
        couponId: coupon.id,
        userId,
      },
    });
    if (userRedemptions >= coupon.perUserLimit) {
      throw new AppError(
        `You have already used coupon "${coupon.code}" the maximum allowed ${coupon.perUserLimit} time${coupon.perUserLimit === 1 ? "" : "s"}.`,
        409
      );
    }
  }

  if (coupon.isFirstOrderOnly) {
    const previousValidOrders = await db.order.count({
      where: {
        userId,
        status: {
          notIn: [OrderStatus.CANCELLED, OrderStatus.REJECTED],
        },
      },
    });
    if (previousValidOrders > 0) {
      throw new AppError(
        `Coupon "${coupon.code}" is valid only on your first order with Akshav Healthy Cafe.`,
        400
      );
    }
  }

  if (cartSubtotal <= 0) {
    throw new AppError("Add items to your cart before applying a coupon.", 400);
  }

  if (cartSubtotal < coupon.minOrderAmount) {
    const shortfall = coupon.minOrderAmount - cartSubtotal;
    throw new AppError(
      `Minimum order amount of ₹${coupon.minOrderAmount} is required for "${coupon.code}". Add ₹${shortfall} more to qualify.`,
      400
    );
  }

  const availableItems = cartItems.filter((item) => item.isAvailable);
  const applicableProductIds = new Set(coupon.applicableProducts.map((ap) => ap.productId));
  const applicableProductNames = coupon.applicableProducts.map((ap) => ap.product.name);
  const isProductSpecific = applicableProductIds.size > 0;

  let eligibleSubtotal = cartSubtotal;
  if (isProductSpecific) {
    const matchingItems = availableItems.filter((item) => applicableProductIds.has(item.productId));
    if (matchingItems.length === 0) {
      const sampleNames = applicableProductNames.slice(0, 3).join(", ");
      const suffix = applicableProductNames.length > 3 ? ", and more" : "";
      throw new AppError(
        `"${coupon.code}" is valid only on selected dishes (${sampleNames}${suffix}). Add an eligible item to apply it.`,
        400
      );
    }
    eligibleSubtotal = matchingItems.reduce((sum, item) => sum + item.lineTotal, 0);
  }

  const discountAmount = computeCouponDiscountAmount({
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    maxDiscountAmount: coupon.maxDiscountAmount,
    eligibleSubtotal,
    cartSubtotal,
  });

  if (discountAmount <= 0) {
    throw new AppError(`Coupon "${coupon.code}" provides ₹0 discount for this cart.`, 400);
  }

  return {
    couponId: coupon.id,
    couponCode: coupon.code,
    discountAmount,
    eligibleSubtotal,
    summary: {
      id: coupon.id,
      code: coupon.code,
      title: coupon.title,
      description: coupon.description,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      maxDiscountAmount: coupon.maxDiscountAmount,
      minOrderAmount: coupon.minOrderAmount,
      isFirstOrderOnly: coupon.isFirstOrderOnly,
      isStackable: coupon.isStackable,
      productSpecific: isProductSpecific,
      applicableProductNames,
      eligibleSubtotal,
      discountAmount,
    },
  };
}

/**
 * Lists currently active coupons for the Checkout drawer so customers can inspect
 * eligible offers or see why an offer doesn't yet qualify.
 */
export async function listCheckoutAvailableOffers(params: {
  db: DbClient;
  userId: string;
  cartItems: EvaluableCartItem[];
  cartSubtotal: number;
  now?: Date;
}): Promise<CheckoutCouponOffer[]> {
  const { db, userId, cartItems, cartSubtotal, now = new Date() } = params;

  const couponDelegate = (db as Partial<PrismaClient>).coupon;
  if (!couponDelegate?.findMany) {
    return [];
  }

  const coupons = await couponDelegate.findMany({
    where: {
      isActive: true,
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ expiresAt: null }, { expiresAt: { gte: now } }] },
      ],
    },
    include: {
      applicableProducts: {
        include: {
          product: {
            select: { id: true, name: true },
          },
        },
      },
    },
    orderBy: [{ isFirstOrderOnly: "desc" }, { discountValue: "desc" }, { createdAt: "desc" }],
  });

  if (coupons.length === 0) {
    return [];
  }

  const couponIds = coupons.map((c) => c.id);
  const couponUsageDelegate = (db as Partial<PrismaClient>).couponUsage;
  const orderDelegate = (db as Partial<PrismaClient>).order;

  const [priorOrdersCount, userUsages] = await Promise.all([
    orderDelegate?.count
      ? orderDelegate.count({
          where: {
            userId,
            status: { notIn: [OrderStatus.CANCELLED, OrderStatus.REJECTED] },
          },
        })
      : Promise.resolve(0),
    couponUsageDelegate?.findMany
      ? couponUsageDelegate.findMany({
          where: {
            userId,
            couponId: { in: couponIds },
          },
          select: { couponId: true },
        })
      : Promise.resolve([]),
  ]);

  const usageCountByCoupon = new Map<string, number>();
  for (const row of userUsages) {
    usageCountByCoupon.set(row.couponId, (usageCountByCoupon.get(row.couponId) ?? 0) + 1);
  }

  const availableItems = cartItems.filter((item) => item.isAvailable);

  return coupons
    .filter((coupon) => coupon.usageLimit === null || coupon.usageCount < coupon.usageLimit)
    .map((coupon) => {
      const applicableProductIds = new Set(coupon.applicableProducts.map((p) => p.productId));
      const applicableProductNames = coupon.applicableProducts.map((p) => p.product.name);
      const isProductSpecific = applicableProductIds.size > 0;

      const userUsed = usageCountByCoupon.get(coupon.id) ?? 0;
      let ineligibleReason: string | null = null;

      if (coupon.perUserLimit !== null && userUsed >= coupon.perUserLimit) {
        ineligibleReason = "Usage limit reached for your account.";
      } else if (coupon.isFirstOrderOnly && priorOrdersCount > 0) {
        ineligibleReason = "Valid on your first order only.";
      } else if (cartSubtotal < coupon.minOrderAmount) {
        ineligibleReason = `Add ₹${coupon.minOrderAmount - cartSubtotal} more (Min ₹${coupon.minOrderAmount}).`;
      }

      const matchingItems = isProductSpecific
        ? availableItems.filter((item) => applicableProductIds.has(item.productId))
        : availableItems;

      if (!ineligibleReason && isProductSpecific && matchingItems.length === 0) {
        ineligibleReason = `Requires ${applicableProductNames.slice(0, 2).join(" or ")}.`;
      }

      const eligibleSubtotal = isProductSpecific
        ? matchingItems.reduce((sum, i) => sum + i.lineTotal, 0)
        : cartSubtotal;

      const estimatedDiscount = ineligibleReason
        ? 0
        : computeCouponDiscountAmount({
            discountType: coupon.discountType,
            discountValue: coupon.discountValue,
            maxDiscountAmount: coupon.maxDiscountAmount,
            eligibleSubtotal,
            cartSubtotal,
          });

      return {
        id: coupon.id,
        code: coupon.code,
        title: coupon.title,
        description: coupon.description,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
        maxDiscountAmount: coupon.maxDiscountAmount,
        minOrderAmount: coupon.minOrderAmount,
        isFirstOrderOnly: coupon.isFirstOrderOnly,
        isStackable: coupon.isStackable,
        productSpecific: isProductSpecific,
        applicableProductNames,
        expiresAt: coupon.expiresAt,
        isEligible: ineligibleReason === null && estimatedDiscount > 0,
        ineligibleReason,
        estimatedDiscount,
      };
    });
}
