import { CouponDiscountType, Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { getCouponLifecycleStatus, normalizeCouponCode } from "../lib/coupons.js";
import { PERMISSIONS } from "../lib/permissions.js";
import { prisma } from "../lib/prisma.js";
import { requirePermission } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";

const router = Router();
router.use(requirePermission(PERMISSIONS.MENU_WRITE));

const couponCodeSchema = z
  .string()
  .trim()
  .transform((v) => normalizeCouponCode(v))
  .refine(
    (v) => /^[A-Z0-9_-]{3,32}$/.test(v),
    "Coupon code must be 3–32 characters using uppercase letters, numbers, hyphens, or underscores."
  );

const nullableDateSchema = z
  .union([z.string(), z.date(), z.null()])
  .optional()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    if (val instanceof Date) return val;
    const trimmed = val.trim();
    if (!trimmed) return null;
    const parsed = new Date(trimmed);
    return parsed;
  })
  .refine(
    (val) => val === undefined || val === null || !Number.isNaN(val.getTime()),
    "Invalid date/time format."
  );

const nullablePositiveIntSchema = z
  .union([z.coerce.number().int().min(1), z.literal(""), z.null()])
  .optional()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || val === "") return null;
    return val;
  });

const baseCouponObject = {
  code: couponCodeSchema,
  title: z
    .string()
    .trim()
    .min(3, "Offer title must be at least 3 characters.")
    .max(120, "Offer title must be 120 characters or fewer."),
  description: z
    .union([z.string(), z.null()])
    .optional()
    .transform((val) => {
      if (val === undefined) return undefined;
      if (val === null) return null;
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine(
      (val) => val === undefined || val === null || val.length <= 300,
      "Description must be 300 characters or fewer."
    ),
  discountType: z.nativeEnum(CouponDiscountType, {
    errorMap: () => ({ message: "Discount type must be PERCENTAGE or FLAT." }),
  }),
  discountValue: z.coerce
    .number()
    .int("Discount value must be a whole number.")
    .min(1, "Discount value must be at least 1.")
    .max(50000, "Discount value exceeds allowed maximum."),
  maxDiscountAmount: nullablePositiveIntSchema,
  minOrderAmount: z.coerce
    .number()
    .int("Minimum order amount must be a whole rupee amount.")
    .min(0, "Minimum order amount cannot be negative.")
    .max(100000)
    .default(0),
  isFirstOrderOnly: z.boolean().default(false),
  usageLimit: nullablePositiveIntSchema,
  perUserLimit: z
    .union([z.coerce.number().int().min(1).max(100), z.literal(""), z.null()])
    .optional()
    .transform((val) => {
      if (val === undefined) return 1;
      if (val === null || val === "") return null;
      return val;
    }),
  startsAt: nullableDateSchema,
  expiresAt: nullableDateSchema,
  isActive: z.boolean().default(true),
  productIds: z.array(z.string().trim().min(1)).optional().default([]),
};

const createCouponSchema = z.object(baseCouponObject).superRefine((data, ctx) => {
  if (data.discountType === CouponDiscountType.PERCENTAGE && data.discountValue > 100) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["discountValue"],
      message: "Percentage discount must be between 1% and 100%.",
    });
  }
  if (
    data.discountType === CouponDiscountType.FLAT &&
    data.maxDiscountAmount !== undefined &&
    data.maxDiscountAmount !== null &&
    data.maxDiscountAmount < data.discountValue
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["maxDiscountAmount"],
      message: "Max discount cap cannot be lower than the flat discount amount.",
    });
  }
  if (data.startsAt && data.expiresAt && data.expiresAt <= data.startsAt) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["expiresAt"],
      message: "Expiry date/time must be later than start date/time.",
    });
  }
});

