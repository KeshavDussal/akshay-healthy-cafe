import { DietType, Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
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

// GET /api/home — aggregated payload for Storefront Home Page
router.get(
  "/home",
  asyncHandler(async (_req, res) => {
    const activeProductFilter = { isActive: true, isAvailable: true };

    const [deliveryConfig, offers, categories, todaysSpecials, bestsellers, reviews] =
      await Promise.all([
        prisma.deliveryConfig.findUnique({ where: { id: "default" } }),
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

    res.json({
      deliveryConfig,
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
      todaysSpecials,
      bestsellers,
      reviews,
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
      const items = sorted.slice(skip, skip + parsed.limit);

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

    res.json({
      items,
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
      include: productInclude,
    });

    if (!product) {
      throw new AppError("Product not found", 404);
    }

    res.json(product);
  })
);

export default router;
