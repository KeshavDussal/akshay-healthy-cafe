import { DietType, Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { normalizeDeliveryConfig } from "../lib/deliverySettings.js";
import { buildPublicWebsiteSettings } from "../lib/websiteSettings.js";
import { prisma } from "../lib/prisma.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";

const router = Router();

const productInclude = {
  category: {
    select: { id: true, name: true, slug: true, description: true, sortOrder: true },
  },
  variants: {
    where: { isAvailable: true },
    orderBy: { sortOrder: "asc" as const },
  },
  addons: {
    where: { isAvailable: true },
    orderBy: { price: "asc" as const },
  },
};

const productDetailInclude = {
  category: {
    select: { id: true, name: true, slug: true, description: true, sortOrder: true },
  },
  variants: {
    orderBy: { sortOrder: "asc" as const },
  },
  addons: {
    orderBy: { price: "asc" as const },
  },
};

const validateSelectionSchema = z.object({
  variantId: z.string().trim().min(1).optional(),
  addonIds: z.array(z.string().trim().min(1)).optional().default([]),
  quantity: z.coerce
    .number()
    .int()
    .min(1, "Quantity must be at least 1")
    .max(20, "Maximum quantity per item is 20")
    .default(1),
});

const productQuerySchema = z.object({
  category: z.string().trim().optional(),
  diet: z.enum(["VEG", "NON_VEG"]).optional(),
  search: z.string().trim().optional(),
  special: z.enum(["true", "false"]).optional(),
  bestseller: z.enum(["true", "false"]).optional(),
  sort: z.enum(["category", "popular", "price_asc", "price_desc"]).optional().default("category"),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(6),
});

function getEffectivePrice(product: {
  basePrice: number;
  discountedPrice: number | null;
  variants: Array<{ price: number; discountedPrice: number | null; isDefault: boolean }>;
}): number {
  const defaultVariant = product.variants.find((v) => v.isDefault) ?? product.variants[0];
  if (defaultVariant) {
    return defaultVariant.discountedPrice ?? defaultVariant.price;
  }
  return product.discountedPrice ?? product.basePrice;
}

function getTodayIstStartUtc(now = new Date()): Date {
  const istDateStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return new Date(`${istDateStr}T00:00:00.000+05:30`);
}

async function attachRemainingBatchStock<T extends { id: string; dailyStockLimit: number | null }>(
  products: T[]
): Promise<Array<T & { remainingStockToday?: number | null }>> {
  if (products.length === 0) return products;
  const limitedIds = products.filter((p) => p.dailyStockLimit !== null).map((p) => p.id);
  if (limitedIds.length === 0) {
    return products.map((p) => ({ ...p, remainingStockToday: null }));
  }

  const partialPrisma = prisma as Partial<typeof prisma>;
  if (typeof partialPrisma.orderItem?.findMany !== "function") {
    return products.map((p) => ({
      ...p,
      remainingStockToday: p.dailyStockLimit,
    }));
  }

  try {
    const startOfDay = getTodayIstStartUtc();
    const todaysItems = await partialPrisma.orderItem.findMany({
      where: {
        productId: { in: limitedIds },
        order: {
          placedAt: { gte: startOfDay },
          status: { notIn: ["CANCELLED", "REJECTED"] },
        },
      },
      select: { productId: true, quantity: true },
    });

    const soldMap = new Map<string, number>();
    for (const item of todaysItems) {
      if (!item.productId) continue;
      soldMap.set(item.productId, (soldMap.get(item.productId) ?? 0) + item.quantity);
    }

    return products.map((p) => {
      if (p.dailyStockLimit === null) {
        return { ...p, remainingStockToday: null };
      }
      const sold = soldMap.get(p.id) ?? 0;
      return {
        ...p,
        remainingStockToday: Math.max(0, p.dailyStockLimit - sold),
      };
    });
  } catch {
    return products.map((p) => ({
      ...p,
      remainingStockToday: p.dailyStockLimit,
    }));
  }
}

// GET /api/website-settings — strictly customer-safe public business & branding settings
router.get(
  "/website-settings",
  asyncHandler(async (_req, res) => {
    const hasWebsiteSettings =
      typeof (prisma as Partial<typeof prisma>).websiteSettings?.findUnique === "function";

    const [website, delivery, offers] = await Promise.all([
      hasWebsiteSettings ? prisma.websiteSettings.findUnique({ where: { id: "default" } }) : null,
      prisma.deliveryConfig.findUnique({ where: { id: "default" } }),
      prisma.offerBanner.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
      }),
    ]);

    res.json({
      settings: buildPublicWebsiteSettings({ website, delivery, banners: offers }),
    });
  })
);

