import { Router } from "express";
import { z } from "zod";
import { PERMISSIONS } from "../lib/permissions.js";
import { prisma } from "../lib/prisma.js";
import { requirePermission } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";

const router = Router();

function slugifyCategoryName(name: string): string {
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
  .refine(
    (val) => val === "" || val.startsWith("/") || /^https?:\/\/.+/i.test(val),
    "Image URL must be a relative path (e.g. /images/...) or an http(s) URL."
  );

const categoryNameSchema = z
  .string()
  .trim()
  .min(2, "Category name must be at least 2 characters.")
  .max(60, "Category name must be 60 characters or fewer.")
  .regex(
    /^[a-zA-Z0-9\s&-]+$/,
    "Category name may only contain letters, numbers, spaces, &, and hyphens."
  );

const categorySlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "Slug must be at least 2 characters.")
  .max(70, "Slug must be 70 characters or fewer.")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must use lowercase letters, numbers, and hyphens.");

const createCategorySchema = z.object({
  name: categoryNameSchema,
  slug: categorySlugSchema.optional(),
  description: z.string().trim().max(280).optional().nullable(),
  imageUrl: imageUrlSchema.optional().nullable(),
  sortOrder: z.number().int().min(0).max(9999).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

const updateCategorySchema = z
  .object({
    name: categoryNameSchema.optional(),
    slug: categorySlugSchema.optional(),
    description: z.string().trim().max(280).optional().nullable(),
    imageUrl: imageUrlSchema.optional().nullable(),
    sortOrder: z.number().int().min(0).max(9999).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one category field must be provided.",
  });

const toggleStatusSchema = z.object({
  isActive: z.boolean(),
});

const reorderSchema = z.object({
  orderedIds: z.array(z.string().min(1)).min(1, "At least one category ID is required."),
});

function formatAdminCategory(cat: {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  _count: { products: number };
}) {
  return {
    id: cat.id,
    name: cat.name,
    slug: cat.slug,
    description: cat.description,
    imageUrl: cat.imageUrl,
    sortOrder: cat.sortOrder,
    isActive: cat.isActive,
    productCount: cat._count.products,
    createdAt: cat.createdAt,
    updatedAt: cat.updatedAt,
  };
}

async function assertUniqueCategory(name?: string, slug?: string, excludeId?: string) {
  const orConditions = [];
  if (name) {
    orConditions.push({ name: { equals: name, mode: "insensitive" as const } });
  }
  if (slug) {
    orConditions.push({ slug: { equals: slug, mode: "insensitive" as const } });
  }
  if (!orConditions.length) return;

  const duplicate = await prisma.category.findFirst({
    where: {
      OR: orConditions,
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true, name: true, slug: true },
  });

  if (duplicate) {
    throw new AppError(
      `A category with a matching name or slug already exists ("${duplicate.name}").`,
      409
    );
  }
}

// GET /api/admin/categories — list all categories (active & inactive) by display priority
router.get(
  "/",
  requirePermission(PERMISSIONS.MENU_READ),
  asyncHandler(async (_req, res) => {
    const categories = await prisma.category.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: {
        _count: { select: { products: true } },
      },
    });

    res.json(categories.map(formatAdminCategory));
  })
);

// POST /api/admin/categories — create a new category
router.post(
  "/",
  requirePermission(PERMISSIONS.MENU_WRITE),
  asyncHandler(async (req, res) => {
    const parsed = createCategorySchema.parse(req.body);
    const derivedSlug = parsed.slug ?? slugifyCategoryName(parsed.name);

    if (!derivedSlug || derivedSlug.length < 2) {
      throw new AppError("Could not generate a valid slug from category name.", 400);
    }

    await assertUniqueCategory(parsed.name, derivedSlug);

    const created = await prisma.category.create({
      data: {
        name: parsed.name,
        slug: derivedSlug,
        description: parsed.description?.trim() || null,
        imageUrl: parsed.imageUrl?.trim() || null,
        sortOrder: parsed.sortOrder,
        isActive: parsed.isActive,
      },
      include: {
        _count: { select: { products: true } },
      },
    });

    res.status(201).json(formatAdminCategory(created));
  })
);