const updateCouponSchema = z.object({
  code: baseCouponObject.code.optional(),
  title: baseCouponObject.title.optional(),
  description: baseCouponObject.description,
  discountType: baseCouponObject.discountType.optional(),
  discountValue: baseCouponObject.discountValue.optional(),
  maxDiscountAmount: nullablePositiveIntSchema,
  minOrderAmount: z.coerce
    .number()
    .int("Minimum order amount must be a whole rupee amount.")
    .min(0)
    .max(100000)
    .optional(),
  isFirstOrderOnly: z.boolean().optional(),
  usageLimit: nullablePositiveIntSchema,
  perUserLimit: z
    .union([z.coerce.number().int().min(1).max(100), z.literal(""), z.null()])
    .optional()
    .transform((val) => {
      if (val === undefined) return undefined;
      if (val === null || val === "") return null;
      return val;
    }),
  startsAt: nullableDateSchema,
  expiresAt: nullableDateSchema,
  isActive: z.boolean().optional(),
  productIds: z.array(z.string().trim().min(1)).optional(),
});

const listCouponsQuerySchema = z.object({
  search: z.string().trim().optional().default(""),
  status: z
    .enum(["ALL", "ACTIVE", "SCHEDULED", "EXPIRED", "DISABLED", "EXHAUSTED"])
    .optional()
    .default("ALL"),
  discountType: z.enum(["ALL", "PERCENTAGE", "FLAT"]).optional().default("ALL"),
});

const couponInclude = {
  applicableProducts: {
    include: {
      product: {
        select: {
          id: true,
          name: true,
          slug: true,
          dietType: true,
          isActive: true,
        },
      },
    },
  },
  _count: {
    select: {
      usages: true,
    },
  },
} as const;

type CouponWithRelations = Prisma.CouponGetPayload<{ include: typeof couponInclude }>;

function serializeAdminCoupon(
  coupon: CouponWithRelations,
  totalDiscountGranted = 0,
  now = new Date()
) {
  return {
    id: coupon.id,
    code: coupon.code,
    title: coupon.title,
    description: coupon.description,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    maxDiscountAmount: coupon.maxDiscountAmount,
    minOrderAmount: coupon.minOrderAmount,
    isFirstOrderOnly: coupon.isFirstOrderOnly,
    usageLimit: coupon.usageLimit,
    perUserLimit: coupon.perUserLimit,
    usageCount: coupon.usageCount,
    recordedUsagesCount: coupon._count.usages,
    totalDiscountGranted,
    startsAt: coupon.startsAt,
    expiresAt: coupon.expiresAt,
    isActive: coupon.isActive,
    isStackable: coupon.isStackable,
    lifecycleStatus: getCouponLifecycleStatus(coupon, now),
    productSpecific: coupon.applicableProducts.length > 0,
    applicableProducts: coupon.applicableProducts.map((ap) => ap.product),
    createdAt: coupon.createdAt,
    updatedAt: coupon.updatedAt,
  };
}

// GET /api/admin/coupons — list coupons, KPI summary, usage stats & selectable products
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const query = listCouponsQuerySchema.parse(req.query);
    const now = new Date();

    const [coupons, usageAggregates, selectableProducts] = await Promise.all([
      prisma.coupon.findMany({
        include: couponInclude,
        orderBy: [{ createdAt: "desc" }],
      }),
      prisma.couponUsage.groupBy({
        by: ["couponId"],
        _sum: { discountAmount: true },
        _count: { id: true },
      }),
      prisma.product.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          slug: true,
          dietType: true,
          basePrice: true,
          discountedPrice: true,
          category: { select: { name: true } },
        },
        orderBy: [{ name: "asc" }],
      }),
    ]);

    const discountSumByCoupon = new Map<string, number>();
    let totalDiscountGrantedAll = 0;
    let totalRedemptionsAll = 0;

    for (const row of usageAggregates) {
      const granted = row._sum.discountAmount ?? 0;
      discountSumByCoupon.set(row.couponId, granted);
      totalDiscountGrantedAll += granted;
      totalRedemptionsAll += row._count.id;
    }

    const enrichedAll = coupons.map((c) =>
      serializeAdminCoupon(c, discountSumByCoupon.get(c.id) ?? 0, now)
    );

    const searchLower = query.search.toLowerCase();
    const filtered = enrichedAll.filter((c) => {
      if (query.status !== "ALL" && c.lifecycleStatus !== query.status) {
        return false;
      }
      if (query.discountType !== "ALL" && c.discountType !== query.discountType) {
        return false;
      }
      if (searchLower) {
        const matchesCode = c.code.toLowerCase().includes(searchLower);
        const matchesTitle = c.title.toLowerCase().includes(searchLower);
        const matchesDesc = (c.description ?? "").toLowerCase().includes(searchLower);
        if (!matchesCode && !matchesTitle && !matchesDesc) {
          return false;
        }
      }
      return true;
    });

    res.json({
      items: filtered,
      summary: {
        totalCoupons: enrichedAll.length,
        activeCoupons: enrichedAll.filter((c) => c.lifecycleStatus === "ACTIVE").length,
        scheduledCoupons: enrichedAll.filter((c) => c.lifecycleStatus === "SCHEDULED").length,
        expiredCoupons: enrichedAll.filter((c) => c.lifecycleStatus === "EXPIRED").length,
        disabledCoupons: enrichedAll.filter((c) => c.lifecycleStatus === "DISABLED").length,
        totalRedemptions: totalRedemptionsAll,
        totalDiscountGranted: totalDiscountGrantedAll,
      },
      products: selectableProducts.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        dietType: p.dietType,
        price: p.discountedPrice ?? p.basePrice,
        categoryName: p.category.name,
      })),
    });
  })
);

