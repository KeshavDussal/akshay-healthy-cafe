import { Router } from "express";
import { z } from "zod";
import {
  getAllowedDeliveryDates,
  isAddressEligibleForDelivery,
  normalizeDeliveryConfig,
} from "../lib/deliverySettings.js";
import { prisma } from "../lib/prisma.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";
import { fetchReconciledCustomerCart } from "./cart.js";

const router = Router();

export { getAllowedDeliveryDates };

const checkoutPayloadSchema = z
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

export function computeCheckoutPricing(params: {
  fulfillmentType?: "DELIVERY" | "PICKUP";
  subtotal: number;
  originalSubtotal: number;
  totalSavings: number;
  minOrderAmount: number;
  deliveryFee: number;
  freeDeliveryThreshold: number;
}) {
  const {
    fulfillmentType = "DELIVERY",
    subtotal,
    originalSubtotal,
    totalSavings,
    minOrderAmount,
    deliveryFee,
    freeDeliveryThreshold,
  } = params;

  const meetsMinOrder = subtotal >= minOrderAmount;
  const amountToMinOrder = Math.max(0, minOrderAmount - subtotal);
  const isPickup = fulfillmentType === "PICKUP";
  const isFreeDelivery = isPickup || subtotal >= freeDeliveryThreshold;
  const amountToFreeDelivery = isPickup ? 0 : Math.max(0, freeDeliveryThreshold - subtotal);
  const effectiveDeliveryFee = subtotal === 0 || isPickup || isFreeDelivery ? 0 : deliveryFee;
  const payableTotal = subtotal + effectiveDeliveryFee;

  return {
    fulfillmentType,
    originalSubtotal,
    subtotal,
    totalSavings,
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

    const pricing = computeCheckoutPricing({
      fulfillmentType: preferredFulfillment,
      subtotal: cart.subtotal,
      originalSubtotal: cart.originalSubtotal,
      totalSavings: cart.totalSavings,
      minOrderAmount: deliveryConfig.minOrderAmount,
      deliveryFee: deliveryConfig.deliveryFee,
      freeDeliveryThreshold: deliveryConfig.freeDeliveryThreshold,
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
      pricing,
      deliveryDates,
      deliverySlots: activeSlots,
      savedDraft,
      blockers,
      canPlaceOrder: blockers.length === 0,
    });
  })
);

// POST /api/checkout/session — validates owner delivery settings, address pincode, slot, & saves draft
router.post(
  "/session",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const parsed = checkoutPayloadSchema.parse(req.body ?? {});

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

    const pricing = computeCheckoutPricing({
      fulfillmentType: parsed.fulfillmentType,
      subtotal: cart.subtotal,
      originalSubtotal: cart.originalSubtotal,
      totalSavings: cart.totalSavings,
      minOrderAmount: deliveryConfig.minOrderAmount,
      deliveryFee: deliveryConfig.deliveryFee,
      freeDeliveryThreshold: deliveryConfig.freeDeliveryThreshold,
    });

    if (!pricing.meetsMinOrder) {
      throw new AppError(
        `Minimum order amount is ₹${deliveryConfig.minOrderAmount}. Add ₹${pricing.amountToMinOrder} more to place your order.`,
        400
      );
    }

    const savedSession = await prisma.checkoutSession.upsert({
      where: { userId },
      update: {
        fulfillmentType: parsed.fulfillmentType,
        addressId: validatedAddress?.id ?? null,
        deliveryDate: matchedDate.date,
        deliverySlot: matchedSlot.id,
        deliveryInstructions: parsed.deliveryInstructions,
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
