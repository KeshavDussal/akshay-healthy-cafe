import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";
import { fetchReconciledCustomerCart } from "./cart.js";

const router = Router();

export const DELIVERY_SLOTS = [
  {
    id: "ASAP",
    label: "Express / ASAP Delivery",
    windowText: "30–40 mins from order confirmation",
    sameDayOnly: true,
  },
  {
    id: "MORNING_08_10",
    label: "Morning Breakfast Slot",
    windowText: "08:00 AM – 10:00 AM",
    sameDayOnly: false,
  },
  {
    id: "LUNCH_12_14",
    label: "Midday Lunch Slot",
    windowText: "12:00 PM – 02:00 PM",
    sameDayOnly: false,
  },
  {
    id: "EVENING_16_18",
    label: "Evening Refreshments Slot",
    windowText: "04:00 PM – 06:00 PM",
    sameDayOnly: false,
  },
  {
    id: "DINNER_19_21",
    label: "Dinner Batch Slot",
    windowText: "07:00 PM – 09:30 PM",
    sameDayOnly: false,
  },
] as const;

const SLOT_ID_SET = new Set<string>(DELIVERY_SLOTS.map((s) => s.id));

const checkoutPayloadSchema = z.object({
  addressId: z.string().trim().min(1, "Please select a delivery address."),
  deliveryDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid delivery date format."),
  deliverySlot: z
    .string()
    .trim()
    .refine((val) => SLOT_ID_SET.has(val), "Please select a valid delivery time slot."),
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
});

export function getAllowedDeliveryDates(now = new Date()): Array<{
  date: string;
  label: string;
  isToday: boolean;
}> {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const displayFormatter = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
  });

  const dates: Array<{ date: string; label: string; isToday: boolean }> = [];
  for (let offset = 0; offset < 3; offset += 1) {
    const target = new Date(now.getTime() + offset * 24 * 60 * 60 * 1000);
    const isoDate = formatter.format(target);
    const readable = displayFormatter.format(target);
    const prefix = offset === 0 ? "Today" : offset === 1 ? "Tomorrow" : readable;
    dates.push({
      date: isoDate,
      label: offset < 2 ? `${prefix} (${readable})` : readable,
      isToday: offset === 0,
    });
  }
  return dates;
}

const DEFAULT_DELIVERY_CONFIG = {
  id: "default",
  cafeName: "Akshav Healthy Cafe",
  tagline: "Home-based cloud kitchen",
  serviceAreas: ["Indiranagar", "Koramangala", "HSR Layout", "Jayanagar", "MG Road"],
  minOrderAmount: 199,
  deliveryFee: 35,
  freeDeliveryThreshold: 499,
  operatingHours: "7:30 AM – 10:30 PM Daily",
  estimatedDeliveryMins: "30–40 mins",
  whatsappNumber: "+917972413759",
  isAcceptingOrders: true,
};

export function computeCheckoutPricing(params: {
  subtotal: number;
  originalSubtotal: number;
  totalSavings: number;
  minOrderAmount: number;
  deliveryFee: number;
  freeDeliveryThreshold: number;
}) {
  const {
    subtotal,
    originalSubtotal,
    totalSavings,
    minOrderAmount,
    deliveryFee,
    freeDeliveryThreshold,
  } = params;

  const meetsMinOrder = subtotal >= minOrderAmount;
  const amountToMinOrder = Math.max(0, minOrderAmount - subtotal);
  const isFreeDelivery = subtotal >= freeDeliveryThreshold;
  const amountToFreeDelivery = Math.max(0, freeDeliveryThreshold - subtotal);
  const effectiveDeliveryFee = subtotal === 0 ? 0 : isFreeDelivery ? 0 : deliveryFee;
  const payableTotal = subtotal + effectiveDeliveryFee;

  return {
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

// GET /api/checkout/summary — returns cart, addresses, delivery config, slots, and authoritative pricing
router.get(
  "/summary",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;

    const [cart, addresses, profile, configRecord, savedDraft] = await Promise.all([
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

    const deliveryConfig = configRecord ?? DEFAULT_DELIVERY_CONFIG;
    const deliveryDates = getAllowedDeliveryDates();

    const pricing = computeCheckoutPricing({
      subtotal: cart.subtotal,
      originalSubtotal: cart.originalSubtotal,
      totalSavings: cart.totalSavings,
      minOrderAmount: deliveryConfig.minOrderAmount,
      deliveryFee: deliveryConfig.deliveryFee,
      freeDeliveryThreshold: deliveryConfig.freeDeliveryThreshold,
    });

    const blockers: string[] = [];
    if (!deliveryConfig.isAcceptingOrders) {
      blockers.push("Kitchen is currently paused and not accepting new orders.");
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
    if (addresses.length === 0) {
      blockers.push("Add a delivery address to continue.");
    }

    res.json({
      cart,
      addresses,
      defaultDeliveryInstructions:
        savedDraft?.deliveryInstructions ?? profile?.deliveryInstructions ?? "",
      deliveryConfig,
      pricing,
      deliveryDates,
      deliverySlots: DELIVERY_SLOTS,
      savedDraft,
      blockers,
      canPlaceOrder: blockers.length === 0,
    });
  })
);

// POST /api/checkout/session — validates full checkout submission & saves checkout draft (no confirmed order)
router.post(
  "/session",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const parsed = checkoutPayloadSchema.parse(req.body ?? {});

    const deliveryDates = getAllowedDeliveryDates();
    const matchedDate = deliveryDates.find((d) => d.date === parsed.deliveryDate);
    if (!matchedDate) {
      throw new AppError(
        "Selected delivery date is outside the available 3-day ordering window.",
        400
      );
    }

    const matchedSlot = DELIVERY_SLOTS.find((s) => s.id === parsed.deliverySlot)!;
    if (matchedSlot.sameDayOnly && !matchedDate.isToday) {
      throw new AppError("Express / ASAP delivery is only available for today's date.", 400);
    }

    const [cart, configRecord, address] = await Promise.all([
      fetchReconciledCustomerCart(userId),
      prisma.deliveryConfig.findUnique({ where: { id: "default" } }),
      prisma.address.findUnique({ where: { id: parsed.addressId } }),
    ]);

    const deliveryConfig = configRecord ?? DEFAULT_DELIVERY_CONFIG;

    if (!deliveryConfig.isAcceptingOrders) {
      throw new AppError(
        "Akshav Healthy Cafe is temporarily paused and not accepting orders right now.",
        409
      );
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

    if (!address) {
      throw new AppError("Selected delivery address was not found.", 404);
    }

    if (address.userId !== userId) {
      throw new AppError("Forbidden: you can only deliver to your own saved address.", 403);
    }

    const pricing = computeCheckoutPricing({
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
        addressId: address.id,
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
        addressId: address.id,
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
      checkoutSession: savedSession,
      selectedAddress: address,
      deliveryDateLabel: matchedDate.label,
      deliverySlot: matchedSlot,
      pricing,
      cart,
      note: "Checkout details and payable total verified by server. Final order confirmation & payment will be completed in the next step.",
    });
  })
);

export default router;
