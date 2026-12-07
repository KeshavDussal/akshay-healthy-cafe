import { OrderStatus, PaymentStatus, Prisma, RoleCode } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { isRevenueEligibleOrder } from "../lib/adminDashboard.js";
import { prisma } from "../lib/prisma.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";

const router = Router();

const listCustomersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(15),
  search: z.string().trim().max(120).optional().default(""),
  status: z.enum(["ALL", "ACTIVE", "BLOCKED"]).optional().default("ALL"),
  segment: z.enum(["ALL", "REPEAT", "ONE_TIME", "NO_ORDERS"]).optional().default("ALL"),
  sort: z.enum(["newest", "spent_desc", "orders_desc", "name_asc"]).optional().default("newest"),
});

const toggleBlockSchema = z.object({
  isBlocked: z.boolean(),
});

export interface OrderMetricInput {
  totalAmount: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  placedAt: Date;
}

export function computeCustomerOrderMetrics(orders: OrderMetricInput[]) {
  let totalOrdersCount = 0;
  let eligibleOrdersCount = 0;
  let cancelledOrdersCount = 0;
  let totalSpent = 0;
  let settledSpent = 0;
  let lastOrderAt: Date | null = null;

  for (const order of orders) {
    totalOrdersCount += 1;
    if (!lastOrderAt || order.placedAt > lastOrderAt) {
      lastOrderAt = order.placedAt;
    }

    if (order.status === OrderStatus.CANCELLED || order.status === OrderStatus.REJECTED) {
      cancelledOrdersCount += 1;
    }

    if (isRevenueEligibleOrder(order.status, order.paymentStatus)) {
      eligibleOrdersCount += 1;
      totalSpent += order.totalAmount;
      if (order.paymentStatus === PaymentStatus.PAID) {
        settledSpent += order.totalAmount;
      }
    }
  }

  return {
    totalOrdersCount,
    eligibleOrdersCount,
    cancelledOrdersCount,
    totalSpent,
    settledSpent,
    averageOrderValue: eligibleOrdersCount > 0 ? Math.round(totalSpent / eligibleOrdersCount) : 0,
    isRepeatCustomer: eligibleOrdersCount >= 2,
    lastOrderAt,
  };
}

