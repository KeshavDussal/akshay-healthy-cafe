import { z } from "zod";
import {
  type AppliedCouponSummary,
  type CouponEvaluationResult,
  parseSingleCouponCodeInput,
  validateAndEvaluateCoupon,
} from "./coupons.js";
import {
  getAllowedDeliveryDates,
  isAddressEligibleForDelivery,
  normalizeDeliveryConfig,
} from "./deliverySettings.js";
import { validateCheckoutPointsRedemption } from "./loyalty.js";
import { prisma } from "./prisma.js";
import { AppError } from "../middleware/errorHandler.js";
import { fetchReconciledCustomerCart } from "../routes/cart.js";

export const checkoutPayloadSchema = z
  .object({
    fulfillmentType: z.enum(["DELIVERY", "PICKUP"]).default("DELIVERY"),
    addressId: z.string().trim().min(1).nullable().optional(),
    deliveryDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid delivery date format."),
    deliverySlot: z.string().trim().min(1, "Please select a delivery time slot."),
    deliveryInstructions: z
      .union([z.string(), z.null()])
      .optional()
      .transform((val) => {
        if (val === undefined || val === null) return null;
        const trimmed = val.trim();
        return trimmed.length > 0 ? trimmed : null;
      })
      .refine(
        (val) => val === null || val.length <= 300,
        "Special delivery instructions must be 300 characters or fewer."
      ),
    couponCode: z.union([z.string(), z.null()]).optional(),
    couponCodes: z.array(z.string()).optional(),
    redeemPoints: z.coerce.number().int().min(0).optional().default(0),
  })
  .superRefine((data, ctx) => {
    if (data.fulfillmentType === "DELIVERY" && !data.addressId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["addressId"],
        message: "Please select a delivery address.",
      });
    }
  });

export type ValidatedCheckoutInput = z.infer<typeof checkoutPayloadSchema>;

export function computeCheckoutPricing(params: {
  fulfillmentType?: "DELIVERY" | "PICKUP";
  subtotal: number;
  originalSubtotal: number;
  totalSavings: number;
  minOrderAmount: number;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  couponDiscount?: number;
  appliedCoupon?: AppliedCouponSummary | null;
  loyaltyDiscount?: number;
  loyaltyPointsRedeemed?: number;
}) {
  const {
    fulfillmentType = "DELIVERY",
    subtotal,
    originalSubtotal,
    totalSavings,
    minOrderAmount,
    deliveryFee,
    freeDeliveryThreshold,
    couponDiscount = 0,
    appliedCoupon = null,
    loyaltyDiscount = 0,
    loyaltyPointsRedeemed = 0,
  } = params;

  const clampedCouponDiscount = Math.max(0, Math.min(couponDiscount, subtotal));
  const netSubtotalAfterCoupon = Math.max(0, subtotal - clampedCouponDiscount);
  const clampedLoyaltyDiscount = Math.max(0, Math.min(loyaltyDiscount, netSubtotalAfterCoupon));
  const meetsMinOrder = subtotal >= minOrderAmount;
  const amountToMinOrder = Math.max(0, minOrderAmount - subtotal);
  const isPickup = fulfillmentType === "PICKUP";
  const isFreeDelivery = isPickup || subtotal >= freeDeliveryThreshold;
  const amountToFreeDelivery = isPickup ? 0 : Math.max(0, freeDeliveryThreshold - subtotal);
  const effectiveDeliveryFee = subtotal === 0 || isPickup || isFreeDelivery ? 0 : deliveryFee;
  const payableTotal =
    Math.max(0, netSubtotalAfterCoupon - clampedLoyaltyDiscount) + effectiveDeliveryFee;

  return {
    fulfillmentType,
    originalSubtotal,
    subtotal,
    totalSavings,
    couponDiscount: clampedCouponDiscount,
    appliedCoupon,
    loyaltyDiscount: clampedLoyaltyDiscount,
    loyaltyPointsRedeemed: clampedLoyaltyDiscount > 0 ? loyaltyPointsRedeemed : 0,
    minOrderAmount,
    standardDeliveryFee: deliveryFee,
    freeDeliveryThreshold,
    deliveryFee: effectiveDeliveryFee,
    payableTotal,
    meetsMinOrder,
    amountToMinOrder,
    isFreeDelivery,
    amountToFreeDelivery,
    currency: "INR" as const,
  };
}

