import { DietType, Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { getCloudinaryConfig, uploadProductImageToCloudinary } from "../lib/cloudinary.js";
import { PERMISSIONS } from "../lib/permissions.js";
import { prisma } from "../lib/prisma.js";
import { requirePermission } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";

const router = Router();

function slugifyProductName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const imageUrlSchema = z
  .string()
  .trim()
  .min(1, "Product image URL is required.")
  .refine(
    (val) => val.startsWith("/") || /^https?:\/\/.+/i.test(val),
    "Image URL must be a relative path (/images/...) or a valid http(s) URL."
  );

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "Product slug must be at least 2 characters.")
  .max(90, "Product slug must be 90 characters or fewer.")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must use lowercase letters, numbers, and hyphens.");

const variantInputSchema = z
  .object({
    id: z.string().trim().min(1).optional(),
    label: z.string().trim().min(1, "Variant label is required.").max(50),
    price: z.coerce.number().int().min(1, "Variant price must be at least ₹1.").max(50000),
    discountedPrice: z
      .union([z.coerce.number().int().min(1).max(50000), z.null()])
      .optional()
      .default(null),
    isDefault: z.boolean().optional().default(false),
    isAvailable: z.boolean().optional().default(true),
    sortOrder: z.coerce.number().int().min(0).max(999).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.discountedPrice !== null && v.discountedPrice >= v.price) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["discountedPrice"],
        message: `Discounted price for "${v.label}" must be lower than its selling price (₹${v.price}).`,
      });
    }
  });

const addonInputSchema = z.object({
  id: z.string().trim().min(1).optional(),
  name: z.string().trim().min(1, "Add-on name is required.").max(60),
  price: z.coerce.number().int().min(0, "Add-on price cannot be negative.").max(10000),
  dietType: z.nativeEnum(DietType).optional().default(DietType.VEG),
  isAvailable: z.boolean().optional().default(true),
});

const productPayloadSchema = z
  .object({
    categoryId: z.string().trim().min(1, "Select a product category."),
    name: z
      .string()
      .trim()
      .min(2, "Product name must be at least 2 characters.")
      .max(100, "Product name must be 100 characters or fewer."),
    slug: slugSchema.optional(),
    description: z
      .string()
      .trim()
      .min(10, "Product description must be at least 10 characters.")
      .max(1200, "Product description must be 1200 characters or fewer."),
    ingredients: z
      .array(z.string().trim().min(1).max(80))
      .min(1, "List at least one key ingredient.")
      .max(40)
      .transform((list) => Array.from(new Set(list))),
    dietType: z.nativeEnum(DietType),
    imageUrl: imageUrlSchema,
    basePrice: z.coerce.number().int().min(1, "Selling price must be at least ₹1.").max(50000),
    discountedPrice: z
      .union([z.coerce.number().int().min(1).max(50000), z.null()])
      .optional()
      .default(null),
    isActive: z.boolean().optional().default(true),
    isAvailable: z.boolean().optional().default(true),
    isTodaysSpecial: z.boolean().optional().default(false),
    isBestseller: z.boolean().optional().default(false),
    dailyStockLimit: z
      .union([
        z.coerce.number().int().min(1, "Daily stock limit must be at least 1.").max(5000),
        z.null(),
      ])
      .optional()
      .default(null),
    prepTimeMins: z.coerce.number().int().min(1).max(240).optional().default(15),
    preparationNote: z
      .union([z.string().trim().max(300), z.null()])
      .optional()
      .transform((val) => (val && val.length > 0 ? val : null)),
    calories: z
      .union([z.coerce.number().int().min(0).max(5000), z.null()])
      .optional()
      .default(null),
    proteinGrams: z
      .union([z.coerce.number().int().min(0).max(500), z.null()])
      .optional()
      .default(null),
    variants: z.array(variantInputSchema).max(15).optional().default([]),
    addons: z.array(addonInputSchema).max(20).optional().default([]),
  })
  .superRefine((data, ctx) => {
    if (data.discountedPrice !== null && data.discountedPrice >= data.basePrice) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["discountedPrice"],
        message: `Discounted price must be lower than selling price (₹${data.basePrice}).`,
      });
    }

    const seenVariants = new Set<string>();
    let defaultCount = 0;
    for (const v of data.variants) {
      const normalized = v.label.toLowerCase();
      if (seenVariants.has(normalized)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["variants"],
          message: `Duplicate variant label "${v.label}".`,
        });
      }
      seenVariants.add(normalized);
      if (v.isDefault) defaultCount += 1;
    }
    if (defaultCount > 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["variants"],
        message: "Only one variant can be marked as the default portion.",
      });
    }

    const seenAddons = new Set<string>();
    for (const a of data.addons) {
      const normalized = a.name.toLowerCase();
      if (seenAddons.has(normalized)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["addons"],
          message: `Duplicate add-on name "${a.name}".`,
        });
      }
      seenAddons.add(normalized);
    }
  });

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(15),
  search: z.string().trim().max(100).optional().default(""),
  categoryId: z.string().trim().optional().default("ALL"),
  dietType: z.enum(["ALL", "VEG", "NON_VEG"]).optional().default("ALL"),
  status: z.enum(["ALL", "ACTIVE", "INACTIVE", "UNAVAILABLE"]).optional().default("ALL"),
});

