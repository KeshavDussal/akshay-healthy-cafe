import { Router } from "express";
import { z } from "zod";
import {
  checkoutPayloadSchema,
  computeCheckoutPricing,
  validateCheckoutSubmission,
} from "../lib/checkoutValidation.js";
import {
  listCheckoutAvailableOffers,
  parseSingleCouponCodeInput,
  validateAndEvaluateCoupon,
} from "../lib/coupons.js";
import {
  getAllowedDeliveryDates,
  isAddressEligibleForDelivery,
  normalizeDeliveryConfig,
} from "../lib/deliverySettings.js";
import {
  computeMaxRedeemablePointsForOrder,
  ensureLoyaltyAccount,
  normalizeLoyaltyConfig,
  validateCheckoutPointsRedemption,
} from "../lib/loyalty.js";
import { SUPPORTED_PAYMENT_OPTIONS } from "../lib/paymentGateway.js";
import { prisma } from "../lib/prisma.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";
import { fetchReconciledCustomerCart } from "./cart.js";

const router = Router();

export { computeCheckoutPricing, getAllowedDeliveryDates };

// GET /api/checkout/summary — returns cart, eligible addresses, owner delivery settings, slots & pricing
router.get(
  "/summary",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;

    const [cart, rawAddresses, profile, configRecord, savedDraft] = await Promise.all([
      fetchReconciledCustomerCart(userId),
      prisma.address.findMany({
        where: { userId },
        orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
      }),
      prisma.customerProfile.findUnique({
        where: { userId },
        select: { deliveryInstructions: true },
      }),
      prisma.deliveryConfig.findUnique({ where: { id: "default" } }),
      prisma.checkoutSession.findUnique({ where: { userId } }),
    ]);

    const deliveryConfig = normalizeDeliveryConfig(configRecord);
    const deliveryDates = getAllowedDeliveryDates(new Date(), deliveryConfig.operatingDays);
    const activeSlots = deliveryConfig.deliverySlots.filter((s) => s.isActive);

    const addresses = rawAddresses.map((addr) => {
      const check = isAddressEligibleForDelivery(addr, deliveryConfig);
      return {
        ...addr,
        isServiceable: check.eligible,
        serviceabilityReason: check.reason,
      };
    });

    const preferredFulfillment: "DELIVERY" | "PICKUP" =
      savedDraft?.fulfillmentType === "PICKUP" && deliveryConfig.isPickupEnabled
        ? "PICKUP"
        : deliveryConfig.isDeliveryEnabled
          ? "DELIVERY"
          : "PICKUP";

    const availableCoupons = await listCheckoutAvailableOffers({
      db: prisma,
      userId,
      cartItems: cart.items,
      cartSubtotal: cart.subtotal,
    });

    const requestedCouponRaw =
      typeof req.query.couponCode === "string" && req.query.couponCode.trim().length > 0
        ? req.query.couponCode
        : (savedDraft?.couponCode ?? null);

    let appliedCoupon = null;
    let couponDiscount = 0;
    let couponNotice: string | null = null;

    if (requestedCouponRaw && cart.subtotal > 0) {
      try {
        const evalResult = await validateAndEvaluateCoupon({
          db: prisma,
          userId,
          rawCouponCode: requestedCouponRaw,
          cartItems: cart.items,
          cartSubtotal: cart.subtotal,
        });
        appliedCoupon = evalResult.summary;
        couponDiscount = evalResult.discountAmount;
      } catch (err) {
        couponNotice =
          err instanceof AppError
            ? err.message
            : "Previously selected coupon is no longer valid for this cart.";
      }
    }

    const hasLoyaltyModel =
      typeof (prisma as Partial<typeof prisma>).loyaltyAccount?.findUnique === "function";

    const netSubtotalAfterCoupon = Math.max(0, cart.subtotal - couponDiscount);
    let loyaltyDiscount = 0;
    let loyaltyPointsRedeemed = 0;
    let loyaltyNotice: string | null = null;
    let loyaltySummary: {
      isLoyaltyEnabled: boolean;
      pointsBalance: number;
      pointValueInr: number;
      minPointsToRedeem: number;
      maxRedeemPointsPerOrder: number;
      maxRedemptionPct: number;
      maxPointsAllowed: number;
      maxDiscountInr: number;
      appliedPoints: number;
      appliedDiscount: number;
      notice: string | null;
    } | null = null;

    if (hasLoyaltyModel) {
      const [loyaltyConfigRec, loyaltyAccount] = await Promise.all([
        prisma.loyaltyConfig.findUnique({ where: { id: "default" } }),
        ensureLoyaltyAccount(prisma, userId),
      ]);
      const loyaltyConfig = normalizeLoyaltyConfig(loyaltyConfigRec);
      const { maxPointsAllowed, maxDiscountInr } = computeMaxRedeemablePointsForOrder({
        pointsBalance: loyaltyAccount.pointsBalance,
        netSubtotalAfterCoupon,
        config: loyaltyConfig,
      });

      const draftRedeemPoints = savedDraft?.loyaltyPointsRedeemed ?? 0;
      if (draftRedeemPoints > 0 && cart.subtotal > 0) {
        try {
          const validRedemption = await validateCheckoutPointsRedemption({
            db: prisma,
            userId,
            requestedPoints: draftRedeemPoints,
            netSubtotalAfterCoupon,
          });
          loyaltyPointsRedeemed = validRedemption.redeemPoints;
          loyaltyDiscount = validRedemption.loyaltyDiscount;
        } catch (err) {
          loyaltyNotice =
            err instanceof AppError
              ? err.message
              : "Previously selected loyalty points were adjusted to fit this order.";
          if (maxPointsAllowed > 0) {
            loyaltyPointsRedeemed = Math.min(draftRedeemPoints, maxPointsAllowed);
            loyaltyDiscount = Math.min(
              netSubtotalAfterCoupon,
              Math.floor(loyaltyPointsRedeemed * loyaltyConfig.pointValueInr)
            );
          }
        }
      }

      loyaltySummary = {
        isLoyaltyEnabled: loyaltyConfig.isLoyaltyEnabled,
        pointsBalance: loyaltyAccount.pointsBalance,
        pointValueInr: loyaltyConfig.pointValueInr,
        minPointsToRedeem: loyaltyConfig.minPointsToRedeem,
        maxRedeemPointsPerOrder: loyaltyConfig.maxRedeemPointsPerOrder,
        maxRedemptionPct: loyaltyConfig.maxRedemptionPct,
        maxPointsAllowed,
        maxDiscountInr,
        appliedPoints: loyaltyPointsRedeemed,
        appliedDiscount: loyaltyDiscount,
        notice: loyaltyNotice,
      };
    }

    const pricing = computeCheckoutPricing({
      fulfillmentType: preferredFulfillment,
      subtotal: cart.subtotal,
      originalSubtotal: cart.originalSubtotal,
      totalSavings: cart.totalSavings,
      minOrderAmount: deliveryConfig.minOrderAmount,
      deliveryFee: deliveryConfig.deliveryFee,
      freeDeliveryThreshold: deliveryConfig.freeDeliveryThreshold,
      couponDiscount,
      appliedCoupon,
      loyaltyDiscount,
      loyaltyPointsRedeemed,
    });

    const blockers: string[] = [];
    if (!deliveryConfig.isAcceptingOrders) {
      blockers.push(
        deliveryConfig.closureReason ??
          "Kitchen is temporarily paused and not accepting new orders."
      );
    }
    if (!deliveryConfig.isDeliveryEnabled && !deliveryConfig.isPickupEnabled) {
      blockers.push("Both home delivery and self-pickup are currently disabled.");
    }
    if (cart.itemCount === 0) {
      blockers.push("Your shopping cart is empty.");
    }
    if (cart.hasUnavailableItems) {
      blockers.push("Remove unavailable items from your cart before proceeding.");
    }
    if (cart.availableItemCount > 0 && !pricing.meetsMinOrder) {
      blockers.push(
        `Add ₹${pricing.amountToMinOrder} more to meet the ₹${deliveryConfig.minOrderAmount} minimum order.`
      );
    }
    if (
      deliveryConfig.isDeliveryEnabled &&
      !deliveryConfig.isPickupEnabled &&
      !addresses.some((a) => a.isServiceable)
    ) {
      blockers.push("Add a delivery address within our serviceable PIN codes to continue.");
    }
    if (!deliveryDates.some((d) => d.isOpen)) {
      blockers.push("Kitchen is closed across the upcoming delivery schedule.");
    }

    res.json({
      cart,
      addresses,
      defaultDeliveryInstructions:
        savedDraft?.deliveryInstructions ?? profile?.deliveryInstructions ?? "",
      deliveryConfig,
      fulfillmentOptions: {
        deliveryEnabled: deliveryConfig.isDeliveryEnabled,
        pickupEnabled: deliveryConfig.isPickupEnabled,
        pickupAddress: deliveryConfig.pickupAddress,
      },
      paymentOptions: SUPPORTED_PAYMENT_OPTIONS,
      pricing,
      availableCoupons,
      couponNotice,
      loyaltySummary,
      deliveryDates,
      deliverySlots: activeSlots,
      savedDraft,
      blockers,
      canPlaceOrder: blockers.length === 0,
    });
  })
);

