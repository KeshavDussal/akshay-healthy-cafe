import { InventoryUnit, Prisma, StockMovementType } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import {
  applyStockMovement,
  computeIngredientStockFlags,
  roundStockQty,
  slugifyIngredientName,
} from "../lib/inventory.js";
import { prisma } from "../lib/prisma.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";

const router = Router();

const listInventoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  search: z.string().trim().max(100).optional().default(""),
  category: z.string().trim().optional().default("ALL"),
  status: z.enum(["ALL", "ACTIVE", "INACTIVE"]).optional().default("ACTIVE"),
  lowStockOnly: z.enum(["true", "false"]).optional().default("false"),
});

const listMovementsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  ingredientId: z.string().trim().optional().default("ALL"),
  type: z
    .enum(["ALL", "ADDITION", "CONSUMPTION", "ADJUSTMENT", "WASTAGE"])
    .optional()
    .default("ALL"),
});

const createIngredientSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Ingredient name must be at least 2 characters.")
    .max(80, "Ingredient name must be 80 characters or fewer."),
  category: z.string().trim().min(2).max(50).default("Pantry"),
  unit: z.nativeEnum(InventoryUnit),
  initialStock: z.coerce
    .number()
    .min(0, "Initial stock cannot be negative.")
    .max(1000000)
    .optional()
    .default(0),
  minThreshold: z.coerce
    .number()
    .min(0, "Minimum threshold cannot be negative.")
    .max(1000000)
    .default(0),
  costPerUnit: z
    .union([z.coerce.number().int().min(0).max(100000), z.null()])
    .optional()
    .default(null),
  supplierName: z
    .union([z.string().trim().max(100), z.null()])
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  isActive: z.boolean().optional().default(true),
  initialNote: z.string().trim().max(250).optional(),
});

const updateIngredientSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    category: z.string().trim().min(2).max(50).optional(),
    unit: z.nativeEnum(InventoryUnit).optional(),
    minThreshold: z.coerce.number().min(0).max(1000000).optional(),
    costPerUnit: z.union([z.coerce.number().int().min(0).max(100000), z.null()]).optional(),
    supplierName: z
      .union([z.string().trim().max(100), z.null()])
      .optional()
      .transform((v) => (v === undefined ? undefined : v && v.length > 0 ? v : null)),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one ingredient field to update.",
  });

const recordMovementSchema = z.object({
  type: z.nativeEnum(StockMovementType),
  /** Positive quantity for ADDITION / CONSUMPTION / WASTAGE; signed quantityDelta for ADJUSTMENT */
  quantity: z.coerce.number().refine((v) => v !== 0 && Number.isFinite(v), {
    message: "Quantity must be a non-zero number.",
  }),
  unitCost: z.union([z.coerce.number().int().min(0).max(100000), z.null()]).optional(),
  totalCost: z.union([z.coerce.number().int().min(0).max(10000000), z.null()]).optional(),
  supplierName: z.union([z.string().trim().max(100), z.null()]).optional(),
  reason: z.string().trim().max(250).optional(),
});

function formatIngredient<
  T extends {
    id: string;
    name: string;
    slug: string;
    category: string;
    unit: InventoryUnit;
    currentStock: number;
    minThreshold: number;
    costPerUnit: number | null;
    supplierName: string | null;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
    _count?: { movements: number; recipeItems: number };
  },
>(ingredient: T) {
  const flags = computeIngredientStockFlags(ingredient);
  return {
    ...ingredient,
    ...flags,
    movementCount: ingredient._count?.movements ?? 0,
    recipeUsageCount: ingredient._count?.recipeItems ?? 0,
  };
}

// ============================================================================
// Movement & Purchase History Endpoints (before /:id!)
// ============================================================================

// GET /api/admin/inventory/movements — complete stock movement audit log
router.get(
  "/movements",
  asyncHandler(async (req, res) => {
    const { page, limit, ingredientId, type } = listMovementsQuerySchema.parse(req.query);

    const where: Prisma.StockMovementWhereInput = {
      ...(ingredientId !== "ALL" ? { ingredientId } : {}),
      ...(type !== "ALL" ? { type: type as StockMovementType } : {}),
    };

    const [totalItems, items] = await Promise.all([
      prisma.stockMovement.count({ where }),
      prisma.stockMovement.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          ingredient: {
            select: {
              id: true,
              name: true,
              unit: true,
              category: true,
            },
          },
        },
      }),
    ]);

    res.json({
      items,
      pagination: {
        page,
        limit,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / limit)),
      },
    });
  })
);

