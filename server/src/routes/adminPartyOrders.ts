import { PartyOrderStatus, PaymentMethod } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import {
  convertApprovedPartyOrderToRegularOrder,
  validateAdvanceEventDate,
} from "../lib/partyOrders.js";
import { PERMISSIONS } from "../lib/permissions.js";
import { prisma } from "../lib/prisma.js";
import { requirePermission } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";

const router = Router();
router.use(requirePermission(PERMISSIONS.ORDERS_MANAGE));

const listQuerySchema = z.object({
  search: z.string().trim().optional().default(""),
  status: z
    .enum(["ALL", "PENDING_REVIEW", "QUOTED", "APPROVED", "CONVERTED", "REJECTED", "CANCELLED"])
    .optional()
    .default("ALL"),
});

const quoteSchema = z.object({
  customQuotedAmount: z.coerce
    .number()
    .int("Custom quoted amount must be a whole rupee figure.")
    .min(1, "Custom quoted amount must be at least ₹1.")
    .max(500000),
  customDeliveryFee: z.coerce.number().int().min(0).max(50000).default(0),
  pricingNotes: z.string().trim().max(400).optional(),
  adminNotes: z.string().trim().max(400).optional(),
  eventDate: z.string().trim().optional(),
  eventTimeSlot: z.string().trim().max(80).optional(),
});

const approveSchema = z.object({
  customQuotedAmount: z.coerce.number().int().min(1).max(500000).optional(),
  customDeliveryFee: z.coerce.number().int().min(0).max(50000).optional(),
  pricingNotes: z.string().trim().max(400).optional(),
  adminNotes: z.string().trim().max(400).optional(),
});

const rejectSchema = z.object({
  rejectionReason: z
    .string()
    .trim()
    .min(5, "Please provide a clear reason (min 5 characters) when declining a request.")
    .max(300),
});

const convertSchema = z.object({
  paymentMethod: z.nativeEnum(PaymentMethod).optional().default(PaymentMethod.UPI_ON_DELIVERY),
});

// GET /api/admin/party-orders — list bulk/party order inquiries with summary metrics
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const query = listQuerySchema.parse(req.query);

    const allRequests = await prisma.partyOrderRequest.findMany({
      include: {
        items: true,
        user: {
          select: { id: true, fullName: true, email: true, phone: true, isBlocked: true },
        },
      },
      orderBy: [{ createdAt: "desc" }],
    });

    const searchLower = query.search.toLowerCase();
    const filtered = allRequests.filter((r) => {
      if (query.status !== "ALL" && r.status !== query.status) return false;
      if (searchLower) {
        const hitNum = r.requestNumber.toLowerCase().includes(searchLower);
        const hitName = r.customerName.toLowerCase().includes(searchLower);
        const hitEmail = r.customerEmail.toLowerCase().includes(searchLower);
        const hitPhone = r.customerPhone.toLowerCase().includes(searchLower);
        const hitEvent = (r.eventType ?? "").toLowerCase().includes(searchLower);
        if (!hitNum && !hitName && !hitEmail && !hitPhone && !hitEvent) return false;
      }
      return true;
    });

    res.json({
      items: filtered,
      summary: {
        totalRequests: allRequests.length,
        pendingReview: allRequests.filter((r) => r.status === PartyOrderStatus.PENDING_REVIEW)
          .length,
        quoted: allRequests.filter((r) => r.status === PartyOrderStatus.QUOTED).length,
        approved: allRequests.filter((r) => r.status === PartyOrderStatus.APPROVED).length,
        converted: allRequests.filter((r) => r.status === PartyOrderStatus.CONVERTED).length,
        totalGuestsActive: allRequests
          .filter(
            (r) =>
              r.status === PartyOrderStatus.PENDING_REVIEW ||
              r.status === PartyOrderStatus.QUOTED ||
              r.status === PartyOrderStatus.APPROVED ||
              r.status === PartyOrderStatus.CONVERTED
          )
          .reduce((sum, r) => sum + r.guestCount, 0),
      },
    });
  })
);