// GET /api/admin/coupons/:id — single coupon details & recent redemption history
router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const coupon = await prisma.coupon.findUnique({
      where: { id },
      include: couponInclude,
    });

    if (!coupon) {
      throw new AppError("Coupon not found.", 404);
    }

    const [usages, agg] = await Promise.all([
      prisma.couponUsage.findMany({
        where: { couponId: id },
        orderBy: { usedAt: "desc" },
        take: 50,
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
              phone: true,
            },
          },
          order: {
            select: {
              id: true,
              orderNumber: true,
              status: true,
              subtotal: true,
              totalAmount: true,
              placedAt: true,
            },
          },
        },
      }),
      prisma.couponUsage.aggregate({
        where: { couponId: id },
        _sum: { discountAmount: true },
      }),
    ]);

    res.json({
      coupon: serializeAdminCoupon(coupon, agg._sum.discountAmount ?? 0),
      usages,
    });
  })
);

// POST /api/admin/coupons — create promotional coupon
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const data = createCouponSchema.parse(req.body ?? {});

    const existing = await prisma.coupon.findUnique({
      where: { code: data.code },
      select: { id: true },
    });
    if (existing) {
      throw new AppError(`Coupon code "${data.code}" already exists.`, 409);
    }

    const uniqueProductIds = Array.from(new Set(data.productIds));
    if (uniqueProductIds.length > 0) {
      const validCount = await prisma.product.count({
        where: { id: { in: uniqueProductIds } },
      });
      if (validCount !== uniqueProductIds.length) {
        throw new AppError("One or more selected products could not be found.", 400);
      }
    }

    const created = await prisma.coupon.create({
      data: {
        code: data.code,
        title: data.title,
        description: data.description ?? null,
        discountType: data.discountType,
        discountValue: data.discountValue,
        maxDiscountAmount: data.maxDiscountAmount ?? null,
        minOrderAmount: data.minOrderAmount,
        isFirstOrderOnly: data.isFirstOrderOnly,
        usageLimit: data.usageLimit ?? null,
        perUserLimit: data.perUserLimit === undefined ? 1 : data.perUserLimit,
        startsAt: data.startsAt ?? null,
        expiresAt: data.expiresAt ?? null,
        isActive: data.isActive,
        isStackable: false,
        applicableProducts:
          uniqueProductIds.length > 0
            ? {
                create: uniqueProductIds.map((productId) => ({ productId })),
              }
            : undefined,
      },
      include: couponInclude,
    });

    res.status(201).json({
      message: `Coupon "${created.code}" created successfully.`,
      coupon: serializeAdminCoupon(created, 0),
    });
  })
);