const validateCouponBodySchema = z.object({
  couponCode: z.union([z.string(), z.null()]).optional(),
  couponCodes: z.array(z.string()).optional(),
  currentCouponCode: z.union([z.string(), z.null()]).optional(),
  fulfillmentType: z.enum(["DELIVERY", "PICKUP"]).optional().default("DELIVERY"),
});

// POST /api/checkout/coupon/validate — validates a single coupon against live cart & updates draft
router.post(
  "/coupon/validate",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const body = validateCouponBodySchema.parse(req.body ?? {});

    // Enforce single-coupon rule before hitting DB
    const parsedCode = parseSingleCouponCodeInput({
      couponCode: body.couponCode,
      couponCodes: body.couponCodes,
    });

    if (!parsedCode) {
      throw new AppError("Please enter a coupon code to apply.", 400);
    }

    const [cart, configRecord, existingDraft] = await Promise.all([
      fetchReconciledCustomerCart(userId),
      prisma.deliveryConfig.findUnique({ where: { id: "default" } }),
      prisma.checkoutSession.findUnique({ where: { userId } }),
    ]);

    const deliveryConfig = normalizeDeliveryConfig(configRecord);

    if (cart.itemCount === 0) {
      throw new AppError("Your shopping cart is empty. Add items before applying a coupon.", 400);
    }
    if (cart.hasUnavailableItems) {
      throw new AppError("Remove unavailable items from your cart before applying a coupon.", 409);
    }

    const evaluation = await validateAndEvaluateCoupon({
      db: prisma,
      userId,
      rawCouponCode: parsedCode,
      rawCouponCodes: body.couponCodes,
      replaceExistingCode: body.currentCouponCode ?? existingDraft?.couponCode ?? undefined,
      cartItems: cart.items,
      cartSubtotal: cart.subtotal,
    });

    const netAfterCoupon = Math.max(0, cart.subtotal - evaluation.discountAmount);
    const hasLoyaltyModel =
      typeof (prisma as Partial<typeof prisma>).loyaltyAccount?.findUnique === "function";

    let activeLoyaltyPoints = existingDraft?.loyaltyPointsRedeemed ?? 0;
    let activeLoyaltyDiscount = existingDraft?.loyaltyDiscount ?? 0;
    if (activeLoyaltyPoints > 0 && hasLoyaltyModel) {
      try {
        const recheck = await validateCheckoutPointsRedemption({
          db: prisma,
          userId,
          requestedPoints: activeLoyaltyPoints,
          netSubtotalAfterCoupon: netAfterCoupon,
        });
        activeLoyaltyPoints = recheck.redeemPoints;
        activeLoyaltyDiscount = recheck.loyaltyDiscount;
      } catch {
        activeLoyaltyPoints = 0;
        activeLoyaltyDiscount = 0;
      }
    } else {
      activeLoyaltyPoints = 0;
      activeLoyaltyDiscount = 0;
    }

    const pricing = computeCheckoutPricing({
      fulfillmentType: body.fulfillmentType,
      subtotal: cart.subtotal,
      originalSubtotal: cart.originalSubtotal,
      totalSavings: cart.totalSavings,
      minOrderAmount: deliveryConfig.minOrderAmount,
      deliveryFee: deliveryConfig.deliveryFee,
      freeDeliveryThreshold: deliveryConfig.freeDeliveryThreshold,
      couponDiscount: evaluation.discountAmount,
      appliedCoupon: evaluation.summary,
      loyaltyDiscount: activeLoyaltyDiscount,
      loyaltyPointsRedeemed: activeLoyaltyPoints,
    });

    if (existingDraft) {
      await prisma.checkoutSession.update({
        where: { userId },
        data: {
          couponCode: evaluation.couponCode,
          couponDiscount: evaluation.discountAmount,
          loyaltyPointsRedeemed: activeLoyaltyPoints,
          loyaltyDiscount: activeLoyaltyDiscount,
          subtotal: pricing.subtotal,
          deliveryFee: pricing.deliveryFee,
          payableTotal: pricing.payableTotal,
          validatedAt: new Date(),
        },
      });
    }

    res.json({
      message: `Coupon "${evaluation.couponCode}" applied! You saved ₹${evaluation.discountAmount}.`,
      appliedCoupon: evaluation.summary,
      couponDiscount: evaluation.discountAmount,
      pricing,
    });
  })
);

