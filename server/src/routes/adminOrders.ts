import { OrderStatus, PaymentStatus, Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { getAllowedNextStatuses, validateStatusTransition } from "../lib/adminOrderManagement.js";
import {
  processLoyaltyAndReferralOnDelivery,
  reverseRedeemedLoyaltyPointsOnCancel,
} from "../lib/loyalty.js";
import { dispatchPaymentNotification } from "../lib/notifications.js";
import { recordOrderStatusTransition } from "../lib/orderNotifications.js";
import { prisma } from "../lib/prisma.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";

const router = Router();

const ACTIVE_QUEUE_STATUSES: OrderStatus[] = [
  OrderStatus.PLACED,
  OrderStatus.ACCEPTED,
  OrderStatus.PREPARING,
  OrderStatus.READY_FOR_DELIVERY,
  OrderStatus.OUT_FOR_DELIVERY,
];

const listOrdersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(15),
  status: z
    .enum([
      "ALL",
      "ACTIVE",
      "PLACED",
      "ACCEPTED",
      "PREPARING",
      "READY_FOR_DELIVERY",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
      "CANCELLED",
      "REJECTED",
      "CANCELLATION_REQUESTED",
    ])
    .optional()
    .default("ALL"),
  paymentStatus: z
    .enum(["ALL", "PENDING", "AUTHORIZED", "PAID", "FAILED", "REFUNDED"])
    .optional()
    .default("ALL"),
  search: z.string().trim().max(120).optional().default(""),
});

const updateStatusSchema = z.object({
  status: z.nativeEnum(OrderStatus),
  note: z.string().trim().max(250).optional(),
  rejectionReason: z.string().trim().max(250).optional(),
  cancellationReason: z.string().trim().max(250).optional(),
  estimatedDeliveryText: z.string().trim().max(80).optional(),
  internalNotes: z.string().trim().max(1000).optional(),
  markAsPaid: z.boolean().optional(),
});

const updateNotesSchema = z.object({
  internalNotes: z
    .string()
    .trim()
    .max(1000, "Internal preparation notes must be 1000 characters or fewer.")
    .transform((v) => (v.length > 0 ? v : null)),
});

const updatePaymentStatusSchema = z.object({
  paymentStatus: z.nativeEnum(PaymentStatus),
  note: z.string().trim().max(200).optional(),
});

const resolveCancellationSchema = z.object({
  action: z.enum(["APPROVE", "DECLINE"]),
  resolutionNote: z.string().trim().max(250).optional(),
  markRefunded: z.boolean().optional().default(false),
});

function buildAdminOrderInclude() {
  return {
    items: true,
    statusHistory: {
      orderBy: { createdAt: "asc" as const },
    },
    user: {
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        isBlocked: true,
        createdAt: true,
        _count: {
          select: { orders: true },
        },
      },
    },
  };
}

function serializeAdminOrder<
  T extends {
    status: OrderStatus;
    fulfillmentType: string;
    user?: {
      id: string;
      fullName: string;
      email: string;
      phone: string | null;
      isBlocked: boolean;
      createdAt: Date;
      _count?: { orders: number };
    } | null;
  },
>(order: T) {
  return {
    ...order,
    customerAccount: order.user
      ? {
          id: order.user.id,
          fullName: order.user.fullName,
          email: order.user.email,
          phone: order.user.phone,
          isBlocked: order.user.isBlocked,
          createdAt: order.user.createdAt,
          totalOrdersCount: order.user._count?.orders ?? 1,
        }
      : null,
    allowedNextStatuses: getAllowedNextStatuses(order.status, order.fulfillmentType),
  };
}