// PATCH /api/admin/coupons/:id — update coupon configuration & product applicability
router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const existing = await prisma.coupon.findUnique({
      where: { id },
      include: couponInclude,
    });

    if (!existing) {
      throw new AppError("Coupon not found.", 404);
    }

    const data = updateCouponSchema.parse(req.body ?? {});

    const nextCode = data.code ?? existing.code;
    if (nextCode !== existing.code) {
      const conflict = await prisma.coupon.findUnique({
        where: { code: nextCode },
        select: { id: true },
      });
      if (conflict) {
        throw new AppError(`Another coupon already uses code "${nextCode}".`, 409);
      }
    }

    const nextDiscountType = data.discountType ?? existing.discountType;
    const nextDiscountValue = data.discountValue ?? existing.discountValue;
    const nextMaxDiscount =
      data.maxDiscountAmount !== undefined ? data.maxDiscountAmount : existing.maxDiscountAmount;
    const nextStartsAt = data.startsAt !== undefined ? data.startsAt : existing.startsAt;
    const nextExpiresAt = data.expiresAt !== undefined ? data.expiresAt : existing.expiresAt;

    if (nextDiscountType === CouponDiscountType.PERCENTAGE && nextDiscountValue > 100) {
      throw new AppError("Percentage discount must be between 1% and 100%.", 400);
    }
    if (
      nextDiscountType === CouponDiscountType.FLAT &&
      nextMaxDiscount !== null &&
      nextMaxDiscount < nextDiscountValue
    ) {
      throw new AppError("Max discount cap cannot be lower than the flat discount amount.", 400);
    }
    if (nextStartsAt && nextExpiresAt && nextExpiresAt <= nextStartsAt) {
      throw new AppError("Expiry date/time must be later than start date/time.", 400);
    }

    const uniqueProductIds =
      data.productIds !== undefined ? Array.from(new Set(data.productIds)) : undefined;

    if (uniqueProductIds && uniqueProductIds.length > 0) {
      const validCount = await prisma.product.count({
        where: { id: { in: uniqueProductIds } },
      });
      if (validCount !== uniqueProductIds.length) {
        throw new AppError("One or more selected products could not be found.", 400);
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (uniqueProductIds !== undefined) {
        await tx.couponProduct.deleteMany({ where: { couponId: id } });
      }

      return tx.coupon.update({
        where: { id },
        data: {
          code: nextCode,
          title: data.title ?? existing.title,
          description: data.description !== undefined ? data.description : existing.description,
          discountType: nextDiscountType,
          discountValue: nextDiscountValue,
          maxDiscountAmount: nextMaxDiscount,
          minOrderAmount: data.minOrderAmount ?? existing.minOrderAmount,
          isFirstOrderOnly: data.isFirstOrderOnly ?? existing.isFirstOrderOnly,
          usageLimit: data.usageLimit !== undefined ? data.usageLimit : existing.usageLimit,
          perUserLimit: data.perUserLimit !== undefined ? data.perUserLimit : existing.perUserLimit,
          startsAt: nextStartsAt,
          expiresAt: nextExpiresAt,
          isActive: data.isActive ?? existing.isActive,
          applicableProducts:
            uniqueProductIds && uniqueProductIds.length > 0
              ? {
                  create: uniqueProductIds.map((productId) => ({ productId })),
                }
              : undefined,
        },
        include: couponInclude,
      });
    });

    const agg = await prisma.couponUsage.aggregate({
      where: { couponId: id },
      _sum: { discountAmount: true },
    });

    res.json({
      message: `Coupon "${updated.code}" updated successfully.`,
      coupon: serializeAdminCoupon(updated, agg._sum.discountAmount ?? 0),
    });
  })
);

// PATCH /api/admin/coupons/:id/toggle — quickly enable or disable a coupon
router.patch(
  "/:id/toggle",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const existing = await prisma.coupon.findUnique({ where: { id } });

    if (!existing) {
      throw new AppError("Coupon not found.", 404);
    }

    const bodySchema = z.object({ isActive: z.boolean().optional() });
    const parsed = bodySchema.parse(req.body ?? {});
    const nextActive = parsed.isActive ?? !existing.isActive;

    const updated = await prisma.coupon.update({
      where: { id },
      data: { isActive: nextActive },
      include: couponInclude,
    });

    const agg = await prisma.couponUsage.aggregate({
      where: { couponId: id },
      _sum: { discountAmount: true },
    });

    res.json({
      message: `Coupon "${updated.code}" is now ${nextActive ? "enabled" : "disabled"}.`,
      coupon: serializeAdminCoupon(updated, agg._sum.discountAmount ?? 0),
    });
  })
);

export default router;
