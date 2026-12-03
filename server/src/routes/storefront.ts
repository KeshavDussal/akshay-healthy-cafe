import { DietType, Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";

const router = Router();

const productInclude = {
  category: {
    select: { id: true, name: true, slug: true },
  },
  variants: {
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
  availableOnly: z.enum(["true", "false"]).optional(),
});

// GET /api/home — aggregated payload for Storefront Home Page
router.get(
  "/home",
  asyncHandler(async (_req, res) => {
    const [deliveryConfig, offers, categories, todaysSpecials, bestsellers, reviews] =
      await Promise.all([
        prisma.deliveryConfig.findUnique({ where: { id: "default" } }),
        prisma.offerBanner.findMany({
          where: { isActive: true },
          orderBy: { sortOrder: "asc" },
        }),
        prisma.category.findMany({
          where: { isActive: true },
          orderBy: { sortOrder: "asc" },
          include: {
            _count: { select: { products: true } },
          },
        }),
        prisma.product.findMany({
          where: { isTodaysSpecial: true },
          include: productInclude,
          orderBy: { createdAt: "asc" },
        }),
        prisma.product.findMany({
          where: { isBestseller: true },
          include: productInclude,
          orderBy: { createdAt: "asc" },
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
        productCount: cat._count.products,
      })),
      todaysSpecials,
      bestsellers,
      reviews,
    });
  })
);

// GET /api/categories
router.get(
  "/categories",
  asyncHandler(async (_req, res) => {
    const categories = await prisma.category.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      include: {
        _count: { select: { products: true } },
      },
    });

    res.json(
      categories.map((cat) => ({
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        imageUrl: cat.imageUrl,
        productCount: cat._count.products,
      }))
    );
  })
);

// GET /api/products
router.get(
  "/products",
  asyncHandler(async (req, res) => {
    const parsed = productQuerySchema.parse(req.query);

    const where: Prisma.ProductWhereInput = {};

    if (parsed.category && parsed.category !== "all") {
      where.category = { slug: parsed.category };
    }

    if (parsed.diet) {
      where.dietType = parsed.diet as DietType;
    }

    if (parsed.special === "true") {
      where.isTodaysSpecial = true;
    }

    if (parsed.bestseller === "true") {
      where.isBestseller = true;
    }

    if (parsed.availableOnly === "true") {
      where.isAvailable = true;
    }

    if (parsed.search) {
      where.OR = [
        { name: { contains: parsed.search, mode: "insensitive" } },
        { description: { contains: parsed.search, mode: "insensitive" } },
        { ingredients: { hasSome: [parsed.search] } },
      ];
    }

    const products = await prisma.product.findMany({
      where,
      include: productInclude,
      orderBy: [{ category: { sortOrder: "asc" } }, { name: "asc" }],
    });

    res.json(products);
  })
);

// GET /api/products/:slug
router.get(
  "/products/:slug",
  asyncHandler(async (req, res) => {
    const slug = String(req.params.slug ?? "").trim();
    if (!slug) {
      throw new AppError("Product slug is required", 400);
    }

    const product = await prisma.product.findUnique({
      where: { slug },
      include: productInclude,
    });

    if (!product) {
      throw new AppError("Product not found", 404);
    }

    res.json(product);
  })
);

export default router;
