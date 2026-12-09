import { PartyOrderStatus, Prisma, RoleCode } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { isAddressEligibleForDelivery, normalizeDeliveryConfig } from "../lib/deliverySettings.js";
import {
  applyPartyCatalogPricing,
  calculateIndicativePartyPricing,
  generatePartyRequestNumber,
  MAX_PARTY_ADVANCE_DAYS,
  MAX_PARTY_GUESTS,
  MIN_PARTY_GUESTS,
  validateAdvanceEventDate,
} from "../lib/partyOrders.js";
import { prisma } from "../lib/prisma.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";

const router = Router();

const inlineAddressSchema = z.object({
  label: z.string().trim().min(2).max(40).default("Event Venue"),
  recipientName: z.string().trim().min(2, "Contact person name is required.").max(80),
  contactPhone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number."),
  addressLine1: z.string().trim().min(5, "Enter venue/street address.").max(200),
  addressLine2: z.string().trim().max(160).optional().nullable(),
  landmark: z.string().trim().max(120).optional().nullable(),
  city: z.string().trim().min(2).max(80).default("Bengaluru"),
  state: z.string().trim().min(2).max(80).default("Karnataka"),
  pincode: z
    .string()
    .trim()
    .regex(/^[1-9]\d{5}$/, "Enter a valid 6-digit Indian PIN code."),
});

const createPartyOrderSchema = z.object({
  eventType: z.string().trim().max(80).optional().nullable(),
  guestCount: z.coerce
    .number()
    .int("Guest count must be a whole number.")
    .min(
      MIN_PARTY_GUESTS,
      `Party orders support ${MIN_PARTY_GUESTS} to ${MAX_PARTY_GUESTS} guests as an initial batch.`
    )
    .max(
      MAX_PARTY_GUESTS,
      `Party orders currently support up to ${MAX_PARTY_GUESTS} guests per booking.`
    ),
  eventDate: z.string().trim(),
  eventTimeSlot: z.string().trim().max(80).optional().nullable(),
  fulfillmentType: z.enum(["DELIVERY", "PICKUP"]).default("DELIVERY"),
  addressId: z.string().trim().min(1).nullable().optional(),
  customAddress: inlineAddressSchema.nullable().optional(),
  specialRequirements: z
    .union([z.string(), z.null()])
    .optional()
    .transform((v) => {
      if (!v) return null;
      const t = v.trim();
      return t.length > 0 ? t.slice(0, 1000) : null;
    }),
  customerName: z.string().trim().min(2).max(80).optional(),
  customerPhone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number.")
    .optional(),
  items: z
    .array(
      z.object({
        productId: z.string().trim().min(1),
        variantId: z.string().trim().min(1).nullable().optional(),
        quantity: z.coerce.number().int().min(1).max(500),
      })
    )
    .min(1, "Select at least one dish for your party order."),
});

// GET /api/party-orders/catalog — public menu catalog & party catering guidelines
router.get(
  "/catalog",
  asyncHandler(async (_req, res) => {
    const [products, configRecord] = await Promise.all([
      prisma.product.findMany({
        where: {
          isActive: true,
          isAvailable: true,
          category: { isActive: true },
        },
        include: {
          category: { select: { id: true, name: true, slug: true } },
          variants: {
            where: { isAvailable: true },
            orderBy: { sortOrder: "asc" },
          },
        },
        orderBy: [{ popularityScore: "desc" }, { name: "asc" }],
      }),
      prisma.deliveryConfig.findUnique({ where: { id: "default" } }),
    ]);

    const deliveryConfig = normalizeDeliveryConfig(configRecord);

    res.json({
      products: applyPartyCatalogPricing(products),
      deliveryConfig: {
        isDeliveryEnabled: deliveryConfig.isDeliveryEnabled,
        isPickupEnabled: deliveryConfig.isPickupEnabled,
        pickupAddress: deliveryConfig.pickupAddress,
        servicePincodes: deliveryConfig.servicePincodes,
        serviceAreas: deliveryConfig.serviceAreas,
        operatingHours: deliveryConfig.operatingHours,
      },
      policy: {
        minGuests: MIN_PARTY_GUESTS,
        maxGuests: MAX_PARTY_GUESTS,
        maxAdvanceDays: MAX_PARTY_ADVANCE_DAYS,
        autoAcceptEnabled: false,
        requiresOwnerConfirmation: true,
        notice:
          "Submitted pricing is indicative based on current menu rates. Our kitchen owner reviews availability and shares custom bulk pricing before confirmation.",
      },
    });
  })
);

router.use(authenticate, requireRole(RoleCode.CUSTOMER, RoleCode.ADMIN));

// GET /api/party-orders/my — list authenticated customer's bulk requests & saved addresses
router.get(
  "/my",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;

    const [requests, rawAddresses, configRecord] = await Promise.all([
      prisma.partyOrderRequest.findMany({
        where: { userId },
        include: { items: true },
        orderBy: [{ createdAt: "desc" }],
      }),
      prisma.address.findMany({
        where: { userId },
        orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
      }),
      prisma.deliveryConfig.findUnique({ where: { id: "default" } }),
    ]);

    const deliveryConfig = normalizeDeliveryConfig(configRecord);
    const addresses = rawAddresses.map((addr) => {
      const check = isAddressEligibleForDelivery(addr, deliveryConfig);
      return {
        ...addr,
        isServiceable: check.eligible,
        serviceabilityReason: check.reason,
      };
    });

    res.json({
      items: requests,
      addresses,
    });
  })
);

