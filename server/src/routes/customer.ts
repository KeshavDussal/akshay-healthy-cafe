import { DietType } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";
import { normalizeEmail, normalizeMobileNumber } from "./auth.js";

const router = Router();

const MOBILE_REGEX = /^[6-9]\d{9}$/;
const PINCODE_REGEX = /^[1-9]\d{5}$/;

const optionalNullableText = (maxLen: number, label: string) =>
  z
    .union([z.string(), z.null()])
    .optional()
    .transform((val) => {
      if (val === undefined) return undefined;
      if (val === null) return null;
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine(
      (val) => val === undefined || val === null || val.length <= maxLen,
      `${label} must be ${maxLen} characters or fewer.`
    );

const updateProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(80, "Full name must be 80 characters or fewer.")
    .optional(),
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address.")
    .max(160)
    .transform(normalizeEmail)
    .optional(),
  phone: z
    .string()
    .trim()
    .transform(normalizeMobileNumber)
    .refine((val) => MOBILE_REGEX.test(val), "Please enter a valid 10-digit Indian mobile number.")
    .optional(),
  dietPreference: z.union([z.nativeEnum(DietType), z.null()]).optional(),
  deliveryInstructions: optionalNullableText(250, "Delivery instructions"),
  whatsappOptIn: z.boolean().optional(),
});

const addressFieldsSchema = z.object({
  label: z
    .string()
    .trim()
    .min(2, "Address label must be at least 2 characters.")
    .max(30, "Address label must be 30 characters or fewer."),
  recipientName: z
    .string()
    .trim()
    .min(2, "Recipient name must be at least 2 characters.")
    .max(80, "Recipient name must be 80 characters or fewer."),
  contactPhone: z
    .string()
    .trim()
    .transform(normalizeMobileNumber)
    .refine(
      (val) => MOBILE_REGEX.test(val),
      "Please enter a valid 10-digit Indian contact number."
    ),
  addressLine1: z
    .string()
    .trim()
    .min(5, "House/Flat/Street details must be at least 5 characters.")
    .max(160, "Address line 1 must be 160 characters or fewer."),
  addressLine2: optionalNullableText(160, "Address line 2"),
  landmark: optionalNullableText(100, "Landmark"),
  city: z
    .string()
    .trim()
    .min(2, "City must be at least 2 characters.")
    .max(60, "City must be 60 characters or fewer."),
  state: z
    .string()
    .trim()
    .min(2, "State must be at least 2 characters.")
    .max(60, "State must be 60 characters or fewer."),
  pincode: z
    .string()
    .trim()
    .refine((val) => PINCODE_REGEX.test(val), "Please enter a valid 6-digit Indian pincode."),
  deliveryNotes: optionalNullableText(200, "Delivery notes"),
  isDefault: z.boolean().optional().default(false),
});

const updateAddressSchema = z.object({
  label: addressFieldsSchema.shape.label.optional(),
  recipientName: addressFieldsSchema.shape.recipientName.optional(),
  contactPhone: addressFieldsSchema.shape.contactPhone.optional(),
  addressLine1: addressFieldsSchema.shape.addressLine1.optional(),
  addressLine2: optionalNullableText(160, "Address line 2"),
  landmark: optionalNullableText(100, "Landmark"),
  city: addressFieldsSchema.shape.city.optional(),
  state: addressFieldsSchema.shape.state.optional(),
  pincode: addressFieldsSchema.shape.pincode.optional(),
  deliveryNotes: optionalNullableText(200, "Delivery notes"),
  isDefault: z.boolean().optional(),
});

const profileSelect = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  createdAt: true,
  role: {
    select: {
      code: true,
      name: true,
    },
  },
  customerProfile: {
    select: {
      dietPreference: true,
      deliveryInstructions: true,
      whatsappOptIn: true,
      updatedAt: true,
    },
  },
  _count: {
    select: {
      addresses: true,
    },
  },
};