// GET /api/admin/orders — paginated list of all orders with status filter, search & live counts
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { page, limit, status, paymentStatus, search } = listOrdersQuerySchema.parse(req.query);

    const statusWhere: Prisma.OrderWhereInput =
      status === "ALL"
        ? {}
        : status === "ACTIVE"
          ? { status: { in: ACTIVE_QUEUE_STATUSES } }
          : status === "CANCELLATION_REQUESTED"
            ? { cancellationRequestStatus: "PENDING" }
            : { status: status as OrderStatus };

    const paymentWhere: Prisma.OrderWhereInput =
      paymentStatus === "ALL" ? {} : { paymentStatus: paymentStatus as PaymentStatus };

    const searchWhere: Prisma.OrderWhereInput = search
      ? {
          OR: [
            { orderNumber: { contains: search, mode: "insensitive" } },
            { customerName: { contains: search, mode: "insensitive" } },
            { customerEmail: { contains: search, mode: "insensitive" } },
            { customerPhone: { contains: search, mode: "insensitive" } },
          ],
        }
      : {};

    const where: Prisma.OrderWhereInput = {
      ...statusWhere,
      ...paymentWhere,
      ...searchWhere,
    };

    const [
      totalItems,
      orders,
      allCount,
      activeCount,
      placedCount,
      acceptedCount,
      preparingCount,
      readyCount,
      outCount,
      deliveredCount,
      cancelledCount,
      rejectedCount,
      cancellationRequestsCount,
    ] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.findMany({
        where,
        orderBy: { placedAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: buildAdminOrderInclude(),
      }),
      prisma.order.count(),
      prisma.order.count({ where: { status: { in: ACTIVE_QUEUE_STATUSES } } }),
      prisma.order.count({ where: { status: OrderStatus.PLACED } }),
      prisma.order.count({ where: { status: OrderStatus.ACCEPTED } }),
      prisma.order.count({ where: { status: OrderStatus.PREPARING } }),
      prisma.order.count({ where: { status: OrderStatus.READY_FOR_DELIVERY } }),
      prisma.order.count({ where: { status: OrderStatus.OUT_FOR_DELIVERY } }),
      prisma.order.count({ where: { status: OrderStatus.DELIVERED } }),
      prisma.order.count({ where: { status: OrderStatus.CANCELLED } }),
      prisma.order.count({ where: { status: OrderStatus.REJECTED } }),
      prisma.order.count({ where: { cancellationRequestStatus: "PENDING" } }),
    ]);

    const totalPages = Math.max(1, Math.ceil(totalItems / limit));

    res.json({
      items: orders.map((order) => serializeAdminOrder(order)),
      pagination: {
        page,
        limit,
        totalItems,
        totalPages,
      },
      counts: {
        all: allCount,
        active: activeCount,
        placed: placedCount,
        accepted: acceptedCount,
        preparing: preparingCount,
        readyForDelivery: readyCount,
        outForDelivery: outCount,
        delivered: deliveredCount,
        cancelled: cancelledCount,
        rejected: rejectedCount,
        cancellationRequests: cancellationRequestsCount,
      },
    });
  })
);

// GET /api/admin/orders/:orderNumber — fetches full details, customer snapshot & history for one order
router.get(
  "/:orderNumber",
  asyncHandler(async (req, res) => {
    const orderNumber = String(req.params.orderNumber ?? "").trim();
    if (!orderNumber) {
      throw new AppError("Order number is required.", 400);
    }

    const order = await prisma.order.findUnique({
      where: { orderNumber },
      include: buildAdminOrderInclude(),
    });

    if (!order) {
      throw new AppError("Order not found.", 404);
    }

    res.json({
      order: serializeAdminOrder(order),
    });
  })
);