// POST /api/party-orders — submit a party/bulk request (never auto-accepted!)
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const body = createPartyOrderSchema.parse(req.body ?? {});

    validateAdvanceEventDate(body.eventDate);

    const productIds = Array.from(new Set(body.items.map((i) => i.productId)));

    const [user, products, configRecord, savedAddress] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, fullName: true, email: true, phone: true },
      }),
      prisma.product.findMany({
        where: { id: { in: productIds } },
        include: {
          variants: {
            orderBy: { sortOrder: "asc" },
          },
        },
      }),
      prisma.deliveryConfig.findUnique({ where: { id: "default" } }),
      body.addressId ? prisma.address.findUnique({ where: { id: body.addressId } }) : null,
    ]);

    if (!user) {
      throw new AppError("Customer account not found.", 404);
    }

    const deliveryConfig = normalizeDeliveryConfig(configRecord);

    let deliveryAddressJson: Record<string, unknown> | null = null;
    let pickupAddressSnapshot: string | null = null;

    if (body.fulfillmentType === "DELIVERY") {
      if (!deliveryConfig.isDeliveryEnabled) {
        throw new AppError("Home delivery is currently disabled. Choose Self-Pickup.", 409);
      }

      if (body.addressId) {
        if (!savedAddress || savedAddress.userId !== userId) {
          throw new AppError("Selected delivery address was not found.", 404);
        }
        deliveryAddressJson = {
          id: savedAddress.id,
          label: savedAddress.label,
          recipientName: savedAddress.recipientName,
          contactPhone: savedAddress.contactPhone,
          addressLine1: savedAddress.addressLine1,
          addressLine2: savedAddress.addressLine2,
          landmark: savedAddress.landmark,
          city: savedAddress.city,
          state: savedAddress.state,
          pincode: savedAddress.pincode,
        };
      } else if (body.customAddress) {
        deliveryAddressJson = { ...body.customAddress };
      } else {
        throw new AppError(
          "Please select a saved address or enter an event delivery address.",
          400
        );
      }
    } else {
      if (!deliveryConfig.isPickupEnabled) {
        throw new AppError("Self-pickup is currently disabled.", 409);
      }
      pickupAddressSnapshot = deliveryConfig.pickupAddress;
    }

    const contactPhone = body.customerPhone ?? user.phone;
    if (!contactPhone) {
      throw new AppError(
        "A 10-digit contact phone number is required so our owner can confirm your party order.",
        400
      );
    }

    const pricing = calculateIndicativePartyPricing({
      requestedItems: body.items,
      products,
      guestCount: body.guestCount,
    });

    const requestNumber = generatePartyRequestNumber();

    const created = await prisma.partyOrderRequest.create({
      data: {
        requestNumber,
        userId,
        status: PartyOrderStatus.PENDING_REVIEW,
        autoAccepted: false,
        customerName: body.customerName ?? user.fullName,
        customerEmail: user.email,
        customerPhone: contactPhone,
        eventType: body.eventType?.trim() || null,
        guestCount: body.guestCount,
        eventDate: body.eventDate,
        eventTimeSlot: body.eventTimeSlot?.trim() || null,
        fulfillmentType: body.fulfillmentType,
        deliveryAddressJson: deliveryAddressJson as Prisma.InputJsonValue,
        pickupAddressSnapshot,
        specialRequirements: body.specialRequirements,
        indicativeSubtotal: pricing.indicativeSubtotal,
        indicativeTotal: pricing.indicativeTotal,
        items: {
          create: pricing.items,
        },
      },
      include: { items: true },
    });

    res.status(201).json({
      message: `Party order inquiry ${created.requestNumber} submitted for owner review.`,
      perGuestEstimate: pricing.perGuestEstimate,
      request: created,
    });
  })
);

// POST /api/party-orders/:id/cancel — customer cancels request prior to conversion
router.post(
  "/:id/cancel",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const userId = req.auth!.userId;

    const existing = await prisma.partyOrderRequest.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError("Party order request not found.", 404);
    }
    if (existing.userId !== userId) {
      throw new AppError("Forbidden: you can only cancel your own party order requests.", 403);
    }
    if (
      existing.status === PartyOrderStatus.CONVERTED ||
      existing.status === PartyOrderStatus.CANCELLED ||
      existing.status === PartyOrderStatus.REJECTED
    ) {
      throw new AppError(`Cannot cancel request in ${existing.status} state.`, 409);
    }

    const updated = await prisma.partyOrderRequest.update({
      where: { id },
      data: { status: PartyOrderStatus.CANCELLED },
      include: { items: true },
    });

    res.json({
      message: `Party order request ${updated.requestNumber} cancelled.`,
      request: updated,
    });
  })
);

export default router;