// DELETE /api/checkout/coupon — removes applied coupon from checkout draft & returns fresh pricing
router.delete(
  "/coupon",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const fulfillmentRaw = req.query.fulfillmentType === "PICKUP" ? "PICKUP" : "DELIVERY";

    const [cart, configRecord, existingDraft] = await Promise.all([
      fetchReconciledCustomerCart(userId),
      prisma.deliveryConfig.findUnique({ where: { id: "default" } }),
      prisma.checkoutSession.findUnique({ where: { userId } }),
    ]);

    const deliveryConfig = normalizeDeliveryConfig(configRecord);
    const activeLoyaltyPoints = existingDraft?.loyaltyPointsRedeemed ?? 0;
    const activeLoyaltyDiscount = existingDraft?.loyaltyDiscount ?? 0;
    const pricing = computeCheckoutPricing({
      fulfillmentType: fulfillmentRaw,
      subtotal: cart.subtotal,
      originalSubtotal: cart.originalSubtotal,
      totalSavings: cart.totalSavings,
      minOrderAmount: deliveryConfig.minOrderAmount,
      deliveryFee: deliveryConfig.deliveryFee,
      freeDeliveryThreshold: deliveryConfig.freeDeliveryThreshold,
      couponDiscount: 0,
      appliedCoupon: null,
      loyaltyDiscount: activeLoyaltyDiscount,
      loyaltyPointsRedeemed: activeLoyaltyPoints,
    });

    if (existingDraft) {
      await prisma.checkoutSession.update({
        where: { userId },
        data: {
          couponCode: null,
          couponDiscount: 0,
          subtotal: pricing.subtotal,
          deliveryFee: pricing.deliveryFee,
          payableTotal: pricing.payableTotal,
          validatedAt: new Date(),
        },
      });
    }

    res.json({
      message: "Coupon removed.",
      appliedCoupon: null,
      couponDiscount: 0,
      pricing,
    });
  })
);

