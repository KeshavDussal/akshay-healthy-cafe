import { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { normalizeDeliveryConfig, VALID_DAYS } from "../lib/deliverySettings.js";
import { PERMISSIONS } from "../lib/permissions.js";
import { prisma } from "../lib/prisma.js";
import { requirePermission } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";

const router = Router();
router.use(requirePermission(PERMISSIONS.DELIVERY_MANAGE));

const PINCODE_REGEX = /^[1-9]\d{5}$/;

const slotSchema = z.object({
  id: z
    .string()
    .trim()
    .min(2, "Slot ID is required.")
    .max(40)
    .regex(/^[A-Z0-9_]+$/, "Slot ID must use uppercase letters, numbers, and underscores."),
  label: z.string().trim().min(2, "Slot label is required.").max(60),
  windowText: z.string().trim().min(2, "Slot window description is required.").max(80),
  sameDayOnly: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

const updateSettingsSchema = z
  .object({
    cafeName: z.string().trim().min(2).max(80).optional(),
    tagline: z.string().trim().min(4).max(200).optional(),
    isDeliveryEnabled: z.boolean(),
    isPickupEnabled: z.boolean(),
    pickupAddress: z
      .union([z.string(), z.null()])
      .optional()
      .transform((val) => {
        if (val === undefined || val === null) return null;
        const t = val.trim();
        return t.length > 0 ? t : null;
      }),
    serviceAreas: z
      .array(z.string().trim().min(2).max(60))
      .transform((items) => Array.from(new Set(items))),
    servicePincodes: z
      .array(
        z
          .string()
          .trim()
          .refine((pin) => PINCODE_REGEX.test(pin), "Each PIN code must be a valid 6-digit code.")
      )
      .transform((pins) => Array.from(new Set(pins))),
    minOrderAmount: z.coerce.number().int().min(0).max(5000),
    deliveryFee: z.coerce.number().int().min(0).max(500),
    freeDeliveryThreshold: z.coerce.number().int().min(0).max(10000),
    operatingDays: z.array(z.enum(VALID_DAYS)).transform((days) => Array.from(new Set(days))),
    operatingHours: z.string().trim().min(3, "Operating hours are required.").max(80),
    deliverySlots: z.array(slotSchema).min(1, "Configure at least one delivery time slot.").max(12),
    estimatedDeliveryMins: z.string().trim().min(2).max(40),
    whatsappNumber: z.string().trim().min(8).max(25),
    allowOrderCancellation: z.boolean().optional(),
    cancellableStatuses: z
      .array(z.enum(["PLACED", "ACCEPTED", "PREPARING"]))
      .transform((statuses) => Array.from(new Set(statuses)))
      .optional(),
    isAcceptingOrders: z.boolean(),
    closureReason: z
      .union([z.string(), z.null()])
      .optional()
      .transform((val) => {
        if (val === undefined || val === null) return null;
        const t = val.trim();
        return t.length > 0 ? t : null;
      }),
  })
  .superRefine((data, ctx) => {
    if (data.isDeliveryEnabled && data.serviceAreas.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["serviceAreas"],
        message: "Provide at least one serviceable delivery area when delivery is enabled.",
      });
    }
    if (data.isDeliveryEnabled && data.servicePincodes.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["servicePincodes"],
        message: "Provide at least one serviceable 6-digit PIN code when delivery is enabled.",
      });
    }
    if (data.isPickupEnabled && !data.pickupAddress) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["pickupAddress"],
        message: "Provide a kitchen pickup address when self-pickup is enabled.",
      });
    }
    if (!data.deliverySlots.some((s) => s.isActive)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["deliverySlots"],
        message: "At least one delivery time slot must remain active.",
      });
    }
    if (data.isAcceptingOrders && data.operatingDays.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["operatingDays"],
        message: "Select at least one operating day while accepting orders.",
      });
    }
  });

const toggleOrdersSchema = z.object({
  isAcceptingOrders: z.boolean(),
  closureReason: z
    .union([z.string(), z.null()])
    .optional()
    .transform((val) => {
      if (val === undefined || val === null) return null;
      const t = val.trim();
      return t.length > 0 ? t : null;
    }),
});

// GET /api/admin/delivery-settings — returns normalized owner delivery configuration
router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const existing = await prisma.deliveryConfig.findUnique({ where: { id: "default" } });
    res.json({
      settings: normalizeDeliveryConfig(existing),
    });
  })
);