function serializeProfile(user: {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  createdAt: Date;
  role: { code: string; name: string };
  customerProfile?: {
    dietPreference: DietType | null;
    deliveryInstructions: string | null;
    whatsappOptIn: boolean;
  } | null;
  _count?: { addresses: number };
}) {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role.code,
    roleName: user.role.name,
    dietPreference: user.customerProfile?.dietPreference ?? null,
    deliveryInstructions: user.customerProfile?.deliveryInstructions ?? null,
    whatsappOptIn: user.customerProfile?.whatsappOptIn ?? true,
    addressCount: user._count?.addresses ?? 0,
    createdAt: user.createdAt,
  };
}

// GET /api/customer/profile — returns authenticated customer's profile & preferences
router.get(
  "/profile",
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.auth!.userId },
      select: profileSelect,
    });

    if (!user) {
      throw new AppError("Customer profile not found.", 404);
    }

    res.json({
      profile: serializeProfile(user),
    });
  })
);

// PATCH /api/customer/profile — updates authenticated customer's name, email, phone & preferences
router.patch(
  "/profile",
  asyncHandler(async (req, res) => {
    const parsed = updateProfileSchema.parse(req.body ?? {});

    const hasUserFields =
      parsed.fullName !== undefined || parsed.email !== undefined || parsed.phone !== undefined;
    const hasProfileFields =
      parsed.dietPreference !== undefined ||
      parsed.deliveryInstructions !== undefined ||
      parsed.whatsappOptIn !== undefined;

    if (!hasUserFields && !hasProfileFields) {
      throw new AppError("Provide at least one profile field to update.", 400);
    }

    if (parsed.email) {
      const existingEmail = await prisma.user.findFirst({
        where: {
          email: parsed.email,
          NOT: { id: req.auth!.userId },
        },
        select: { id: true },
      });

      if (existingEmail) {
        throw new AppError("An account with this email address already exists.", 409);
      }
    }

    if (parsed.phone) {
      const existingPhone = await prisma.user.findFirst({
        where: {
          phone: parsed.phone,
          NOT: { id: req.auth!.userId },
        },
        select: { id: true },
      });

      if (existingPhone) {
        throw new AppError("An account with this mobile number already exists.", 409);
      }
    }

    const updated = await prisma.user.update({
      where: { id: req.auth!.userId },
      data: {
        ...(parsed.fullName !== undefined ? { fullName: parsed.fullName } : {}),
        ...(parsed.email !== undefined ? { email: parsed.email } : {}),
        ...(parsed.phone !== undefined ? { phone: parsed.phone } : {}),
        ...(hasProfileFields
          ? {
              customerProfile: {
                upsert: {
                  create: {
                    dietPreference: parsed.dietPreference ?? null,
                    deliveryInstructions: parsed.deliveryInstructions ?? null,
                    whatsappOptIn: parsed.whatsappOptIn ?? true,
                  },
                  update: {
                    ...(parsed.dietPreference !== undefined
                      ? { dietPreference: parsed.dietPreference }
                      : {}),
                    ...(parsed.deliveryInstructions !== undefined
                      ? { deliveryInstructions: parsed.deliveryInstructions }
                      : {}),
                    ...(parsed.whatsappOptIn !== undefined
                      ? { whatsappOptIn: parsed.whatsappOptIn }
                      : {}),
                  },
                },
              },
            }
          : {}),
      },
      select: profileSelect,
    });

    res.json({
      message: "Profile updated successfully.",
      profile: serializeProfile(updated),
    });
  })
);

// GET /api/customer/addresses — lists all saved delivery addresses for authenticated customer
router.get(
  "/addresses",
  asyncHandler(async (req, res) => {
    const addresses = await prisma.address.findMany({
      where: { userId: req.auth!.userId },
      orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
    });

    res.json({ addresses });
  })
);

