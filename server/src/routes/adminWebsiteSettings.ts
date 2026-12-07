import { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { getCloudinaryConfig, uploadProductImageToCloudinary } from "../lib/cloudinary.js";
import { normalizeDeliveryConfig, VALID_DAYS } from "../lib/deliverySettings.js";
import { PERMISSIONS } from "../lib/permissions.js";
import { prisma } from "../lib/prisma.js";
import { buildAdminWebsiteSettings, isSafeHttpOrRelativeUrl } from "../lib/websiteSettings.js";
import { requirePermission } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";

const router = Router();
router.use(requirePermission(PERMISSIONS.ADMIN_ACCESS));

const optionalNullableUrlSchema = z
  .union([z.string(), z.null()])
  .optional()
  .transform((val) => {
    if (val === undefined || val === null) return null;
    const t = val.trim();
    return t.length > 0 ? t : null;
  })
  .refine(
    (val) => val === null || isSafeHttpOrRelativeUrl(val),
    "URL must start with https://, http://, or a relative / path."
  );

const optionalNullableStringSchema = (maxLen: number) =>
  z
    .union([z.string(), z.null()])
    .optional()
    .transform((val) => {
      if (val === undefined || val === null) return null;
      const t = val.trim();
      return t.length > 0 ? t : null;
    })
    .refine(
      (val) => val === null || val.length <= maxLen,
      `Must be ${maxLen} characters or fewer.`
    );

const updateWebsiteSettingsSchema = z.object({
  cafeName: z.string().trim().min(2, "Cafe name is required.").max(80),
  brandSubtitle: z.string().trim().min(2, "Brand subtitle is required.").max(60),
  tagline: z.string().trim().min(4, "Tagline must be at least 4 characters.").max(200),
  logoUrl: optionalNullableUrlSchema,
  faviconUrl: optionalNullableUrlSchema,
  heroBadgeText: z.string().trim().min(2).max(80),
  heroHeadline: z.string().trim().min(5).max(160),
  heroSubheadline: z.string().trim().min(10).max(400),
  contactPhone: z.string().trim().min(8).max(25),
  contactEmail: z.string().trim().email("Provide a valid contact email.").max(120),
  contactAddress: z.string().trim().min(5).max(240),
  whatsappNumber: z.string().trim().min(8).max(25),
  instagramUrl: optionalNullableUrlSchema,
  facebookUrl: optionalNullableUrlSchema,
  youtubeUrl: optionalNullableUrlSchema,
  operatingDays: z.array(z.enum(VALID_DAYS)).min(1, "Select at least one operating day."),
  operatingHours: z.string().trim().min(3).max(80),
  isDeliveryEnabled: z.boolean(),
  isPickupEnabled: z.boolean(),
  estimatedDeliveryMins: z.string().trim().min(2).max(40),
  isAcceptingOrders: z.boolean(),
  closureReason: optionalNullableStringSchema(250),
  announcementEnabled: z.boolean(),
  announcementType: z.enum(["INFO", "PROMO", "WARNING"]).default("INFO"),
  announcementText: optionalNullableStringSchema(240),
  announcementLinkLabel: optionalNullableStringSchema(40),
  announcementLinkUrl: optionalNullableUrlSchema,
  internalAdminNotes: optionalNullableStringSchema(500),
});

const closureToggleSchema = z
  .object({
    isAcceptingOrders: z.boolean(),
    closureReason: optionalNullableStringSchema(250),
  })
  .superRefine((data, ctx) => {
    if (!data.isAcceptingOrders && (!data.closureReason || data.closureReason.length < 3)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["closureReason"],
        message: "Provide a clear closure message for customers (at least 3 characters).",
      });
    }
  });

const bannerBodySchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Promo banner code/tag is required.")
    .max(32)
    .transform((v) => v.toUpperCase()),
  title: z.string().trim().min(3).max(120),
  subtitle: z.string().trim().min(2).max(180),
  discountLabel: z.string().trim().min(2).max(40),
  ctaLabel: optionalNullableStringSchema(40),
  ctaUrl: optionalNullableUrlSchema,
  imageUrl: optionalNullableUrlSchema,
  isActive: z.boolean().optional().default(true),
  sortOrder: z.coerce.number().int().min(0).max(999).optional().default(0),
});

const uploadAssetSchema = z.object({
  dataUri: z.string().min(20, "Please upload a valid PNG, JPEG, or WebP image."),
});