// PATCH /api/admin/orders/:orderNumber/status — validates and performs workflow status transition
router.patch(
  "/:orderNumber/status",
  asyncHandler(async (req, res) => {
    const orderNumber = String(req.params.orderNumber ?? "").trim();
    const payload = updateStatusSchema.parse(req.body ?? {});

    const existing = await prisma.order.findUnique({
      where: { orderNumber },
    });

    if (!existing) {
      throw new AppError("Order not found.", 404);
    }

    validateStatusTransition(existing.status, payload.status, existing.fulfillmentType);

    if (payload.status === OrderStatus.REJECTED) {
      const reason = payload.rejectionReason?.trim() ?? "";
      if (reason.length < 3) {
        throw new AppError(
          "Please provide a rejection reason (at least 3 characters) when rejecting an order.",
          400
        );
      }
    }

    const effectiveNote =
      payload.status === OrderStatus.REJECTED
        ? payload.rejectionReason?.trim()
        : payload.status === OrderStatus.CANCELLED
          ? payload.cancellationReason?.trim() || payload.note || "Cancelled by kitchen admin."
          : payload.note?.trim();

    const updatedOrder = await prisma.$transaction(async (tx) => {
      const updateData: Prisma.OrderUpdateInput = {
        status: payload.status,
        ...(payload.estimatedDeliveryText !== undefined
          ? { estimatedDeliveryText: payload.estimatedDeliveryText || null }
          : {}),
        ...(payload.internalNotes !== undefined
          ? { internalNotes: payload.internalNotes || null }
          : {}),
      };

      if (payload.status === OrderStatus.REJECTED) {
        const rejReason = payload.rejectionReason!.trim();
        updateData.rejectionReason = rejReason;
        updateData.cancellationReason = rejReason;
        updateData.cancelledAt = new Date();
      } else if (payload.status === OrderStatus.CANCELLED) {
        updateData.cancellationReason = effectiveNote ?? "Cancelled by kitchen admin.";
        updateData.cancelledAt = new Date();
        if (existing.cancellationRequestStatus === "PENDING") {
          updateData.cancellationRequestStatus = "APPROVED";
          updateData.cancellationResolvedNote = effectiveNote ?? "Cancellation approved by admin.";
        }
      } else if (payload.status === OrderStatus.DELIVERED && payload.markAsPaid) {
        updateData.paymentStatus = PaymentStatus.PAID;
      }

      await tx.order.update({
        where: { id: existing.id },
        data: updateData,
      });

      await recordOrderStatusTransition(tx, {
        orderId: existing.id,
        orderNumber: existing.orderNumber,
        userId: existing.userId,
        status: payload.status,
        fulfillmentType: existing.fulfillmentType,
        customerPhone: existing.customerPhone,
        note: effectiveNote,
      });

      if (
        payload.status === OrderStatus.DELIVERED &&
        payload.markAsPaid &&
        existing.paymentStatus !== PaymentStatus.PAID &&
        typeof (tx as Partial<typeof tx>).notificationDeliveryLog?.create === "function"
      ) {
        await dispatchPaymentNotification(tx, {
          userId: existing.userId,
          customerPhone: existing.customerPhone,
          orderId: existing.id,
          orderNumber: existing.orderNumber,
          amountInr: existing.totalAmount,
          paymentMethod: existing.paymentMethod,
          paymentStatus: PaymentStatus.PAID,
          note: "Collected upon delivery.",
        });
      }

      if (typeof (tx as Partial<typeof tx>).loyaltyAccount?.findUnique === "function") {
        if (payload.status === OrderStatus.DELIVERED) {
          await processLoyaltyAndReferralOnDelivery({
            tx,
            orderId: existing.id,
          });
        } else if (
          payload.status === OrderStatus.CANCELLED ||
          payload.status === OrderStatus.REJECTED
        ) {
          await reverseRedeemedLoyaltyPointsOnCancel({
            tx,
            orderId: existing.id,
            reason: effectiveNote ?? payload.status,
          });
        }
      }

      return tx.order.findUnique({
        where: { id: existing.id },
        include: buildAdminOrderInclude(),
      });
    });

    res.json({
      message: `Order ${existing.orderNumber} updated to ${payload.status}.`,
      order: serializeAdminOrder(updatedOrder!),
    });
  })
);

// PATCH /api/admin/orders/:orderNumber/notes — saves internal kitchen preparation notes (admin-only)
router.patch(
  "/:orderNumber/notes",
  asyncHandler(async (req, res) => {
    const orderNumber = String(req.params.orderNumber ?? "").trim();
    const { internalNotes } = updateNotesSchema.parse(req.body ?? {});

    const existing = await prisma.order.findUnique({
      where: { orderNumber },
      select: { id: true, orderNumber: true },
    });

    if (!existing) {
      throw new AppError("Order not found.", 404);
    }

    const updated = await prisma.order.update({
      where: { id: existing.id },
      data: { internalNotes },
      include: buildAdminOrderInclude(),
    });

    res.json({
      message: "Internal preparation notes saved.",
      order: serializeAdminOrder(updated),
    });
  })
);

