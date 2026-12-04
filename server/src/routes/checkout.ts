import { Router } from "express";
import {
  checkoutPayloadSchema,
  computeCheckoutPricing,
  validateCheckoutSubmission,
} from "../lib/checkoutValidation.js";
import {
  getAllowedDeliveryDates,
  isAddressEligibleForDelivery,
  normalizeDeliveryConfig,
} from "../lib/deliverySettings.js";
import { SUPPORTED_PAYMENT_OPTIONS } from "../lib/paymentGateway.js";
import { prisma } from "../lib/prisma.js";
import { asyncHandler } from "../middleware/errorHandler.js";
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
      paymentOptions: SUPPORTED_PAYMENT_OPTIONS,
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

    const { cart, deliveryConfig, matchedDate, matchedSlot, validatedAddress, pricing } =
      await validateCheckoutSubmission(userId, parsed);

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