// POST /api/customer/addresses — adds a validated delivery address for authenticated customer
router.post(
  "/addresses",
  asyncHandler(async (req, res) => {
    const parsed = addressFieldsSchema.parse(req.body ?? {});

    const created = await prisma.$transaction(async (tx) => {
      const existingCount = await tx.address.count({
        where: { userId: req.auth!.userId },
      });

      const shouldBeDefault = existingCount === 0 || parsed.isDefault;

      if (shouldBeDefault && existingCount > 0) {
        await tx.address.updateMany({
          where: { userId: req.auth!.userId, isDefault: true },
          data: { isDefault: false },
        });
      }

      return tx.address.create({
        data: {
          userId: req.auth!.userId,
          label: parsed.label,
          recipientName: parsed.recipientName,
          contactPhone: parsed.contactPhone,
          addressLine1: parsed.addressLine1,
          addressLine2: parsed.addressLine2 ?? null,
          landmark: parsed.landmark ?? null,
          city: parsed.city,
          state: parsed.state,
          pincode: parsed.pincode,
          deliveryNotes: parsed.deliveryNotes ?? null,
          isDefault: shouldBeDefault,
        },
      });
    });

    res.status(201).json({
      message: "Delivery address added successfully.",
      address: created,
    });
  })
);

// PATCH /api/customer/addresses/:id — updates an existing saved address owned by customer
router.patch(
  "/addresses/:id",
  asyncHandler(async (req, res) => {
    const addressId = String(req.params.id ?? "").trim();
    if (!addressId) {
      throw new AppError("Address ID is required.", 400);
    }

    const parsed = updateAddressSchema.parse(req.body ?? {});
    if (Object.values(parsed).every((value) => value === undefined)) {
      throw new AppError("Provide at least one address field to update.", 400);
    }

    const existing = await prisma.address.findUnique({
      where: { id: addressId },
    });

    if (!existing) {
      throw new AppError("Delivery address not found.", 404);
    }

    if (existing.userId !== req.auth!.userId) {
      throw new AppError("Forbidden: you can only manage your own delivery addresses.", 403);
    }

    const updated = await prisma.$transaction(async (tx) => {
      let nextDefault = parsed.isDefault;

      if (parsed.isDefault === true) {
        await tx.address.updateMany({
          where: {
            userId: req.auth!.userId,
            NOT: { id: addressId },
            isDefault: true,
          },
          data: { isDefault: false },
        });
      } else if (parsed.isDefault === false && existing.isDefault) {
        const replacement = await tx.address.findFirst({
          where: {
            userId: req.auth!.userId,
            NOT: { id: addressId },
          },
          orderBy: { updatedAt: "desc" },
        });

        if (replacement) {
          await tx.address.update({
            where: { id: replacement.id },
            data: { isDefault: true },
          });
        } else {
          // Single remaining address stays default
          nextDefault = true;
        }
      }

      return tx.address.update({
        where: { id: addressId },
        data: {
          ...(parsed.label !== undefined ? { label: parsed.label } : {}),
          ...(parsed.recipientName !== undefined ? { recipientName: parsed.recipientName } : {}),
          ...(parsed.contactPhone !== undefined ? { contactPhone: parsed.contactPhone } : {}),
          ...(parsed.addressLine1 !== undefined ? { addressLine1: parsed.addressLine1 } : {}),
          ...(parsed.addressLine2 !== undefined ? { addressLine2: parsed.addressLine2 } : {}),
          ...(parsed.landmark !== undefined ? { landmark: parsed.landmark } : {}),
          ...(parsed.city !== undefined ? { city: parsed.city } : {}),
          ...(parsed.state !== undefined ? { state: parsed.state } : {}),
          ...(parsed.pincode !== undefined ? { pincode: parsed.pincode } : {}),
          ...(parsed.deliveryNotes !== undefined ? { deliveryNotes: parsed.deliveryNotes } : {}),
          ...(nextDefault !== undefined ? { isDefault: nextDefault } : {}),
        },
      });
    });

    res.json({
      message: "Delivery address updated successfully.",
      address: updated,
    });
  })
);

// PATCH /api/customer/addresses/:id/default — marks an address as default delivery address
router.patch(
  "/addresses/:id/default",
  asyncHandler(async (req, res) => {
    const addressId = String(req.params.id ?? "").trim();
    if (!addressId) {
      throw new AppError("Address ID is required.", 400);
    }

    const existing = await prisma.address.findUnique({
      where: { id: addressId },
    });

    if (!existing) {
      throw new AppError("Delivery address not found.", 404);
    }

    if (existing.userId !== req.auth!.userId) {
      throw new AppError("Forbidden: you can only manage your own delivery addresses.", 403);
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.address.updateMany({
        where: { userId: req.auth!.userId, isDefault: true },
        data: { isDefault: false },
      });

      return tx.address.update({
        where: { id: addressId },
        data: { isDefault: true },
      });
    });

    res.json({
      message: "Default delivery address updated.",
      address: updated,
    });
  })
);