// PATCH /api/admin/orders/:orderNumber/payment-status — updates payment settlement/refund status
router.patch(
  "/:orderNumber/payment-status",
  asyncHandler(async (req, res) => {
    const orderNumber = String(req.params.orderNumber ?? "").trim();
    const { paymentStatus, note } = updatePaymentStatusSchema.parse(req.body ?? {});

    const existing = await prisma.order.findUnique({
      where: { orderNumber },
    });

    if (!existing) {
      throw new AppError("Order not found.", 404);
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: existing.id },
        data: { paymentStatus },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: existing.id,
          status: existing.status,
          note:
            note?.trim() ||
            `Payment status updated from ${existing.paymentStatus} to ${paymentStatus}.`,
        },
      });

      if (
        paymentStatus === PaymentStatus.PAID ||
        paymentStatus === PaymentStatus.AUTHORIZED ||
        paymentStatus === PaymentStatus.REFUNDED
      ) {
        await dispatchPaymentNotification(tx, {
          userId: existing.userId,
          customerPhone: existing.customerPhone,
          orderId: existing.id,
          orderNumber: existing.orderNumber,
          amountInr: existing.totalAmount,
          paymentMethod: existing.paymentMethod,
          paymentStatus,
          note: note?.trim(),
        });
      }

      if (
        paymentStatus === PaymentStatus.PAID &&
        existing.status === OrderStatus.DELIVERED &&
        typeof (tx as Partial<typeof tx>).loyaltyAccount?.findUnique === "function"
      ) {
        await processLoyaltyAndReferralOnDelivery({
          tx,
          orderId: existing.id,
        });
      }

      return tx.order.findUnique({
        where: { id: existing.id },
        include: buildAdminOrderInclude(),
      });
    });

    res.json({
      message: `Payment status for ${existing.orderNumber} updated to ${paymentStatus}.`,
      order: serializeAdminOrder(updated!),
    });
  })
);

// POST /api/admin/orders/:orderNumber/cancellation-request — approve or decline a customer cancellation request
router.post(
  "/:orderNumber/cancellation-request",
  asyncHandler(async (req, res) => {
    const orderNumber = String(req.params.orderNumber ?? "").trim();
    const { action, resolutionNote, markRefunded } = resolveCancellationSchema.parse(
      req.body ?? {}
    );

    const existing = await prisma.order.findUnique({
      where: { orderNumber },
    });

    if (!existing) {
      throw new AppError("Order not found.", 404);
    }

    if (
      existing.status === OrderStatus.DELIVERED ||
      existing.status === OrderStatus.CANCELLED ||
      existing.status === OrderStatus.REJECTED
    ) {
      throw new AppError(
        `Cannot resolve cancellation request because order is already ${existing.status}.`,
        409
      );
    }

    if (existing.cancellationRequestStatus !== "PENDING") {
      throw new AppError("This order does not have a pending customer cancellation request.", 409);
    }

    const updatedOrder = await prisma.$transaction(async (tx) => {
      if (action === "APPROVE") {
        const noteText =
          resolutionNote?.trim() ||
          existing.cancellationRequestReason ||
          "Customer cancellation request approved by kitchen admin.";

        await tx.order.update({
          where: { id: existing.id },
          data: {
            status: OrderStatus.CANCELLED,
            cancellationReason: noteText,
            cancelledAt: new Date(),
            cancellationRequestStatus: "APPROVED",
            cancellationResolvedNote: noteText,
            ...(markRefunded && existing.paymentStatus === PaymentStatus.PAID
              ? { paymentStatus: PaymentStatus.REFUNDED }
              : {}),
          },
        });

        await recordOrderStatusTransition(tx, {
          orderId: existing.id,
          orderNumber: existing.orderNumber,
          userId: existing.userId,
          status: OrderStatus.CANCELLED,
          note: noteText,
        });
      } else {
        const declineReason =
          resolutionNote?.trim() ||
          "Kitchen has already started preparing or dispatching your order.";

        await tx.order.update({
          where: { id: existing.id },
          data: {
            cancellationRequestStatus: "DECLINED",
            cancellationResolvedNote: declineReason,
          },
        });

        await tx.orderStatusHistory.create({
          data: {
            orderId: existing.id,
            status: existing.status,
            note: `Cancellation request declined: ${declineReason}`,
          },
        });

        await tx.customerNotification.create({
          data: {
            userId: existing.userId,
            orderId: existing.id,
            orderNumber: existing.orderNumber,
            title: `Cancellation Request Update for ${existing.orderNumber}`,
            message: `Your cancellation request could not be approved: ${declineReason}`,
            status: existing.status,
          },
        });
      }

      return tx.order.findUnique({
        where: { id: existing.id },
        include: buildAdminOrderInclude(),
      });
    });

    res.json({
      message:
        action === "APPROVE"
          ? `Cancellation request approved; order ${existing.orderNumber} is now CANCELLED.`
          : `Cancellation request for ${existing.orderNumber} declined.`,
      order: serializeAdminOrder(updatedOrder!),
    });
  })
);

export default router;
