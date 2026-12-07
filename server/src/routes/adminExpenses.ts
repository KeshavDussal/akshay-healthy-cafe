import { ExpenseCategory, Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { uploadProductImageToCloudinary } from "../lib/cloudinary.js";
import {
  buildDateBasedExpenseReport,
  computeProductProfitabilityRow,
  EXPENSE_CATEGORY_META,
  getIstDateKey,
  resolveExpenseDateRange,
} from "../lib/expenses.js";
import { PERMISSIONS } from "../lib/permissions.js";
import { prisma } from "../lib/prisma.js";
import { requirePermission } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";

const router = Router();
router.use(requirePermission(PERMISSIONS.REPORTS_VIEW));

const nullableTextSchema = (maxLen: number) =>
  z
    .union([z.string(), z.null()])
    .optional()
    .transform((val) => {
      if (val === undefined) return undefined;
      if (val === null) return null;
      const t = val.trim();
      return t.length > 0 ? t.slice(0, maxLen) : null;
    });

const receiptUrlSchema = z
  .union([z.string(), z.null()])
  .optional()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    const t = val.trim();
    return t.length > 0 ? t : null;
  })
  .refine(
    (val) =>
      val === undefined || val === null || val.startsWith("/") || /^https?:\/\/.+/i.test(val),
    "Receipt URL must be a valid http(s) URL or relative path."
  );

const createExpenseSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Expense title must be at least 2 characters.")
    .max(120, "Expense title must be 120 characters or fewer."),
  category: z.nativeEnum(ExpenseCategory, {
    errorMap: () => ({ message: "Please select a valid expense category." }),
  }),
  amount: z.coerce
    .number()
    .int("Expense amount must be a whole rupee amount.")
    .min(1, "Expense amount must be at least ₹1.")
    .max(10000000),
  expenseDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Expense date must be in YYYY-MM-DD format.")
    .default(() => getIstDateKey()),
  description: nullableTextSchema(500),
  vendorName: nullableTextSchema(120),
  paymentMethod: nullableTextSchema(40),
  receiptUrl: receiptUrlSchema,
  receiptReference: nullableTextSchema(100),
});

const updateExpenseSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  category: z.nativeEnum(ExpenseCategory).optional(),
  amount: z.coerce.number().int().min(1).max(10000000).optional(),
  expenseDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  description: nullableTextSchema(500),
  vendorName: nullableTextSchema(120),
  paymentMethod: nullableTextSchema(40),
  receiptUrl: receiptUrlSchema,
  receiptReference: nullableTextSchema(100),
});

const listExpensesQuerySchema = z.object({
  preset: z.enum(["7d", "30d", "month", "all", "custom"]).optional().default("30d"),
  startDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  endDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  category: z
    .enum([
      "ALL",
      "INGREDIENTS",
      "PACKAGING",
      "PREPARATION",
      "DELIVERY",
      "MARKETING",
      "UTILITIES_RENT",
      "OTHER",
    ])
    .optional()
    .default("ALL"),
  search: z.string().trim().optional().default(""),
});

const upsertProductCostSchema = z.object({
  ingredientCost: z.coerce.number().int().min(0).max(100000),
  packagingCost: z.coerce.number().int().min(0).max(100000),
  preparationCost: z.coerce.number().int().min(0).max(100000),
  deliveryAllocation: z.coerce.number().int().min(0).max(100000),
  otherCost: z.coerce.number().int().min(0).max(100000),
  notes: nullableTextSchema(300),
});

const productInclude = {
  category: { select: { name: true } },
  variants: {
    select: { price: true, discountedPrice: true, isDefault: true },
    orderBy: { sortOrder: "asc" as const },
  },
  costProfile: true,
} as const;

// GET /api/admin/expenses — date-based expense report, ledger rows & product unit profitability
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const query = listExpensesQuerySchema.parse(req.query);
    const range = resolveExpenseDateRange({
      preset: query.preset,
      startDate: query.startDate,
      endDate: query.endDate,
    });

    const startUtc = new Date(`${range.startDate}T00:00:00+05:30`);
    const endUtc = new Date(`${range.endDate}T23:59:59.999+05:30`);

    const searchWhere: Prisma.BusinessExpenseWhereInput = {
      expenseDate: {
        gte: range.startDate,
        lte: range.endDate,
      },
      ...(query.category !== "ALL" ? { category: query.category } : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: "insensitive" } },
              { description: { contains: query.search, mode: "insensitive" } },
              { vendorName: { contains: query.search, mode: "insensitive" } },
              { receiptReference: { contains: query.search, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    // Query ALL expenses within range for authoritative P&L report even if UI filtered category/search
    const [filteredExpenses, rangeExpensesForReport, ordersInRange, products] = await Promise.all([
      prisma.businessExpense.findMany({
        where: searchWhere,
        orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
      }),
      prisma.businessExpense.findMany({
        where: {
          expenseDate: {
            gte: range.startDate,
            lte: range.endDate,
          },
        },
        select: {
          id: true,
          category: true,
          amount: true,
          expenseDate: true,
        },
      }),
      prisma.order.findMany({
        where: {
          placedAt: {
            gte: startUtc,
            lte: endUtc,
          },
        },
        select: {
          placedAt: true,
          status: true,
          paymentStatus: true,
          totalAmount: true,
          items: {
            select: {
              productId: true,
              quantity: true,
              lineTotal: true,
            },
          },
        },
      }),
      prisma.product.findMany({
        include: productInclude,
        orderBy: [{ isActive: "desc" }, { name: "asc" }],
      }),
    ]);

    const productProfitability = products.map(computeProductProfitabilityRow);
    const report = buildDateBasedExpenseReport({
      expenses: rangeExpensesForReport,
      orders: ordersInRange,
      profitabilityRows: productProfitability,
    });

    res.json({
      dateRange: range,
      expenses: filteredExpenses,
      report,
      productProfitability,
      categoryMeta: EXPENSE_CATEGORY_META,
    });
  })
);