// PATCH /api/admin/categories/reorder — update display priority ordering
router.patch(
  "/reorder",
  requirePermission(PERMISSIONS.MENU_WRITE),
  asyncHandler(async (req, res) => {
    const { orderedIds } = reorderSchema.parse(req.body);
    const uniqueIds = Array.from(new Set(orderedIds));

    if (uniqueIds.length !== orderedIds.length) {
      throw new AppError("Duplicate category IDs in reorder payload.", 400);
    }

    const existing = await prisma.category.findMany({
      where: { id: { in: uniqueIds } },
      select: { id: true },
    });

    if (existing.length !== uniqueIds.length) {
      throw new AppError("One or more category IDs were not found.", 404);
    }

    await prisma.$transaction(
      uniqueIds.map((id, index) =>
        prisma.category.update({
          where: { id },
          data: { sortOrder: index + 1 },
        })
      )
    );

    const updated = await prisma.category.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: {
        _count: { select: { products: true } },
      },
    });

    res.json(updated.map(formatAdminCategory));
  })
);

// PATCH /api/admin/categories/:id — update category details
router.patch(
  "/:id",
  requirePermission(PERMISSIONS.MENU_WRITE),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const existing = await prisma.category.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError("Category not found.", 404);
    }

    const parsed = updateCategorySchema.parse(req.body);
    const nextName = parsed.name ?? existing.name;
    const nextSlug =
      parsed.slug ??
      (parsed.name && parsed.name !== existing.name
        ? slugifyCategoryName(parsed.name)
        : existing.slug);

    await assertUniqueCategory(
      parsed.name ? nextName : undefined,
      parsed.slug || parsed.name ? nextSlug : undefined,
      id
    );

    const updated = await prisma.category.update({
      where: { id },
      data: {
        ...(parsed.name !== undefined ? { name: parsed.name } : {}),
        ...(parsed.slug !== undefined || parsed.name !== undefined ? { slug: nextSlug } : {}),
        ...(parsed.description !== undefined
          ? { description: parsed.description?.trim() || null }
          : {}),
        ...(parsed.imageUrl !== undefined ? { imageUrl: parsed.imageUrl?.trim() || null } : {}),
        ...(parsed.sortOrder !== undefined ? { sortOrder: parsed.sortOrder } : {}),
        ...(parsed.isActive !== undefined ? { isActive: parsed.isActive } : {}),
      },
      include: {
        _count: { select: { products: true } },
      },
    });

    res.json(formatAdminCategory(updated));
  })
);

// PATCH /api/admin/categories/:id/status — activate or deactivate category
router.patch(
  "/:id/status",
  requirePermission(PERMISSIONS.MENU_WRITE),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const existing = await prisma.category.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError("Category not found.", 404);
    }

    const { isActive } = toggleStatusSchema.parse(req.body);

    const updated = await prisma.category.update({
      where: { id },
      data: { isActive },
      include: {
        _count: { select: { products: true } },
      },
    });

    res.json(formatAdminCategory(updated));
  })
);

// DELETE /api/admin/categories/:id — delete empty category
router.delete(
  "/:id",
  requirePermission(PERMISSIONS.MENU_WRITE),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const existing = await prisma.category.findUnique({
      where: { id },
      include: { _count: { select: { products: true } } },
    });

    if (!existing) {
      throw new AppError("Category not found.", 404);
    }

    if (existing._count.products > 0) {
      throw new AppError(
        `Cannot delete "${existing.name}" because ${existing._count.products} product(s) are assigned to it. Deactivate it instead.`,
        409
      );
    }

    await prisma.category.delete({ where: { id } });
    res.json({ message: `Category "${existing.name}" deleted.`, id });
  })
);

export default router;