// GET /api/admin/customers — lists registered customers with search, filters, spending, repeat flag & pagination
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { page, limit, search, status, segment, sort } = listCustomersQuerySchema.parse(
      req.query
    );

    const searchWhere: Prisma.UserWhereInput = search
      ? {
          OR: [
            { fullName: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
            { phone: { contains: search, mode: "insensitive" } },
          ],
        }
      : {};

    const where: Prisma.UserWhereInput = {
      role: { code: RoleCode.CUSTOMER },
      ...searchWhere,
    };

    const rawCustomers = await prisma.user.findMany({
      where,
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        isBlocked: true,
        createdAt: true,
        updatedAt: true,
        customerProfile: {
          select: {
            dietPreference: true,
            deliveryInstructions: true,
            whatsappOptIn: true,
          },
        },
        _count: {
          select: {
            addresses: true,
          },
        },
        orders: {
          select: {
            totalAmount: true,
            status: true,
            paymentStatus: true,
            placedAt: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const enriched = rawCustomers.map((customer) => {
      const metrics = computeCustomerOrderMetrics(customer.orders);
      return {
        id: customer.id,
        fullName: customer.fullName,
        email: customer.email,
        phone: customer.phone,
        isBlocked: customer.isBlocked,
        createdAt: customer.createdAt,
        updatedAt: customer.updatedAt,
        profile: customer.customerProfile,
        addressCount: customer._count.addresses,
        ...metrics,
      };
    });

    const counts = {
      total: enriched.length,
      active: enriched.filter((c) => !c.isBlocked).length,
      blocked: enriched.filter((c) => c.isBlocked).length,
      repeat: enriched.filter((c) => c.isRepeatCustomer).length,
    };

    const filtered = enriched.filter((c) => {
      if (status === "ACTIVE" && c.isBlocked) return false;
      if (status === "BLOCKED" && !c.isBlocked) return false;

      if (segment === "REPEAT" && !c.isRepeatCustomer) return false;
      if (segment === "ONE_TIME" && c.eligibleOrdersCount !== 1) return false;
      if (segment === "NO_ORDERS" && c.totalOrdersCount !== 0) return false;

      return true;
    });

    filtered.sort((a, b) => {
      switch (sort) {
        case "spent_desc":
          return b.totalSpent - a.totalSpent || b.eligibleOrdersCount - a.eligibleOrdersCount;
        case "orders_desc":
          return b.eligibleOrdersCount - a.eligibleOrdersCount || b.totalSpent - a.totalSpent;
        case "name_asc":
          return a.fullName.localeCompare(b.fullName);
        case "newest":
        default:
          return b.createdAt.getTime() - a.createdAt.getTime();
      }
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
      counts,
    });
  })
);

// GET /api/admin/customers/:id — full customer profile, saved addresses, order history & feedback
router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();

    const customer = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        isBlocked: true,
        createdAt: true,
        updatedAt: true,
        role: {
          select: { code: true },
        },
        customerProfile: {
          select: {
            dietPreference: true,
            deliveryInstructions: true,
            whatsappOptIn: true,
            updatedAt: true,
          },
        },
        addresses: {
          orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
        },
        orders: {
          orderBy: { placedAt: "desc" },
          include: {
            items: true,
            statusHistory: {
              orderBy: { createdAt: "asc" },
            },
          },
        },
      },
    });

    if (!customer || customer.role.code !== RoleCode.CUSTOMER) {
      throw new AppError("Customer account not found.", 404);
    }

    const metrics = computeCustomerOrderMetrics(customer.orders);

    const feedbackReviews = await prisma.customerReview.findMany({
      where: {
        customerName: {
          equals: customer.fullName,
          mode: "insensitive",
        },
      },
      orderBy: { createdAt: "desc" },
    });

    // Collect customer-authored order notes (delivery instructions / cancellation reasons)
    const orderFeedbackNotes = customer.orders
      .filter((o) => Boolean(o.deliveryInstructions || o.cancellationRequestReason))
      .map((o) => ({
        orderNumber: o.orderNumber,
        placedAt: o.placedAt,
        deliveryInstructions: o.deliveryInstructions,
        cancellationRequestReason: o.cancellationRequestReason,
      }));

    res.json({
      customer: {
        id: customer.id,
        fullName: customer.fullName,
        email: customer.email,
        phone: customer.phone,
        isBlocked: customer.isBlocked,
        createdAt: customer.createdAt,
        updatedAt: customer.updatedAt,
        profile: customer.customerProfile,
        addresses: customer.addresses,
        orders: customer.orders.map(({ internalNotes: _hidden, ...safeOrder }) => {
          void _hidden;
          return safeOrder;
        }),
        feedbackReviews,
        orderFeedbackNotes,
        ...metrics,
      },
    });
  })
);

// PATCH /api/admin/customers/:id/status — block or unblock customer account cleanly
router.patch(
  "/:id/status",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const { isBlocked } = toggleBlockSchema.parse(req.body ?? {});

    const existing = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        fullName: true,
        isBlocked: true,
        role: { select: { code: true } },
      },
    });

    if (!existing) {
      throw new AppError("Customer account not found.", 404);
    }

    if (existing.role.code !== RoleCode.CUSTOMER) {
      throw new AppError(
        "Forbidden: only customer accounts can be blocked or unblocked from Customer Management.",
        403
      );
    }

    const updated = await prisma.user.update({
      where: { id },
      data: {
        isBlocked,
        // Immediately revoke active customer tokens whenever blocking a customer
        ...(isBlocked ? { tokenVersion: { increment: 1 } } : {}),
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        isBlocked: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    res.json({
      message: updated.isBlocked
        ? `Customer "${updated.fullName}" has been blocked and active sessions revoked.`
        : `Customer "${updated.fullName}" has been unblocked.`,
      customer: updated,
    });
  })
);

export default router;