// GET /api/home — aggregated payload for Storefront Home Page
router.get(
  "/home",
  asyncHandler(async (_req, res) => {
    const activeProductFilter = { isActive: true, isAvailable: true };
    const hasWebsiteSettings =
      typeof (prisma as Partial<typeof prisma>).websiteSettings?.findUnique === "function";

    const [
      deliveryConfig,
      websiteSettings,
      offers,
      categories,
      todaysSpecials,
      bestsellers,
      reviews,
    ] = await Promise.all([
      prisma.deliveryConfig.findUnique({ where: { id: "default" } }),
      hasWebsiteSettings ? prisma.websiteSettings.findUnique({ where: { id: "default" } }) : null,
      prisma.offerBanner.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.category.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        include: {
          _count: { select: { products: { where: activeProductFilter } } },
        },
      }),
      prisma.product.findMany({
        where: {
          isTodaysSpecial: true,
          isActive: true,
          isAvailable: true,
          category: { isActive: true },
        },
        include: productInclude,
        orderBy: [{ popularityScore: "desc" }, { createdAt: "asc" }],
      }),
      prisma.product.findMany({
        where: {
          isBestseller: true,
          isActive: true,
          isAvailable: true,
          category: { isActive: true },
        },
        include: productInclude,
        orderBy: [{ popularityScore: "desc" }, { createdAt: "asc" }],
      }),
      prisma.customerReview.findMany({
        where: { isFeatured: true },
        orderBy: { createdAt: "desc" },
        take: 6,
      }),
    ]);

    const [enrichedSpecials, enrichedBestsellers] = await Promise.all([
      attachRemainingBatchStock(todaysSpecials),
      attachRemainingBatchStock(bestsellers),
    ]);

    const partialPrisma = prisma as Partial<typeof prisma>;
    let combinedReviews = reviews;
    if (typeof partialPrisma.orderReview?.findMany === "function") {
      try {
        const verifiedOrderReviews = await partialPrisma.orderReview.findMany({
          where: { rating: { gte: 4 }, comment: { not: null } },
          orderBy: { createdAt: "desc" },
          take: 4,
          select: {
            id: true,
            rating: true,
            comment: true,
            createdAt: true,
            user: { select: { fullName: true } },
            order: {
              select: {
                deliveryAddressSnapshot: true,
                items: { select: { productName: true }, take: 1 },
              },
            },
          },
        });
        const mappedVerified = verifiedOrderReviews
          .filter((r) => Boolean(r.comment?.trim()))
          .map((r) => {
            const addr = r.order.deliveryAddressSnapshot as {
              addressLine2?: string;
              city?: string;
            } | null;
            return {
              id: `verified-${r.id}`,
              customerName: r.user.fullName,
              location: addr?.addressLine2 || addr?.city || "Pune",
              rating: r.rating,
              comment: r.comment!.trim(),
              productOrdered: r.order.items[0]?.productName ?? "Healthy Meal Order",
              isFeatured: true,
              createdAt: r.createdAt,
            };
          });
        combinedReviews = [...mappedVerified, ...reviews].slice(0, 6);
      } catch {
        combinedReviews = reviews;
      }
    }

    res.json({
      deliveryConfig: normalizeDeliveryConfig(deliveryConfig),
      websiteSettings: buildPublicWebsiteSettings({
        website: websiteSettings,
        delivery: deliveryConfig,
        banners: offers,
      }),
      offers,
      categories: categories.map((cat) => ({
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        imageUrl: cat.imageUrl,
        sortOrder: cat.sortOrder,
        isActive: cat.isActive,
        productCount: cat._count.products,
      })),
      todaysSpecials: enrichedSpecials,
      bestsellers: enrichedBestsellers,
      reviews: combinedReviews,
    });
  })
);

// GET /api/categories — public listing of active categories by display priority
router.get(
  "/categories",
  asyncHandler(async (_req, res) => {
    const categories = await prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: {
        _count: { select: { products: { where: { isActive: true, isAvailable: true } } } },
      },
    });

    res.json(
      categories.map((cat) => ({
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        imageUrl: cat.imageUrl,
        sortOrder: cat.sortOrder,
        isActive: cat.isActive,
        productCount: cat._count.products,
      }))
    );
  })
);