// DELETE /api/customer/addresses/:id — removes an address owned by the customer
router.delete(
  "/addresses/:id",
  asyncHandler(async (req, res) => {
    const addressId = String(req.params.id ?? "").trim();
    if (!addressId) {
      throw new AppError("Address ID is required.", 400);
    }

    const existing = await prisma.address.findUnique({
      where: { id: addressId },
    });

    if (!existing) {
      throw new AppError("Delivery address not found.", 404);
    }

    if (existing.userId !== req.auth!.userId) {
      throw new AppError("Forbidden: you can only manage your own delivery addresses.", 403);
    }

    await prisma.$transaction(async (tx) => {
      await tx.address.delete({ where: { id: addressId } });

      if (existing.isDefault) {
        const nextDefault = await tx.address.findFirst({
          where: { userId: req.auth!.userId },
          orderBy: { updatedAt: "desc" },
        });
        if (nextDefault) {
          await tx.address.update({
            where: { id: nextDefault.id },
            data: { isDefault: true },
          });
        }
      }
    });

    res.json({
      message: "Delivery address deleted.",
    });
  })
);

// ============================================================================
// Customer Favourites Management
// ============================================================================

// GET /api/customer/favorites — lists customer's saved favourite dishes
router.get(
  "/favorites",
  asyncHandler(async (req, res) => {
    const favorites = await prisma.customerFavorite.findMany({
      where: {
        userId: req.auth!.userId,
        product: {
          isActive: true,
          category: { isActive: true },
        },
      },
      orderBy: { createdAt: "desc" },
      include: {
        product: {
          include: {
            category: {
              select: { id: true, name: true, slug: true, description: true, sortOrder: true },
            },
            variants: {
              where: { isAvailable: true },
              orderBy: { sortOrder: "asc" },
            },
            addons: {
              where: { isAvailable: true },
              orderBy: { price: "asc" },
            },
          },
        },
      },
    });

    res.json({
      items: favorites.map((fav) => ({
        id: fav.id,
        productId: fav.productId,
        createdAt: fav.createdAt,
        product: fav.product,
      })),
      favoriteProductIds: favorites.map((fav) => fav.productId),
      totalCount: favorites.length,
    });
  })
);

// POST /api/customer/favorites/:productId — adds a dish to customer favourites (idempotent)
router.post(
  "/favorites/:productId",
  asyncHandler(async (req, res) => {
    const productId = String(req.params.productId ?? "").trim();
    if (!productId) {
      throw new AppError("Product ID is required.", 400);
    }

    const product = await prisma.product.findFirst({
      where: {
        id: productId,
        isActive: true,
        category: { isActive: true },
      },
      select: { id: true, name: true },
    });

    if (!product) {
      throw new AppError("Dish not found or no longer active on menu.", 404);
    }

    const favorite = await prisma.customerFavorite.upsert({
      where: {
        userId_productId: {
          userId: req.auth!.userId,
          productId,
        },
      },
      update: {},
      create: {
        userId: req.auth!.userId,
        productId,
      },
    });

    res.status(201).json({
      message: `${product.name} saved to your favourites.`,
      favorited: true,
      favorite,
    });
  })
);

// DELETE /api/customer/favorites/:productId — removes a dish from customer favourites
router.delete(
  "/favorites/:productId",
  asyncHandler(async (req, res) => {
    const productId = String(req.params.productId ?? "").trim();
    if (!productId) {
      throw new AppError("Product ID is required.", 400);
    }

    await prisma.customerFavorite.deleteMany({
      where: {
        userId: req.auth!.userId,
        productId,
      },
    });

    res.json({
      message: "Removed from your favourites.",
      favorited: false,
      productId,
    });
  })
);

export default router;