const validateLoyaltyBodySchema = z.object({
  redeemPoints: z.coerce.number().int().min(0),
  fulfillmentType: z.enum(["DELIVERY", "PICKUP"]).optional().default("DELIVERY"),
  couponCode: z.union([z.string(), z.null()]).optional(),
});

// POST /api/checkout/loyalty/validate — validates loyalty points redemption against live cart & updates draft
router.post(
  "/loyalty/validate",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const body = validateLoyaltyBodySchema.parse(req.body ?? {});

    const [cart, configRecord, existingDraft] = await Promise.all([
      fetchReconciledCustomerCart(userId),
      prisma.deliveryConfig.findUnique({ where: { id: "default" } }),
      prisma.checkoutSession.findUnique({ where: { userId } }),
    ]);

    const deliveryConfig = normalizeDeliveryConfig(configRecord);
    if (cart.itemCount === 0) {
      throw new AppError("Your shopping cart is empty. Add items before redeeming points.", 400);
    }
    if (cart.hasUnavailableItems) {
      throw new AppError("Remove unavailable items from your cart before redeeming points.", 409);
    }

    const activeCouponRaw =
      body.couponCode !== undefined ? body.couponCode : (existingDraft?.couponCode ?? null);
    let couponDiscount = 0;
    let appliedCoupon = null;
    if (activeCouponRaw) {
      try {
        const evalResult = await validateAndEvaluateCoupon({
          db: prisma,
          userId,
          rawCouponCode: activeCouponRaw,
          cartItems: cart.items,
          cartSubtotal: cart.subtotal,
        });
        couponDiscount = evalResult.discountAmount;
        appliedCoupon = evalResult.summary;
      } catch {
        couponDiscount = 0;
      }
    }

    const netSubtotalAfterCoupon = Math.max(0, cart.subtotal - couponDiscount);
    const redemption = await validateCheckoutPointsRedemption({
      db: prisma,
      userId,
      requestedPoints: body.redeemPoints,
      netSubtotalAfterCoupon,
    });

    const pricing = computeCheckoutPricing({
      fulfillmentType: body.fulfillmentType,
      subtotal: cart.subtotal,
      originalSubtotal: cart.originalSubtotal,
      totalSavings: cart.totalSavings,
      minOrderAmount: deliveryConfig.minOrderAmount,
      deliveryFee: deliveryConfig.deliveryFee,
      freeDeliveryThreshold: deliveryConfig.freeDeliveryThreshold,
      couponDiscount,
      appliedCoupon,
      loyaltyDiscount: redemption.loyaltyDiscount,
      loyaltyPointsRedeemed: redemption.redeemPoints,
    });

    if (existingDraft) {
      await prisma.checkoutSession.update({
        where: { userId },
        data: {
          loyaltyPointsRedeemed: redemption.redeemPoints,
          loyaltyDiscount: redemption.loyaltyDiscount,
          subtotal: pricing.subtotal,
          deliveryFee: pricing.deliveryFee,
          payableTotal: pricing.payableTotal,
          validatedAt: new Date(),
        },
      });
    }

    res.json({
      message:
        redemption.redeemPoints > 0
          ? `${redemption.redeemPoints} loyalty points applied (-₹${redemption.loyaltyDiscount})!`
          : "Loyalty point redemption cleared.",
      redeemPoints: redemption.redeemPoints,
      loyaltyDiscount: redemption.loyaltyDiscount,
      pointsBalance: redemption.pointsBalance,
      pricing,
    });
  })
);