// GET /api/categories/:slug — public single active category lookup
router.get(
  "/categories/:slug",
  asyncHandler(async (req, res) => {
    const slug = String(req.params.slug ?? "").trim();
    if (!slug) {
      throw new AppError("Category slug is required", 400);
    }

    const category = await prisma.category.findFirst({
      where: { slug, isActive: true },
      include: {
        _count: { select: { products: { where: { isActive: true, isAvailable: true } } } },
      },
    });

    if (!category) {
      throw new AppError("Category not found", 404);
    }

    res.json({
      id: category.id,
      name: category.name,
      slug: category.slug,
      description: category.description,
      imageUrl: category.imageUrl,
      sortOrder: category.sortOrder,
      isActive: category.isActive,
      productCount: category._count.products,
    });
  })
);

// GET /api/products — customer catalogue (active & available only, filtered, sorted, paginated)
router.get(
  "/products",
  asyncHandler(async (req, res) => {
    const parsed = productQuerySchema.parse(req.query);

    const where: Prisma.ProductWhereInput = {
      isActive: true,
      isAvailable: true,
      category:
        parsed.category && parsed.category !== "all"
          ? { slug: parsed.category, isActive: true }
          : { isActive: true },
    };

    if (parsed.diet) {
      where.dietType = parsed.diet as DietType;
    }

    if (parsed.special === "true") {
      where.isTodaysSpecial = true;
    }

    if (parsed.bestseller === "true") {
      where.isBestseller = true;
    }

    if (parsed.search) {
      where.OR = [
        { name: { contains: parsed.search, mode: "insensitive" } },
        { description: { contains: parsed.search, mode: "insensitive" } },
        { ingredients: { hasSome: [parsed.search] } },
      ];
    }

    const skip = (parsed.page - 1) * parsed.limit;

    if (parsed.sort === "price_asc" || parsed.sort === "price_desc") {
      const allMatching = await prisma.product.findMany({
        where,
        include: productInclude,
      });

      const sorted = allMatching.sort((a, b) => {
        const diff = getEffectivePrice(a) - getEffectivePrice(b);
        if (diff !== 0) {
          return parsed.sort === "price_asc" ? diff : -diff;
        }
        return a.name.localeCompare(b.name);
      });

      const totalItems = sorted.length;
      const totalPages = Math.max(1, Math.ceil(totalItems / parsed.limit));
      const items = await attachRemainingBatchStock(sorted.slice(skip, skip + parsed.limit));

      res.json({
        items,
        pagination: {
          page: parsed.page,
          limit: parsed.limit,
          totalItems,
          totalPages,
        },
      });
      return;
    }

    const orderBy: Prisma.ProductOrderByWithRelationInput[] =
      parsed.sort === "popular"
        ? [{ popularityScore: "desc" }, { isBestseller: "desc" }, { name: "asc" }]
        : [{ category: { sortOrder: "asc" } }, { popularityScore: "desc" }, { name: "asc" }];

    const [totalItems, items] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({
        where,
        include: productInclude,
        orderBy,
        skip,
        take: parsed.limit,
      }),
    ]);

    const totalPages = Math.max(1, Math.ceil(totalItems / parsed.limit));
    const enrichedItems = await attachRemainingBatchStock(items);

    res.json({
      items: enrichedItems,
      pagination: {
        page: parsed.page,
        limit: parsed.limit,
        totalItems,
        totalPages,
      },
    });
  })
);

// GET /api/products/:slug — customer single active & available product lookup
// Includes variant & addon availability metadata so the UI can disable unavailable options
router.get(
  "/products/:slug",
  asyncHandler(async (req, res) => {
    const slug = String(req.params.slug ?? "").trim();
    if (!slug) {
      throw new AppError("Product slug is required", 400);
    }

    const product = await prisma.product.findFirst({
      where: {
        slug,
        isActive: true,
        isAvailable: true,
        category: { isActive: true },
      },
      include: productDetailInclude,
    });

    if (!product) {
      throw new AppError("Product not found", 404);
    }

    const [enriched] = await attachRemainingBatchStock([product]);
    res.json(enriched ?? product);
  })
);