// GET /api/admin/inventory/purchases — dedicated purchase history (ADDITION movements + spend)
router.get(
  "/purchases",
  asyncHandler(async (req, res) => {
    const { page, limit, ingredientId } = listMovementsQuerySchema.parse(req.query);

    const where: Prisma.StockMovementWhereInput = {
      type: StockMovementType.ADDITION,
      ...(ingredientId !== "ALL" ? { ingredientId } : {}),
    };

    const [totalItems, items, spendAggregate] = await Promise.all([
      prisma.stockMovement.count({ where }),
      prisma.stockMovement.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          ingredient: {
            select: {
              id: true,
              name: true,
              unit: true,
              category: true,
            },
          },
        },
      }),
      prisma.stockMovement.aggregate({
        where,
        _sum: { totalCost: true },
      }),
    ]);

    res.json({
      items,
      pagination: {
        page,
        limit,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / limit)),
      },
      summary: {
        totalPurchases: totalItems,
        totalPurchaseSpend: spendAggregate._sum.totalCost ?? 0,
      },
    });
  })
);

// ============================================================================
// Ingredients & Stock Operations
// ============================================================================

// GET /api/admin/inventory — lists ingredients, low-stock alerts, filters & pagination
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { page, limit, search, category, status, lowStockOnly } = listInventoryQuerySchema.parse(
      req.query
    );

    const allIngredients = await prisma.ingredient.findMany({
      include: {
        _count: {
          select: { movements: true, recipeItems: true },
        },
      },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    });

    const enrichedAll = allIngredients.map(formatIngredient);
    const lowStockAlerts = enrichedAll.filter((ing) => ing.isLowStock);
    const categories = Array.from(new Set(enrichedAll.map((i) => i.category))).sort();

    // Apply search/status/category/lowStock filters cleanly
    const searchLower = search.toLowerCase();
    const filtered = enrichedAll.filter((ing) => {
      if (status === "ACTIVE" && !ing.isActive) return false;
      if (status === "INACTIVE" && ing.isActive) return false;
      if (category !== "ALL" && ing.category.toLowerCase() !== category.toLowerCase()) return false;
      if (lowStockOnly === "true" && !ing.isLowStock) return false;
      if (searchLower) {
        const match =
          ing.name.toLowerCase().includes(searchLower) ||
          ing.category.toLowerCase().includes(searchLower) ||
          (ing.supplierName ?? "").toLowerCase().includes(searchLower);
        if (!match) return false;
      }
      return true;
    });

    const totalItems = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    const safePage = Math.min(page, totalPages);
    const items = filtered.slice((safePage - 1) * limit, safePage * limit);

    res.json({
      items,
      pagination: {
        page: safePage,
        limit,
        totalItems,
        totalPages,
      },
      counts: {
        total: enrichedAll.length,
        active: enrichedAll.filter((i) => i.isActive).length,
        lowStock: lowStockAlerts.length,
        outOfStock: enrichedAll.filter((i) => i.isOutOfStock).length,
      },
      categories,
      lowStockAlerts,
    });
  })
);

// GET /api/admin/inventory/:id — single ingredient + recent movements
router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const ingredient = await prisma.ingredient.findUnique({
      where: { id },
      include: {
        _count: { select: { movements: true, recipeItems: true } },
        movements: {
          orderBy: { createdAt: "desc" },
          take: 25,
        },
      },
    });

    if (!ingredient) {
      throw new AppError("Ingredient not found.", 404);
    }

    res.json({
      ingredient: {
        ...formatIngredient(ingredient),
        movements: ingredient.movements,
      },
    });
  })
);

// POST /api/admin/inventory — create a new inventory ingredient
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const parsed = createIngredientSchema.parse(req.body ?? {});
    const slug = slugifyIngredientName(parsed.name);

    if (!slug || slug.length < 2) {
      throw new AppError("Could not derive a valid slug from ingredient name.", 400);
    }

    const duplicate = await prisma.ingredient.findFirst({
      where: {
        OR: [{ name: { equals: parsed.name, mode: "insensitive" } }, { slug }],
      },
      select: { id: true, name: true },
    });

    if (duplicate) {
      throw new AppError(`Ingredient "${duplicate.name}" already exists in inventory.`, 409);
    }

    const initialStock = roundStockQty(parsed.initialStock);
    const minThreshold = roundStockQty(parsed.minThreshold);

    const created = await prisma.$transaction(async (tx) => {
      const ing = await tx.ingredient.create({
        data: {
          name: parsed.name,
          slug,
          category: parsed.category,
          unit: parsed.unit,
          currentStock: initialStock,
          minThreshold,
          costPerUnit: parsed.costPerUnit,
          supplierName: parsed.supplierName,
          isActive: parsed.isActive,
        },
      });

      if (initialStock > 0) {
        await tx.stockMovement.create({
          data: {
            ingredientId: ing.id,
            type: StockMovementType.ADDITION,
            quantityDelta: initialStock,
            balanceAfter: initialStock,
            unitCost: parsed.costPerUnit,
            totalCost:
              parsed.costPerUnit !== null ? Math.round(initialStock * parsed.costPerUnit) : null,
            supplierName: parsed.supplierName,
            reason: parsed.initialNote || "Initial stock added when ingredient was created",
            performedById: req.auth!.userId,
          },
        });
      }

      return tx.ingredient.findUnique({
        where: { id: ing.id },
        include: {
          _count: { select: { movements: true, recipeItems: true } },
        },
      });
    });

    res.status(201).json({
      message: `Ingredient "${created!.name}" added to inventory.`,
      ingredient: formatIngredient(created!),
    });
  })
);