// PUT /api/admin/delivery-settings — updates owner delivery, pickup, schedule, and closure rules
router.put(
  "/",
  asyncHandler(async (req, res) => {
    const parsed = updateSettingsSchema.parse(req.body ?? {});

    // Check unique slot IDs
    const slotIds = parsed.deliverySlots.map((s) => s.id);
    if (new Set(slotIds).size !== slotIds.length) {
      throw new AppError("Delivery time slot IDs must be unique.", 400);
    }

    const defaults = normalizeDeliveryConfig(null);

    const saved = await prisma.deliveryConfig.upsert({
      where: { id: "default" },
      update: {
        ...(parsed.cafeName ? { cafeName: parsed.cafeName } : {}),
        ...(parsed.tagline ? { tagline: parsed.tagline } : {}),
        isDeliveryEnabled: parsed.isDeliveryEnabled,
        isPickupEnabled: parsed.isPickupEnabled,
        pickupAddress: parsed.pickupAddress,
        serviceAreas: parsed.serviceAreas,
        servicePincodes: parsed.servicePincodes,
        minOrderAmount: parsed.minOrderAmount,
        deliveryFee: parsed.deliveryFee,
        freeDeliveryThreshold: parsed.freeDeliveryThreshold,
        operatingDays: parsed.operatingDays,
        operatingHours: parsed.operatingHours,
        deliverySlots: parsed.deliverySlots as unknown as Prisma.InputJsonValue,
        estimatedDeliveryMins: parsed.estimatedDeliveryMins,
        whatsappNumber: parsed.whatsappNumber,
        ...(parsed.allowOrderCancellation !== undefined
          ? { allowOrderCancellation: parsed.allowOrderCancellation }
          : {}),
        ...(parsed.cancellableStatuses !== undefined
          ? { cancellableStatuses: parsed.cancellableStatuses }
          : {}),
        isAcceptingOrders: parsed.isAcceptingOrders,
        closureReason: parsed.isAcceptingOrders ? null : parsed.closureReason,
      },
      create: {
        id: "default",
        cafeName: parsed.cafeName ?? defaults.cafeName,
        tagline: parsed.tagline ?? defaults.tagline,
        isDeliveryEnabled: parsed.isDeliveryEnabled,
        isPickupEnabled: parsed.isPickupEnabled,
        pickupAddress: parsed.pickupAddress,
        serviceAreas: parsed.serviceAreas,
        servicePincodes: parsed.servicePincodes,
        minOrderAmount: parsed.minOrderAmount,
        deliveryFee: parsed.deliveryFee,
        freeDeliveryThreshold: parsed.freeDeliveryThreshold,
        operatingDays: parsed.operatingDays,
        operatingHours: parsed.operatingHours,
        deliverySlots: parsed.deliverySlots as unknown as Prisma.InputJsonValue,
        estimatedDeliveryMins: parsed.estimatedDeliveryMins,
        whatsappNumber: parsed.whatsappNumber,
        allowOrderCancellation: parsed.allowOrderCancellation ?? defaults.allowOrderCancellation,
        cancellableStatuses: parsed.cancellableStatuses ?? defaults.cancellableStatuses,
        isAcceptingOrders: parsed.isAcceptingOrders,
        closureReason: parsed.isAcceptingOrders ? null : parsed.closureReason,
      },
    });

    if (typeof (prisma as Partial<typeof prisma>).websiteSettings?.upsert === "function") {
      await prisma.websiteSettings.upsert({
        where: { id: "default" },
        update: {
          cafeName: saved.cafeName,
          tagline: saved.tagline,
          whatsappNumber: saved.whatsappNumber,
        },
        create: {
          id: "default",
          cafeName: saved.cafeName,
          tagline: saved.tagline,
          whatsappNumber: saved.whatsappNumber,
        },
      });
    }

    res.json({
      message: "Delivery & kitchen operating settings saved.",
      settings: normalizeDeliveryConfig(saved),
    });
  })
);

// PATCH /api/admin/delivery-settings/toggle-orders — quick temporary closure toggle
router.patch(
  "/toggle-orders",
  asyncHandler(async (req, res) => {
    const parsed = toggleOrdersSchema.parse(req.body ?? {});
    const existing = await prisma.deliveryConfig.findUnique({ where: { id: "default" } });
    const defaults = normalizeDeliveryConfig(existing);

    const saved = await prisma.deliveryConfig.upsert({
      where: { id: "default" },
      update: {
        isAcceptingOrders: parsed.isAcceptingOrders,
        closureReason: parsed.isAcceptingOrders ? null : parsed.closureReason,
      },
      create: {
        id: "default",
        cafeName: defaults.cafeName,
        tagline: defaults.tagline,
        isDeliveryEnabled: defaults.isDeliveryEnabled,
        isPickupEnabled: defaults.isPickupEnabled,
        pickupAddress: defaults.pickupAddress,
        serviceAreas: defaults.serviceAreas,
        servicePincodes: defaults.servicePincodes,
        minOrderAmount: defaults.minOrderAmount,
        deliveryFee: defaults.deliveryFee,
        freeDeliveryThreshold: defaults.freeDeliveryThreshold,
        operatingDays: defaults.operatingDays,
        operatingHours: defaults.operatingHours,
        deliverySlots: defaults.deliverySlots as unknown as Prisma.InputJsonValue,
        estimatedDeliveryMins: defaults.estimatedDeliveryMins,
        whatsappNumber: defaults.whatsappNumber,
        isAcceptingOrders: parsed.isAcceptingOrders,
        closureReason: parsed.isAcceptingOrders ? null : parsed.closureReason,
      },
    });

    res.json({
      message: saved.isAcceptingOrders
        ? "Kitchen reopened for customer orders."
        : "Temporary order closure enabled.",
      settings: normalizeDeliveryConfig(saved),
    });
  })
);

export default router;