const statusToggleSchema = z
  .object({
    isActive: z.boolean().optional(),
    isAvailable: z.boolean().optional(),
    dailyStockLimit: z.union([z.coerce.number().int().min(1).max(5000), z.null()]).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one status or stock field to update.",
  });

const uploadImageSchema = z.object({
  dataUri: z.string().min(20, "Image data is required."),
});

const adminProductInclude = {
  category: {
    select: { id: true, name: true, slug: true, isActive: true },
  },
  variants: {
    orderBy: { sortOrder: "asc" as const },
  },
  addons: {
    orderBy: { price: "asc" as const },
  },
  _count: {
    select: {
      orderItems: true,
      cartItems: true,
    },
  },
};

function normalizeVariantsForPersistence(variants: z.infer<typeof variantInputSchema>[]) {
  if (variants.length === 0) return [];
  const hasExplicitDefault = variants.some((v) => v.isDefault);
  return variants.map((v, idx) => ({
    ...v,
    isDefault: hasExplicitDefault ? v.isDefault : idx === 0,
    sortOrder: v.sortOrder ?? idx,
  }));
}

async function assertCategoryAndUniqueSlug(
  categoryId: string,
  slug: string,
  excludeProductId?: string
) {
  const [category, duplicate] = await Promise.all([
    prisma.category.findUnique({ where: { id: categoryId }, select: { id: true } }),
    prisma.product.findFirst({
      where: {
        slug: { equals: slug, mode: "insensitive" },
        ...(excludeProductId ? { id: { not: excludeProductId } } : {}),
      },
      select: { id: true, name: true },
    }),
  ]);

  if (!category) {
    throw new AppError("Selected product category does not exist.", 404);
  }

  if (duplicate) {
    throw new AppError(`Another product ("${duplicate.name}") already uses slug "${slug}".`, 409);
  }
}

// ============================================================================
// Cloudinary Image Upload Support (before /:id routes!)
// ============================================================================

// GET /api/admin/products/upload-config — reports whether Cloudinary env vars are configured
router.get(
  "/upload-config",
  requirePermission(PERMISSIONS.MENU_WRITE),
  asyncHandler(async (_req, res) => {
    const config = getCloudinaryConfig();
    res.json({
      configured: config.configured,
      cloudName: config.cloudName,
      folder: config.folder,
      maxFileSizeBytes: config.maxFileSizeBytes,
    });
  })
);

// POST /api/admin/products/upload-image — signed backend upload to Cloudinary
router.post(
  "/upload-image",
  requirePermission(PERMISSIONS.MENU_WRITE),
  asyncHandler(async (req, res) => {
    const { dataUri } = uploadImageSchema.parse(req.body ?? {});
    const uploaded = await uploadProductImageToCloudinary(dataUri);
    res.status(201).json({
      message: "Product image uploaded to Cloudinary.",
      ...uploaded,
    });
  })
);

// ============================================================================
// Admin Product CRUD & Availability Routes
// ============================================================================