// PATCH /api/admin/inventory/:id — edit ingredient metadata & low-stock threshold
router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const existing = await prisma.ingredient.findUnique({ where: { id } });

    if (!existing) {
      throw new AppError("Ingredient not found.", 404);
    }

    const parsed = updateIngredientSchema.parse(req.body ?? {});
    let nextSlug = existing.slug;

    if (parsed.name && parsed.name !== existing.name) {
      nextSlug = slugifyIngredientName(parsed.name);
      const duplicate = await prisma.ingredient.findFirst({
        where: {
          id: { not: id },
          OR: [{ name: { equals: parsed.name, mode: "insensitive" } }, { slug: nextSlug }],
        },
        select: { id: true, name: true },
      });
      if (duplicate) {
        throw new AppError(`Another ingredient ("${duplicate.name}") already uses that name.`, 409);
      }
    }

    const updated = await prisma.ingredient.update({
      where: { id },
      data: {
        ...(parsed.name !== undefined ? { name: parsed.name, slug: nextSlug } : {}),
        ...(parsed.category !== undefined ? { category: parsed.category } : {}),
        ...(parsed.unit !== undefined ? { unit: parsed.unit } : {}),
        ...(parsed.minThreshold !== undefined
          ? { minThreshold: roundStockQty(parsed.minThreshold) }
          : {}),
        ...(parsed.costPerUnit !== undefined ? { costPerUnit: parsed.costPerUnit } : {}),
        ...(parsed.supplierName !== undefined ? { supplierName: parsed.supplierName } : {}),
        ...(parsed.isActive !== undefined ? { isActive: parsed.isActive } : {}),
      },
      include: {
        _count: { select: { movements: true, recipeItems: true } },
      },
    });

    res.json({
      message: `Ingredient "${updated.name}" updated.`,
      ingredient: formatIngredient(updated),
    });
  })
);

// POST /api/admin/inventory/:id/movements — record ADDITION, CONSUMPTION, ADJUSTMENT, or WASTAGE
router.post(
  "/:id/movements",
  asyncHandler(async (req, res) => {
    const ingredientId = String(req.params.id ?? "").trim();
    const parsed = recordMovementSchema.parse(req.body ?? {});

    let signedDelta = roundStockQty(parsed.quantity);
    if (parsed.type === StockMovementType.ADDITION) {
      if (signedDelta <= 0) {
        throw new AppError("Stock addition quantity must be greater than zero.", 400);
      }
    } else if (
      parsed.type === StockMovementType.CONSUMPTION ||
      parsed.type === StockMovementType.WASTAGE
    ) {
      if (signedDelta <= 0) {
        throw new AppError("Enter a positive quantity to deduct for consumption or wastage.", 400);
      }
      signedDelta = -signedDelta;
    }

    if (
      (parsed.type === StockMovementType.WASTAGE || parsed.type === StockMovementType.ADJUSTMENT) &&
      (!parsed.reason || parsed.reason.trim().length < 2)
    ) {
      throw new AppError("Please provide a short reason for wastage or stock adjustment.", 400);
    }

    const result = await prisma.$transaction(async (tx) => {
      const applied = await applyStockMovement(tx, {
        ingredientId,
        type: parsed.type,
        quantityDelta: signedDelta,
        unitCost: parsed.unitCost,
        totalCost: parsed.totalCost,
        supplierName: parsed.supplierName,
        reason: parsed.reason,
        performedById: req.auth!.userId,
      });

      const hydratedIngredient = await tx.ingredient.findUnique({
        where: { id: applied.ingredient.id },
        include: {
          _count: { select: { movements: true, recipeItems: true } },
        },
      });

      return {
        ingredient: hydratedIngredient!,
        movement: applied.movement,
      };
    });

    res.status(201).json({
      message: `${parsed.type} recorded for "${result.ingredient.name}".`,
      ingredient: formatIngredient(result.ingredient),
      movement: result.movement,
    });
  })
);

export default router;