// POST /api/admin/expenses — record actual business expense
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const data = createExpenseSchema.parse(req.body ?? {});

    const created = await prisma.businessExpense.create({
      data: {
        title: data.title,
        category: data.category,
        amount: data.amount,
        expenseDate: data.expenseDate,
        description: data.description ?? null,
        vendorName: data.vendorName ?? null,
        paymentMethod: data.paymentMethod ?? null,
        receiptUrl: data.receiptUrl ?? null,
        receiptReference: data.receiptReference ?? null,
        recordedById: req.auth!.userId,
      },
    });

    res.status(201).json({
      message: `Recorded ₹${created.amount} expense under ${EXPENSE_CATEGORY_META[created.category].label}.`,
      expense: created,
    });
  })
);

// PATCH /api/admin/expenses/:id — edit recorded business expense
router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const existing = await prisma.businessExpense.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError("Business expense record not found.", 404);
    }

    const data = updateExpenseSchema.parse(req.body ?? {});
    const updated = await prisma.businessExpense.update({
      where: { id },
      data: {
        title: data.title ?? existing.title,
        category: data.category ?? existing.category,
        amount: data.amount ?? existing.amount,
        expenseDate: data.expenseDate ?? existing.expenseDate,
        description: data.description !== undefined ? data.description : existing.description,
        vendorName: data.vendorName !== undefined ? data.vendorName : existing.vendorName,
        paymentMethod:
          data.paymentMethod !== undefined ? data.paymentMethod : existing.paymentMethod,
        receiptUrl: data.receiptUrl !== undefined ? data.receiptUrl : existing.receiptUrl,
        receiptReference:
          data.receiptReference !== undefined ? data.receiptReference : existing.receiptReference,
      },
    });

    res.json({
      message: `Updated expense "${updated.title}".`,
      expense: updated,
    });
  })
);

// DELETE /api/admin/expenses/:id — delete an expense entry
router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const existing = await prisma.businessExpense.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError("Business expense record not found.", 404);
    }

    await prisma.businessExpense.delete({ where: { id } });

    res.json({
      message: `Deleted expense "${existing.title}".`,
      deletedId: id,
    });
  })
);

// POST /api/admin/expenses/receipt-upload — upload optional receipt image to Cloudinary
router.post(
  "/receipt-upload",
  asyncHandler(async (req, res) => {
    const bodySchema = z.object({
      dataUri: z.string().trim().min(20, "Receipt image data is required."),
    });
    const { dataUri } = bodySchema.parse(req.body ?? {});
    const uploaded = await uploadProductImageToCloudinary(dataUri, {
      folder: "akshav-cafe/receipts",
    });

    res.json({
      message: "Receipt image uploaded.",
      receiptUrl: uploaded.imageUrl,
    });
  })
);

// PUT /api/admin/expenses/product-costs/:productId — configure per-product estimated cost profile
router.put(
  "/product-costs/:productId",
  asyncHandler(async (req, res) => {
    const productId = String(req.params.productId ?? "").trim();
    const productExists = await prisma.product.findUnique({
      where: { id: productId },
      select: { id: true, name: true },
    });
    if (!productExists) {
      throw new AppError("Product not found.", 404);
    }

    const data = upsertProductCostSchema.parse(req.body ?? {});

    await prisma.productCostProfile.upsert({
      where: { productId },
      update: {
        ingredientCost: data.ingredientCost,
        packagingCost: data.packagingCost,
        preparationCost: data.preparationCost,
        deliveryAllocation: data.deliveryAllocation,
        otherCost: data.otherCost,
        notes: data.notes ?? null,
      },
      create: {
        productId,
        ingredientCost: data.ingredientCost,
        packagingCost: data.packagingCost,
        preparationCost: data.preparationCost,
        deliveryAllocation: data.deliveryAllocation,
        otherCost: data.otherCost,
        notes: data.notes ?? null,
      },
    });

    const refreshedProduct = await prisma.product.findUnique({
      where: { id: productId },
      include: productInclude,
    });

    const profitability = computeProductProfitabilityRow(refreshedProduct!);

    res.json({
      message: `Updated estimated cost profile for "${profitability.productName}" (Contribution: ₹${profitability.estimatedContribution}, Margin: ${profitability.profitMarginPct}%).`,
      profitability,
    });
  })
);

export default router;