// GET /api/admin/website-settings — full admin settings, all promo banners & asset upload state
router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const [website, delivery, banners] = await Promise.all([
      prisma.websiteSettings.findUnique({ where: { id: "default" } }),
      prisma.deliveryConfig.findUnique({ where: { id: "default" } }),
      prisma.offerBanner.findMany({
        orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
      }),
    ]);

    const cloudinary = getCloudinaryConfig();

    res.json({
      settings: buildAdminWebsiteSettings({ website, delivery, banners }),
      banners,
      uploadConfig: {
        cloudinaryConfigured: cloudinary.configured,
      },
    });
  })
);

// PUT /api/admin/website-settings — saves branding, contact, social, hours, closure & announcements
router.put(
  "/",
  asyncHandler(async (req, res) => {
    const adminId = req.auth!.userId;
    const parsed = updateWebsiteSettingsSchema.parse(req.body ?? {});

    if (parsed.announcementEnabled && !parsed.announcementText) {
      throw new AppError("Announcement text is required when the banner is enabled.", 400);
    }
    if (!parsed.isAcceptingOrders && (!parsed.closureReason || parsed.closureReason.length < 3)) {
      throw new AppError(
        "Provide a clear temporary closure reason (at least 3 characters) when closing ordering.",
        400
      );
    }

    const existingDelivery = await prisma.deliveryConfig.findUnique({ where: { id: "default" } });
    const deliveryDefaults = normalizeDeliveryConfig(existingDelivery);

    const { savedWebsite, savedDelivery, banners } = await prisma.$transaction(async (tx) => {
      const w = await tx.websiteSettings.upsert({
        where: { id: "default" },
        update: {
          cafeName: parsed.cafeName,
          brandSubtitle: parsed.brandSubtitle,
          tagline: parsed.tagline,
          logoUrl: parsed.logoUrl,
          faviconUrl: parsed.faviconUrl,
          heroBadgeText: parsed.heroBadgeText,
          heroHeadline: parsed.heroHeadline,
          heroSubheadline: parsed.heroSubheadline,
          contactPhone: parsed.contactPhone,
          contactEmail: parsed.contactEmail,
          contactAddress: parsed.contactAddress,
          whatsappNumber: parsed.whatsappNumber,
          instagramUrl: parsed.instagramUrl,
          facebookUrl: parsed.facebookUrl,
          youtubeUrl: parsed.youtubeUrl,
          announcementEnabled: parsed.announcementEnabled,
          announcementType: parsed.announcementType,
          announcementText: parsed.announcementText,
          announcementLinkLabel: parsed.announcementLinkLabel,
          announcementLinkUrl: parsed.announcementLinkUrl,
          internalAdminNotes: parsed.internalAdminNotes,
          updatedByAdminId: adminId,
        },
        create: {
          id: "default",
          cafeName: parsed.cafeName,
          brandSubtitle: parsed.brandSubtitle,
          tagline: parsed.tagline,
          logoUrl: parsed.logoUrl,
          faviconUrl: parsed.faviconUrl,
          heroBadgeText: parsed.heroBadgeText,
          heroHeadline: parsed.heroHeadline,
          heroSubheadline: parsed.heroSubheadline,
          contactPhone: parsed.contactPhone,
          contactEmail: parsed.contactEmail,
          contactAddress: parsed.contactAddress,
          whatsappNumber: parsed.whatsappNumber,
          instagramUrl: parsed.instagramUrl,
          facebookUrl: parsed.facebookUrl,
          youtubeUrl: parsed.youtubeUrl,
          announcementEnabled: parsed.announcementEnabled,
          announcementType: parsed.announcementType,
          announcementText: parsed.announcementText,
          announcementLinkLabel: parsed.announcementLinkLabel,
          announcementLinkUrl: parsed.announcementLinkUrl,
          internalAdminNotes: parsed.internalAdminNotes,
          updatedByAdminId: adminId,
        },
      });

      const d = await tx.deliveryConfig.upsert({
        where: { id: "default" },
        update: {
          cafeName: parsed.cafeName,
          tagline: parsed.tagline,
          whatsappNumber: parsed.whatsappNumber,
          operatingDays: parsed.operatingDays,
          operatingHours: parsed.operatingHours,
          isDeliveryEnabled: parsed.isDeliveryEnabled,
          isPickupEnabled: parsed.isPickupEnabled,
          estimatedDeliveryMins: parsed.estimatedDeliveryMins,
          isAcceptingOrders: parsed.isAcceptingOrders,
          closureReason: parsed.isAcceptingOrders ? null : parsed.closureReason,
        },
        create: {
          id: "default",
          cafeName: parsed.cafeName,
          tagline: parsed.tagline,
          isDeliveryEnabled: parsed.isDeliveryEnabled,
          isPickupEnabled: parsed.isPickupEnabled,
          pickupAddress: deliveryDefaults.pickupAddress,
          serviceAreas: deliveryDefaults.serviceAreas,
          servicePincodes: deliveryDefaults.servicePincodes,
          minOrderAmount: deliveryDefaults.minOrderAmount,
          deliveryFee: deliveryDefaults.deliveryFee,
          freeDeliveryThreshold: deliveryDefaults.freeDeliveryThreshold,
          operatingDays: parsed.operatingDays,
          operatingHours: parsed.operatingHours,
          deliverySlots: deliveryDefaults.deliverySlots as unknown as Prisma.InputJsonValue,
          estimatedDeliveryMins: parsed.estimatedDeliveryMins,
          whatsappNumber: parsed.whatsappNumber,
          allowOrderCancellation: deliveryDefaults.allowOrderCancellation,
          cancellableStatuses: deliveryDefaults.cancellableStatuses,
          isAcceptingOrders: parsed.isAcceptingOrders,
          closureReason: parsed.isAcceptingOrders ? null : parsed.closureReason,
        },
      });

      const b = await tx.offerBanner.findMany({
        orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
      });

      return { savedWebsite: w, savedDelivery: d, banners: b };
    });

    res.json({
      message: "Website & business settings updated.",
      settings: buildAdminWebsiteSettings({
        website: savedWebsite,
        delivery: savedDelivery,
        banners,
      }),
      banners,
    });
  })
);