// POST /api/products/:slug/validate-selection — authoritative server-side configuration & pricing check
router.post(
  "/products/:slug/validate-selection",
  asyncHandler(async (req, res) => {
    const slug = String(req.params.slug ?? "").trim();
    if (!slug) {
      throw new AppError("Product slug is required", 400);
    }

    const parsed = validateSelectionSchema.parse(req.body ?? {});
    const uniqueAddonIds = Array.from(new Set(parsed.addonIds));

    const product = await prisma.product.findFirst({
      where: {
        slug,
        isActive: true,
        category: { isActive: true },
      },
      include: productDetailInclude,
    });

    if (!product) {
      throw new AppError("Product not found", 404);
    }

    if (!product.isAvailable) {
      throw new AppError("Product is currently unavailable", 409);
    }

    let selectedVariant: (typeof product.variants)[number] | null = null;
    if (parsed.variantId) {
      const matched = product.variants.find((variant) => variant.id === parsed.variantId);
      if (!matched) {
        throw new AppError("Selected variant does not belong to this product", 400);
      }
      if (!matched.isAvailable) {
        throw new AppError(`Variant "${matched.label}" is currently unavailable`, 409);
      }
      selectedVariant = matched;
    } else if (product.variants.length > 0) {
      const defaultAvailable =
        product.variants.find((variant) => variant.isDefault && variant.isAvailable) ??
        product.variants.find((variant) => variant.isAvailable) ??
        null;
      if (!defaultAvailable) {
        throw new AppError("No available variants for this product", 409);
      }
      selectedVariant = defaultAvailable;
    }

    const selectedAddons: (typeof product.addons)[number][] = [];
    for (const addonId of uniqueAddonIds) {
      const matched = product.addons.find((addon) => addon.id === addonId);
      if (!matched) {
        throw new AppError("One or more selected add-ons do not belong to this product", 400);
      }
      if (!matched.isAvailable) {
        throw new AppError(`Add-on "${matched.name}" is currently unavailable`, 409);
      }
      selectedAddons.push(matched);
    }

    const variantOriginalPrice = selectedVariant ? selectedVariant.price : product.basePrice;
    const variantPrice = selectedVariant
      ? (selectedVariant.discountedPrice ?? selectedVariant.price)
      : (product.discountedPrice ?? product.basePrice);
    const addonsTotal = selectedAddons.reduce((sum, addon) => sum + addon.price, 0);

    const unitOriginalPrice = variantOriginalPrice + addonsTotal;
    const unitPrice = variantPrice + addonsTotal;
    const unitSavings = Math.max(0, unitOriginalPrice - unitPrice);

    const totalOriginalPrice = unitOriginalPrice * parsed.quantity;
    const totalPrice = unitPrice * parsed.quantity;
    const totalSavings = Math.max(0, totalOriginalPrice - totalPrice);

    res.json({
      valid: true,
      product: {
        id: product.id,
        name: product.name,
        slug: product.slug,
        imageUrl: product.imageUrl,
        dietType: product.dietType,
        prepTimeMins: product.prepTimeMins,
      },
      selectedVariant: selectedVariant
        ? {
            id: selectedVariant.id,
            label: selectedVariant.label,
            price: selectedVariant.price,
            discountedPrice: selectedVariant.discountedPrice,
          }
        : null,
      selectedAddons: selectedAddons.map((addon) => ({
        id: addon.id,
        name: addon.name,
        price: addon.price,
        dietType: addon.dietType,
      })),
      quantity: parsed.quantity,
      pricing: {
        variantOriginalPrice,
        variantPrice,
        addonsTotal,
        unitOriginalPrice,
        unitPrice,
        unitSavings,
        totalOriginalPrice,
        totalPrice,
        totalSavings,
        currency: "INR" as const,
      },
      note: "Configuration verified by server. Cart & checkout persistence will arrive in the cart update.",
    });
  })
);