// DELETE /api/checkout/loyalty — clears redeemed loyalty points from checkout draft
router.delete(
  "/loyalty",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const fulfillmentRaw = req.query.fulfillmentType === "PICKUP" ? "PICKUP" : "DELIVERY";

    const [cart, configRecord, existingDraft] = await Promise.all([
      fetchReconciledCustomerCart(userId),
      prisma.deliveryConfig.findUnique({ where: { id: "default" } }),
      prisma.checkoutSession.findUnique({ where: { userId } }),
    ]);

    const deliveryConfig = normalizeDeliveryConfig(configRecord);
    let couponDiscount = 0;
    let appliedCoupon = null;
    if (existingDraft?.couponCode) {
      try {
        const evalResult = await validateAndEvaluateCoupon({
          db: prisma,
          userId,
          rawCouponCode: existingDraft.couponCode,
          cartItems: cart.items,
          cartSubtotal: cart.subtotal,
        });
        couponDiscount = evalResult.discountAmount;
        appliedCoupon = evalResult.summary;
      } catch {
        couponDiscount = 0;
      }
    }

    const pricing = computeCheckoutPricing({
      fulfillmentType: fulfillmentRaw,
      subtotal: cart.subtotal,
      originalSubtotal: cart.originalSubtotal,
      totalSavings: cart.totalSavings,
      minOrderAmount: deliveryConfig.minOrderAmount,
      deliveryFee: deliveryConfig.deliveryFee,
      freeDeliveryThreshold: deliveryConfig.freeDeliveryThreshold,
      couponDiscount,
      appliedCoupon,
      loyaltyDiscount: 0,
      loyaltyPointsRedeemed: 0,
    });

    if (existingDraft) {
      await prisma.checkoutSession.update({
        where: { userId },
        data: {
          loyaltyPointsRedeemed: 0,
          loyaltyDiscount: 0,
          subtotal: pricing.subtotal,
          deliveryFee: pricing.deliveryFee,
          payableTotal: pricing.payableTotal,
          validatedAt: new Date(),
        },
      });
    }

    res.json({
      message: "Loyalty points removed.",
      redeemPoints: 0,
      loyaltyDiscount: 0,
      pricing,
    });
  })
);