// PATCH /api/admin/party-orders/:id/quote — owner provides custom pricing quote
router.patch(
  "/:id/quote",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const body = quoteSchema.parse(req.body ?? {});

    const existing = await prisma.partyOrderRequest.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError("Party order request not found.", 404);
    }

    if (
      existing.status === PartyOrderStatus.CONVERTED ||
      existing.status === PartyOrderStatus.REJECTED ||
      existing.status === PartyOrderStatus.CANCELLED
    ) {
      throw new AppError(`Cannot quote pricing for a ${existing.status} request.`, 409);
    }

    if (body.eventDate) {
      validateAdvanceEventDate(body.eventDate);
    }

    const finalQuotedTotal = body.customQuotedAmount + body.customDeliveryFee;
    const nextStatus =
      existing.status === PartyOrderStatus.APPROVED
        ? PartyOrderStatus.APPROVED
        : PartyOrderStatus.QUOTED;

    const updated = await prisma.$transaction(async (tx) => {
      const reqRow = await tx.partyOrderRequest.update({
        where: { id },
        data: {
          status: nextStatus,
          customQuotedAmount: body.customQuotedAmount,
          customDeliveryFee: body.customDeliveryFee,
          finalQuotedTotal,
          pricingNotes: body.pricingNotes ?? existing.pricingNotes,
          adminNotes: body.adminNotes ?? existing.adminNotes,
          eventDate: body.eventDate ?? existing.eventDate,
          eventTimeSlot: body.eventTimeSlot ?? existing.eventTimeSlot,
        },
        include: { items: true },
      });

      if (existing.userId) {
        await tx.customerNotification.create({
          data: {
            userId: existing.userId,
            title: `Custom Quote Ready: ${existing.requestNumber}`,
            message:
              `Akshav Healthy Cafe prepared a custom quote of ₹${finalQuotedTotal} (${existing.guestCount} guests, Event: ${reqRow.eventDate}). ${body.pricingNotes ?? ""}`.trim(),
          },
        });
      }

      return reqRow;
    });

    res.json({
      message: `Custom quote ₹${finalQuotedTotal} saved for ${updated.requestNumber}.`,
      request: updated,
    });
  })
);

// POST /api/admin/party-orders/:id/approve — explicit owner confirmation & acceptance
router.post(
  "/:id/approve",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const body = approveSchema.parse(req.body ?? {});

    const existing = await prisma.partyOrderRequest.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError("Party order request not found.", 404);
    }

    if (
      existing.status === PartyOrderStatus.CONVERTED ||
      existing.status === PartyOrderStatus.REJECTED ||
      existing.status === PartyOrderStatus.CANCELLED
    ) {
      throw new AppError(`Cannot approve request in ${existing.status} state.`, 409);
    }

    const customSubtotal =
      body.customQuotedAmount ?? existing.customQuotedAmount ?? existing.indicativeSubtotal;
    const deliveryFee = body.customDeliveryFee ?? existing.customDeliveryFee ?? 0;
    const finalTotal = customSubtotal + deliveryFee;

    const updated = await prisma.$transaction(async (tx) => {
      const reqRow = await tx.partyOrderRequest.update({
        where: { id },
        data: {
          status: PartyOrderStatus.APPROVED,
          customQuotedAmount: customSubtotal,
          customDeliveryFee: deliveryFee,
          finalQuotedTotal: finalTotal,
          pricingNotes: body.pricingNotes ?? existing.pricingNotes,
          adminNotes: body.adminNotes ?? existing.adminNotes,
          approvedAt: new Date(),
        },
        include: { items: true },
      });

      if (existing.userId) {
        await tx.customerNotification.create({
          data: {
            userId: existing.userId,
            title: `Party Order Approved: ${existing.requestNumber}`,
            message: `Your party booking for ${existing.guestCount} guests on ${existing.eventDate} is owner-confirmed at ₹${finalTotal}.`,
          },
        });
      }

      return reqRow;
    });

    res.json({
      message: `Party order ${updated.requestNumber} approved at ₹${finalTotal}.`,
      request: updated,
    });
  })
);

// POST /api/admin/party-orders/:id/reject — owner rejects bulk request with reason
router.post(
  "/:id/reject",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const { rejectionReason } = rejectSchema.parse(req.body ?? {});

    const existing = await prisma.partyOrderRequest.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError("Party order request not found.", 404);
    }
    if (existing.status === PartyOrderStatus.CONVERTED) {
      throw new AppError("Converted party orders cannot be rejected.", 409);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const reqRow = await tx.partyOrderRequest.update({
        where: { id },
        data: {
          status: PartyOrderStatus.REJECTED,
          rejectionReason,
          rejectedAt: new Date(),
        },
        include: { items: true },
      });

      if (existing.userId) {
        await tx.customerNotification.create({
          data: {
            userId: existing.userId,
            title: `Party Order Declined: ${existing.requestNumber}`,
            message: `We could not accommodate ${existing.requestNumber}: ${rejectionReason}`,
          },
        });
      }

      return reqRow;
    });

    res.json({
      message: `Party order ${updated.requestNumber} marked as rejected.`,
      request: updated,
    });
  })
);

// POST /api/admin/party-orders/:id/convert-to-order — convert APPROVED request into regular Order
router.post(
  "/:id/convert-to-order",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const { paymentMethod } = convertSchema.parse(req.body ?? {});
    const configRecord = await prisma.deliveryConfig.findUnique({ where: { id: "default" } });

    const converted = await prisma.$transaction((tx) =>
      convertApprovedPartyOrderToRegularOrder({
        tx,
        partyOrderId: id,
        paymentMethod,
        deliveryConfigRecord: configRecord,
      })
    );

    res.status(201).json({
      message: `Party order ${converted.partyRequest.requestNumber} converted into kitchen order ${converted.order.orderNumber}.`,
      request: converted.partyRequest,
      order: converted.order,
    });
  })
);

export default router;