// GET /api/cart-upsells — free delivery threshold, active coupon milestones & affordable quick-add items
router.get(
  "/cart-upsells",
  asyncHandler(async (_req, res) => {
    const now = new Date();
    const partialPrisma = prisma as Partial<typeof prisma>;

    const [deliveryRecord, candidates, coupons] = await Promise.all([
      prisma.deliveryConfig.findUnique({ where: { id: "default" } }),
      prisma.product.findMany({
        where: {
          isActive: true,
          isAvailable: true,
          category: { isActive: true },
        },
        include: productInclude,
        orderBy: [{ popularityScore: "desc" }, { basePrice: "asc" }],
        take: 24,
      }),
      typeof partialPrisma.coupon?.findMany === "function"
        ? partialPrisma.coupon.findMany({
            where: {
              isActive: true,
              startsAt: { lte: now },
              expiresAt: { gte: now },
            },
            orderBy: [{ minOrderAmount: "asc" }, { discountValue: "desc" }],
            select: {
              code: true,
              title: true,
              description: true,
              discountType: true,
              discountValue: true,
              maxDiscountAmount: true,
              minOrderAmount: true,
              isFirstOrderOnly: true,
            },
          })
        : Promise.resolve([]),
    ]);

    const delivery = normalizeDeliveryConfig(deliveryRecord);
    const enrichedCandidates = await attachRemainingBatchStock(candidates);

    const suggestions = enrichedCandidates
      .map((p) => ({ product: p, effectivePrice: getEffectivePrice(p) }))
      .filter((entry) => entry.effectivePrice > 0)
      .sort((a, b) => {
        const aUnder100 = a.effectivePrice <= 100 ? 0 : 1;
        const bUnder100 = b.effectivePrice <= 100 ? 0 : 1;
        if (aUnder100 !== bUnder100) return aUnder100 - bUnder100;
        const aUnder150 = a.effectivePrice <= 150 ? 0 : 1;
        const bUnder150 = b.effectivePrice <= 150 ? 0 : 1;
        if (aUnder150 !== bUnder150) return aUnder150 - bUnder150;
        return a.effectivePrice - b.effectivePrice;
      })
      .slice(0, 8)
      .map((entry) => entry.product);

    res.json({
      delivery: {
        freeDeliveryThreshold: delivery.freeDeliveryThreshold,
        deliveryFee: delivery.deliveryFee,
        minOrderAmount: delivery.minOrderAmount,
      },
      activeCoupons: coupons,
      suggestions,
    });
  })
);

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

// GET /api/sitemap.xml — dynamic XML sitemap for all active storefront pages, categories & dishes
router.get(
  "/sitemap.xml",
  asyncHandler(async (_req, res) => {
    const rawOrigin = (
      process.env.SITE_URL ||
      process.env.CLIENT_ORIGIN ||
      "https://akshavhealthycafe.com"
    )
      .split(",")[0]
      .trim()
      .replace(/\/+$/, "");
    const baseUrl =
      rawOrigin.includes("localhost") || rawOrigin.includes("127.0.0.1")
        ? "https://akshavhealthycafe.com"
        : rawOrigin;

    const [categories, products] = await Promise.all([
      prisma.category.findMany({
        where: { isActive: true },
        select: { slug: true, updatedAt: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      }),
      prisma.product.findMany({
        where: { isActive: true, category: { isActive: true } },
        select: { slug: true, updatedAt: true },
        orderBy: { popularityScore: "desc" },
      }),
    ]);

    const staticEntries = [
      { loc: `${baseUrl}/`, changefreq: "daily", priority: "1.0", lastmod: null as string | null },
      { loc: `${baseUrl}/menu`, changefreq: "daily", priority: "0.9", lastmod: null },
      { loc: `${baseUrl}/categories`, changefreq: "weekly", priority: "0.8", lastmod: null },
      { loc: `${baseUrl}/subscriptions`, changefreq: "weekly", priority: "0.8", lastmod: null },
      { loc: `${baseUrl}/party-orders`, changefreq: "weekly", priority: "0.7", lastmod: null },
      { loc: `${baseUrl}/about`, changefreq: "monthly", priority: "0.6", lastmod: null },
      { loc: `${baseUrl}/contact`, changefreq: "monthly", priority: "0.6", lastmod: null },
    ];

    const categoryEntries = categories.map((cat) => ({
      loc: `${baseUrl}/menu?category=${encodeURIComponent(cat.slug)}`,
      changefreq: "weekly",
      priority: "0.8",
      lastmod: cat.updatedAt ? new Date(cat.updatedAt).toISOString().slice(0, 10) : null,
    }));

    const productEntries = products.map((prod) => ({
      loc: `${baseUrl}/products/${encodeURIComponent(prod.slug)}`,
      changefreq: "weekly",
      priority: "0.8",
      lastmod: prod.updatedAt ? new Date(prod.updatedAt).toISOString().slice(0, 10) : null,
    }));

    const urlNodes = [...staticEntries, ...categoryEntries, ...productEntries]
      .map(
        (entry) =>
          `  <url>\n    <loc>${escapeXml(entry.loc)}</loc>\n${
            entry.lastmod ? `    <lastmod>${escapeXml(entry.lastmod)}</lastmod>\n` : ""
          }    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`
      )
      .join("\n");

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlNodes}\n</urlset>\n`;

    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(xml);
  })
);

export default router;