// POST /api/checkout/session — validates owner delivery settings, address pincode, slot, & saves draft
router.post(
  "/session",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const parsed = checkoutPayloadSchema.parse(req.body ?? {});

    const {
      cart,
      deliveryConfig,
      matchedDate,
      matchedSlot,
      validatedAddress,
      pricing,
      couponEvaluation,
      loyaltyRedemption,
    } = await validateCheckoutSubmission(userId, parsed);

    const savedSession = await prisma.checkoutSession.upsert({
      where: { userId },
      update: {
        fulfillmentType: parsed.fulfillmentType,
        addressId: validatedAddress?.id ?? null,
        deliveryDate: matchedDate.date,
        deliverySlot: matchedSlot.id,
        deliveryInstructions: parsed.deliveryInstructions,
        couponCode: couponEvaluation?.couponCode ?? null,
        couponDiscount: couponEvaluation?.discountAmount ?? 0,
        loyaltyPointsRedeemed: loyaltyRedemption.redeemPoints,
        loyaltyDiscount: loyaltyRedemption.loyaltyDiscount,
        subtotal: pricing.subtotal,
        deliveryFee: pricing.deliveryFee,
        payableTotal: pricing.payableTotal,
        validatedAt: new Date(),
      },
      create: {
        userId,
        fulfillmentType: parsed.fulfillmentType,
        addressId: validatedAddress?.id ?? null,
        deliveryDate: matchedDate.date,
        deliverySlot: matchedSlot.id,
        deliveryInstructions: parsed.deliveryInstructions,
        couponCode: couponEvaluation?.couponCode ?? null,
        couponDiscount: couponEvaluation?.discountAmount ?? 0,
        loyaltyPointsRedeemed: loyaltyRedemption.redeemPoints,
        loyaltyDiscount: loyaltyRedemption.loyaltyDiscount,
        subtotal: pricing.subtotal,
        deliveryFee: pricing.deliveryFee,
        payableTotal: pricing.payableTotal,
      },
    });

    res.json({
      readyForOrderPlacement: true,
      draftId: savedSession.id,
      fulfillmentType: parsed.fulfillmentType,
      checkoutSession: savedSession,
      selectedAddress: validatedAddress,
      pickupAddress: parsed.fulfillmentType === "PICKUP" ? deliveryConfig.pickupAddress : null,
      deliveryDateLabel: matchedDate.label,
      deliverySlot: matchedSlot,
      pricing,
      cart,
      note: "Checkout details and payable total verified by server. Final order confirmation & payment will be completed in the next step.",
    });
  })
);

export default router;