// GET /api/admin/products — paginated/searchable/filterable product list for owners
router.get(
  "/",
  requirePermission(PERMISSIONS.MENU_READ),
  asyncHandler(async (req, res) => {
    const { page, limit, search, categoryId, dietType, status } = listQuerySchema.parse(req.query);

    const where: Prisma.ProductWhereInput = {
      ...(categoryId !== "ALL" ? { categoryId } : {}),
      ...(dietType !== "ALL" ? { dietType: dietType as DietType } : {}),
      ...(status === "ACTIVE"
        ? { isActive: true }
        : status === "INACTIVE"
          ? { isActive: false }
          : status === "UNAVAILABLE"
            ? { isAvailable: false }
            : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { slug: { contains: search, mode: "insensitive" } },
              { description: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const [totalItems, items, totalCount, activeCount, inactiveCount, unavailableCount] =
      await Promise.all([
        prisma.product.count({ where }),
        prisma.product.findMany({
          where,
          include: adminProductInclude,
          orderBy: [{ createdAt: "desc" }, { name: "asc" }],
          skip: (page - 1) * limit,
          take: limit,
        }),
        prisma.product.count(),
        prisma.product.count({ where: { isActive: true } }),
        prisma.product.count({ where: { isActive: false } }),
        prisma.product.count({ where: { isAvailable: false } }),
      ]);

    const totalPages = Math.max(1, Math.ceil(totalItems / limit));

    res.json({
      items,
      pagination: {
        page,
        limit,
        totalItems,
        totalPages,
      },
      counts: {
        total: totalCount,
        active: activeCount,
        inactive: inactiveCount,
        unavailable: unavailableCount,
      },
    });
  })
);

// GET /api/admin/products/:id — fetch full admin product record by ID
router.get(
  "/:id",
  requirePermission(PERMISSIONS.MENU_READ),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const product = await prisma.product.findUnique({
      where: { id },
      include: adminProductInclude,
    });

    if (!product) {
      throw new AppError("Product not found.", 404);
    }

    res.json({ product });
  })
);

// POST /api/admin/products — create product with variants & add-ons transactionally
router.post(
  "/",
  requirePermission(PERMISSIONS.MENU_WRITE),
  asyncHandler(async (req, res) => {
    const parsed = productPayloadSchema.parse(req.body ?? {});
    const derivedSlug = parsed.slug ?? slugifyProductName(parsed.name);

    if (!derivedSlug || derivedSlug.length < 2) {
      throw new AppError("Could not derive a valid product slug from name.", 400);
    }

    await assertCategoryAndUniqueSlug(parsed.categoryId, derivedSlug);
    const normalizedVariants = normalizeVariantsForPersistence(parsed.variants);

    const created = await prisma.product.create({
      data: {
        categoryId: parsed.categoryId,
        name: parsed.name,
        slug: derivedSlug,
        description: parsed.description,
        ingredients: parsed.ingredients,
        dietType: parsed.dietType,
        imageUrl: parsed.imageUrl,
        basePrice: parsed.basePrice,
        discountedPrice: parsed.discountedPrice,
        isActive: parsed.isActive,
        isAvailable: parsed.isAvailable,
        isTodaysSpecial: parsed.isTodaysSpecial,
        isBestseller: parsed.isBestseller,
        dailyStockLimit: parsed.dailyStockLimit,
        prepTimeMins: parsed.prepTimeMins,
        preparationNote: parsed.preparationNote,
        calories: parsed.calories,
        proteinGrams: parsed.proteinGrams,
        ...(normalizedVariants.length > 0
          ? {
              variants: {
                create: normalizedVariants.map((v) => ({
                  label: v.label,
                  price: v.price,
                  discountedPrice: v.discountedPrice,
                  isDefault: v.isDefault,
                  isAvailable: v.isAvailable,
                  sortOrder: v.sortOrder,
                })),
              },
            }
          : {}),
        ...(parsed.addons.length > 0
          ? {
              addons: {
                create: parsed.addons.map((a) => ({
                  name: a.name,
                  price: a.price,
                  dietType: a.dietType,
                  isAvailable: a.isAvailable,
                })),
              },
            }
          : {}),
      },
      include: adminProductInclude,
    });

    res.status(201).json({
      message: `Product "${created.name}" created successfully.`,
      product: created,
    });
  })
);

// PATCH /api/admin/products/:id — updates product details, pricing, stock, variants, and add-ons
router.patch(
  "/:id",
  requirePermission(PERMISSIONS.MENU_WRITE),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const existing = await prisma.product.findUnique({
      where: { id },
      include: {
        variants: { select: { id: true } },
        addons: { select: { id: true } },
      },
    });

    if (!existing) {
      throw new AppError("Product not found.", 404);
    }

    const parsed = productPayloadSchema.parse(req.body ?? {});
    const nextSlug =
      parsed.slug ??
      (parsed.name !== existing.name ? slugifyProductName(parsed.name) : existing.slug);

    if (!nextSlug || nextSlug.length < 2) {
      throw new AppError("Could not derive a valid product slug from name.", 400);
    }

    await assertCategoryAndUniqueSlug(parsed.categoryId, nextSlug, id);
    const normalizedVariants = normalizeVariantsForPersistence(parsed.variants);

    const existingVariantIdSet = new Set(existing.variants.map((v) => v.id));
    const existingAddonIdSet = new Set(existing.addons.map((a) => a.id));

    const keepVariantIds = normalizedVariants
      .map((v) => v.id)
      .filter((vid): vid is string => Boolean(vid && existingVariantIdSet.has(vid)));

    const keepAddonIds = parsed.addons
      .map((a) => a.id)
      .filter((aid): aid is string => Boolean(aid && existingAddonIdSet.has(aid)));

    const updated = await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id },
        data: {
          categoryId: parsed.categoryId,
          name: parsed.name,
          slug: nextSlug,
          description: parsed.description,
          ingredients: parsed.ingredients,
          dietType: parsed.dietType,
          imageUrl: parsed.imageUrl,
          basePrice: parsed.basePrice,
          discountedPrice: parsed.discountedPrice,
          isActive: parsed.isActive,
          isAvailable: parsed.isAvailable,
          isTodaysSpecial: parsed.isTodaysSpecial,
          isBestseller: parsed.isBestseller,
          dailyStockLimit: parsed.dailyStockLimit,
          prepTimeMins: parsed.prepTimeMins,
          preparationNote: parsed.preparationNote,
          calories: parsed.calories,
          proteinGrams: parsed.proteinGrams,
        },
      });

      await tx.productVariant.deleteMany({
        where: {
          productId: id,
          ...(keepVariantIds.length > 0 ? { id: { notIn: keepVariantIds } } : {}),
        },
      });

      for (const variant of normalizedVariants) {
        if (variant.id && existingVariantIdSet.has(variant.id)) {
          await tx.productVariant.update({
            where: { id: variant.id },
            data: {
              label: variant.label,
              price: variant.price,
              discountedPrice: variant.discountedPrice,
              isDefault: variant.isDefault,
              isAvailable: variant.isAvailable,
              sortOrder: variant.sortOrder,
            },
          });
        } else {
          await tx.productVariant.create({
            data: {
              productId: id,
              label: variant.label,
              price: variant.price,
              discountedPrice: variant.discountedPrice,
              isDefault: variant.isDefault,
              isAvailable: variant.isAvailable,
              sortOrder: variant.sortOrder,
            },
          });
        }
      }

      await tx.productAddon.deleteMany({
        where: {
          productId: id,
          ...(keepAddonIds.length > 0 ? { id: { notIn: keepAddonIds } } : {}),
        },
      });

      for (const addon of parsed.addons) {
        if (addon.id && existingAddonIdSet.has(addon.id)) {
          await tx.productAddon.update({
            where: { id: addon.id },
            data: {
              name: addon.name,
              price: addon.price,
              dietType: addon.dietType,
              isAvailable: addon.isAvailable,
            },
          });
        } else {
          await tx.productAddon.create({
            data: {
              productId: id,
              name: addon.name,
              price: addon.price,
              dietType: addon.dietType,
              isAvailable: addon.isAvailable,
            },
          });
        }
      }

      return tx.product.findUnique({
        where: { id },
        include: adminProductInclude,
      });
    });

    res.json({
      message: `Product "${updated!.name}" updated successfully.`,
      product: updated,
    });
  })
);