export async function validateCheckoutSubmission(userId: string, parsed: ValidatedCheckoutInput) {
  const [cart, configRecord, address] = await Promise.all([
    fetchReconciledCustomerCart(userId),
    prisma.deliveryConfig.findUnique({ where: { id: "default" } }),
    parsed.addressId
      ? prisma.address.findUnique({ where: { id: parsed.addressId } })
      : Promise.resolve(null),
  ]);

  const deliveryConfig = normalizeDeliveryConfig(configRecord);

  if (!deliveryConfig.isAcceptingOrders) {
    throw new AppError(
      deliveryConfig.closureReason ??
        "Akshav Healthy Cafe is temporarily paused and not accepting orders right now.",
      409
    );
  }

  if (parsed.fulfillmentType === "DELIVERY" && !deliveryConfig.isDeliveryEnabled) {
    throw new AppError(
      deliveryConfig.isPickupEnabled
        ? "Home delivery is currently unavailable. Please choose Self-Pickup."
        : "Home delivery is currently disabled.",
      409
    );
  }

  if (parsed.fulfillmentType === "PICKUP" && !deliveryConfig.isPickupEnabled) {
    throw new AppError("Self-pickup is currently unavailable.", 409);
  }

  const deliveryDates = getAllowedDeliveryDates(new Date(), deliveryConfig.operatingDays);
  const matchedDate = deliveryDates.find((d) => d.date === parsed.deliveryDate);
  if (!matchedDate) {
    throw new AppError("Selected date is outside the available 5-day ordering schedule.", 400);
  }

  if (!matchedDate.isOpen) {
    throw new AppError(
      `Kitchen is closed on ${matchedDate.dayCode}. Open days: ${deliveryConfig.operatingDays.join(", ")}.`,
      400
    );
  }

  const activeSlots = deliveryConfig.deliverySlots.filter((s) => s.isActive);
  const matchedSlot = activeSlots.find((s) => s.id === parsed.deliverySlot);
  if (!matchedSlot) {
    throw new AppError("Selected delivery time slot is invalid or currently disabled.", 400);
  }

  if (matchedSlot.sameDayOnly && !matchedDate.isToday) {
    throw new AppError("Express / ASAP delivery is only available for today's date.", 400);
  }

  if (cart.itemCount === 0) {
    throw new AppError("Your shopping cart is empty. Add items before checkout.", 400);
  }

  if (cart.hasUnavailableItems) {
    throw new AppError(
      "Your cart contains unavailable items. Please remove them in your cart first.",
      409
    );
  }

  let validatedAddress = address;
  if (parsed.fulfillmentType === "DELIVERY") {
    if (!validatedAddress) {
      throw new AppError("Selected delivery address was not found.", 404);
    }

    if (validatedAddress.userId !== userId) {
      throw new AppError("Forbidden: you can only deliver to your own saved address.", 403);
    }

    const eligibility = isAddressEligibleForDelivery(validatedAddress, deliveryConfig);
    if (!eligibility.eligible) {
      throw new AppError(
        eligibility.reason ?? "Selected address is outside our delivery zone.",
        400
      );
    }
  } else {
    validatedAddress = null;
  }

  const singleCouponCode = parseSingleCouponCodeInput({
    couponCode: parsed.couponCode,
    couponCodes: parsed.couponCodes,
  });

  let couponEvaluation: CouponEvaluationResult | null = null;
  if (singleCouponCode) {
    couponEvaluation = await validateAndEvaluateCoupon({
      db: prisma,
      userId,
      rawCouponCode: singleCouponCode,
      cartItems: cart.items,
      cartSubtotal: cart.subtotal,
    });
  }

  const netSubtotalAfterCoupon = Math.max(
    0,
    cart.subtotal - (couponEvaluation?.discountAmount ?? 0)
  );
  const hasLoyaltyModel =
    typeof (prisma as Partial<typeof prisma>).loyaltyAccount?.findUnique === "function";

  let loyaltyRedemption: {
    redeemPoints: number;
    loyaltyDiscount: number;
    pointsBalance: number;
    accountId: string | null;
  } = {
    redeemPoints: 0,
    loyaltyDiscount: 0,
    pointsBalance: 0,
    accountId: null,
  };

  if (parsed.redeemPoints > 0 && hasLoyaltyModel) {
    loyaltyRedemption = await validateCheckoutPointsRedemption({
      db: prisma,
      userId,
      requestedPoints: parsed.redeemPoints,
      netSubtotalAfterCoupon,
    });
  }

  const pricing = computeCheckoutPricing({
    fulfillmentType: parsed.fulfillmentType,
    subtotal: cart.subtotal,
    originalSubtotal: cart.originalSubtotal,
    totalSavings: cart.totalSavings,
    minOrderAmount: deliveryConfig.minOrderAmount,
    deliveryFee: deliveryConfig.deliveryFee,
    freeDeliveryThreshold: deliveryConfig.freeDeliveryThreshold,
    couponDiscount: couponEvaluation?.discountAmount ?? 0,
    appliedCoupon: couponEvaluation?.summary ?? null,
    loyaltyDiscount: loyaltyRedemption.loyaltyDiscount,
    loyaltyPointsRedeemed: loyaltyRedemption.redeemPoints,
  });

  if (!pricing.meetsMinOrder) {
    throw new AppError(
      `Minimum order amount is ₹${deliveryConfig.minOrderAmount}. Add ₹${pricing.amountToMinOrder} more to place your order.`,
      400
    );
  }

  return {
    cart,
    deliveryConfig,
    matchedDate,
    matchedSlot,
    validatedAddress,
    pricing,
    couponEvaluation,
    loyaltyRedemption,
  };
}