// PATCH /api/admin/website-settings/closure — quick temporary storefront closure toggle
router.patch(
  "/closure",
  asyncHandler(async (req, res) => {
    const parsed = closureToggleSchema.parse(req.body ?? {});
    const existingDelivery = await prisma.deliveryConfig.findUnique({ where: { id: "default" } });
    const defaults = normalizeDeliveryConfig(existingDelivery);

    const savedDelivery = await prisma.deliveryConfig.upsert({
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
      message: savedDelivery.isAcceptingOrders
        ? "Website ordering reopened for customers."
        : "Temporary website ordering closure activated.",
      isAcceptingOrders: savedDelivery.isAcceptingOrders,
      closureReason: savedDelivery.closureReason,
    });
  })
);

// POST /api/admin/website-settings/banners — create a homepage promotional banner
router.post(
  "/banners",
  asyncHandler(async (req, res) => {
    const body = bannerBodySchema.parse(req.body ?? {});
    const existingCode = await prisma.offerBanner.findUnique({ where: { code: body.code } });
    if (existingCode) {
      throw new AppError(`A promotional banner with code "${body.code}" already exists.`, 409);
    }

    const banner = await prisma.offerBanner.create({
      data: body,
    });

    res.status(201).json({
      message: `Promotional banner "${banner.title}" created.`,
      banner,
    });
  })
);

// PATCH /api/admin/website-settings/banners/:id — edit or toggle promotional banner
router.patch(
  "/banners/:id",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const existing = await prisma.offerBanner.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError("Promotional banner not found.", 404);
    }

    const body = bannerBodySchema.partial().parse(req.body ?? {});
    if (body.code && body.code !== existing.code) {
      const collision = await prisma.offerBanner.findUnique({ where: { code: body.code } });
      if (collision) {
        throw new AppError(`A promotional banner with code "${body.code}" already exists.`, 409);
      }
    }

    const updated = await prisma.offerBanner.update({
      where: { id },
      data: body,
    });

    res.json({
      message: `Promotional banner "${updated.title}" updated.`,
      banner: updated,
    });
  })
);

// DELETE /api/admin/website-settings/banners/:id — remove a promotional banner
router.delete(
  "/banners/:id",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const existing = await prisma.offerBanner.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError("Promotional banner not found.", 404);
    }

    await prisma.offerBanner.delete({ where: { id } });
    res.json({ message: `Promotional banner "${existing.title}" removed.` });
  })
);

// POST /api/admin/website-settings/upload-asset — upload logo, favicon or banner image to Cloudinary
router.post(
  "/upload-asset",
  asyncHandler(async (req, res) => {
    const { dataUri } = uploadAssetSchema.parse(req.body ?? {});
    const uploaded = await uploadProductImageToCloudinary(dataUri, {
      folder: "akshav-cafe/branding",
    });
    res.status(201).json({
      message: "Brand image uploaded to Cloudinary.",
      ...uploaded,
    });
  })
);

export default router;
