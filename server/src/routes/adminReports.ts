import { Router } from "express";
import { z } from "zod";
import {
  buildComprehensiveAnalyticsReport,
  buildReportCsv,
  type ExportableReportType,
  resolveAnalyticsDateRange,
} from "../lib/adminReports.js";
import { PERMISSIONS } from "../lib/permissions.js";
import { prisma } from "../lib/prisma.js";
import { requirePermission } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/errorHandler.js";

const router = Router();
router.use(requirePermission(PERMISSIONS.REPORTS_VIEW));

const reportsQuerySchema = z.object({
  preset: z.enum(["today", "7d", "30d", "month", "90d", "custom"]).optional().default("30d"),
  startDate: z.string().trim().optional(),
  endDate: z.string().trim().optional(),
});

const exportQuerySchema = reportsQuerySchema.extend({
  type: z.enum([
    "daily-sales",
    "weekly-sales",
    "monthly-sales",
    "product-sales",
    "order-revenue",
    "customer-purchases",
    "payments",
    "expenses",
    "pnl",
    "inventory-consumption",
  ]),
});

async function loadAnalyticsReportForRequest(query: z.infer<typeof reportsQuerySchema>) {
  const { preset, startDate, endDate, startUtc, endUtc } = resolveAnalyticsDateRange({
    preset: query.preset,
    startDate: query.startDate,
    endDate: query.endDate,
  });

  const [orders, expenses, stockMovements, subscriptionPayments, costProfiles] = await Promise.all([
    prisma.order.findMany({
      where: {
        placedAt: {
          gte: startUtc,
          lte: endUtc,
        },
      },
      orderBy: { placedAt: "desc" },
      select: {
        id: true,
        orderNumber: true,
        userId: true,
        customerName: true,
        customerEmail: true,
        customerPhone: true,
        status: true,
        fulfillmentType: true,
        paymentMethod: true,
        paymentStatus: true,
        originalSubtotal: true,
        discountSavings: true,
        couponCode: true,
        couponDiscount: true,
        subtotal: true,
        deliveryFee: true,
        totalAmount: true,
        placedAt: true,
        items: {
          select: {
            productId: true,
            productName: true,
            productSlug: true,
            quantity: true,
            unitOriginalPrice: true,
            unitPrice: true,
            lineTotal: true,
          },
        },
      },
    }),
    prisma.businessExpense.findMany({
      where: {
        expenseDate: {
          gte: startDate,
          lte: endDate,
        },
      },
      orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        title: true,
        category: true,
        amount: true,
        expenseDate: true,
        vendorName: true,
      },
    }),
    prisma.stockMovement.findMany({
      where: {
        createdAt: {
          gte: startUtc,
          lte: endUtc,
        },
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        ingredientId: true,
        type: true,
        quantityDelta: true,
        totalCost: true,
        createdAt: true,
        ingredient: {
          select: {
            id: true,
            name: true,
            category: true,
            unit: true,
            currentStock: true,
            minThreshold: true,
            costPerUnit: true,
          },
        },
      },
    }),
    prisma.subscriptionPayment.findMany({
      where: {
        OR: [
          {
            paidAt: {
              gte: startUtc,
              lte: endUtc,
            },
          },
          {
            paidAt: null,
            createdAt: {
              gte: startUtc,
              lte: endUtc,
            },
          },
        ],
      },
      select: {
        id: true,
        amount: true,
        paymentMethod: true,
        paymentStatus: true,
        paidAt: true,
        createdAt: true,
      },
    }),
    prisma.productCostProfile.findMany({
      select: {
        productId: true,
        ingredientCost: true,
        packagingCost: true,
        preparationCost: true,
        deliveryAllocation: true,
        otherCost: true,
      },
    }),
  ]);

  const productCostMap = new Map<string, number>();
  for (const cp of costProfiles) {
    productCostMap.set(
      cp.productId,
      cp.ingredientCost +
        cp.packagingCost +
        cp.preparationCost +
        cp.deliveryAllocation +
        cp.otherCost
    );
  }

  return buildComprehensiveAnalyticsReport({
    startDate,
    endDate,
    preset,
    orders,
    expenses,
    stockMovements,
    subscriptionPayments,
    productCostMap,
  });
}

// GET /api/admin/reports — returns all 10 business analytics reports for date range
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const query = reportsQuerySchema.parse(req.query);
    const report = await loadAnalyticsReportForRequest(query);
    res.json(report);
  })
);

// GET /api/admin/reports/export?type=... — downloads CSV for any report section
router.get(
  "/export",
  asyncHandler(async (req, res) => {
    const query = exportQuerySchema.parse(req.query);
    const report = await loadAnalyticsReportForRequest(query);
    const { filename, csv } = buildReportCsv(query.type as ExportableReportType, report);

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(csv);
  })
);

export default router;