// PATCH /api/admin/products/:id/status — quick toggle for isActive, isAvailable, or dailyStockLimit
router.patch(
  "/:id/status",
  requirePermission(PERMISSIONS.MENU_WRITE),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const existing = await prisma.product.findUnique({ where: { id }, select: { id: true } });

    if (!existing) {
      throw new AppError("Product not found.", 404);
    }

    const parsed = statusToggleSchema.parse(req.body ?? {});
    const updated = await prisma.product.update({
      where: { id },
      data: {
        ...(parsed.isActive !== undefined ? { isActive: parsed.isActive } : {}),
        ...(parsed.isAvailable !== undefined ? { isAvailable: parsed.isAvailable } : {}),
        ...(parsed.dailyStockLimit !== undefined
          ? { dailyStockLimit: parsed.dailyStockLimit }
          : {}),
      },
      include: adminProductInclude,
    });

    res.json({
      message: `Updated status settings for "${updated.name}".`,
      product: updated,
    });
  })
);

// DELETE /api/admin/products/:id — safely delete un-ordered product or block if referenced in orders
router.delete(
  "/:id",
  requirePermission(PERMISSIONS.MENU_WRITE),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const existing = await prisma.product.findUnique({
      where: { id },
      include: {
        _count: { select: { orderItems: true } },
      },
    });

    if (!existing) {
      throw new AppError("Product not found.", 404);
    }

    if (existing._count.orderItems > 0) {
      throw new AppError(
        `Cannot permanently delete "${existing.name}" because it appears in ${existing._count.orderItems} customer order item(s). Deactivate it instead to hide it from the menu safely.`,
        409
      );
    }

    await prisma.product.delete({ where: { id } });

    res.json({
      message: `Product "${existing.name}" deleted cleanly.`,
      id,
    });
  })
);

export default router;
