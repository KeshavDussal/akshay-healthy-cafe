import { RoleCode } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { listPublicNotificationProviderStatuses } from "../lib/notifications.js";
import { prisma } from "../lib/prisma.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";

const router = Router();
router.use(authenticate, requireRole(RoleCode.CUSTOMER, RoleCode.ADMIN));

const listNotificationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  filter: z.enum(["ALL", "UNREAD"]).default("ALL"),
});

const updatePreferenceSchema = z.object({
  whatsappOptIn: z.boolean(),
});

// GET /api/notifications — customer inbox + unread count + safe channel availability (no secrets)
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const { page, limit, filter } = listNotificationsQuerySchema.parse(req.query);

    const where = {
      userId,
      ...(filter === "UNREAD" ? { isRead: false } : {}),
    };

    const [totalItems, notifications, unreadCount, profile] = await Promise.all([
      prisma.customerNotification.count({ where }),
      prisma.customerNotification.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.customerNotification.count({
        where: { userId, isRead: false },
      }),
      typeof (prisma as Partial<typeof prisma>).customerProfile?.findUnique === "function"
        ? prisma.customerProfile.findUnique({
            where: { userId },
            select: { whatsappOptIn: true },
          })
        : Promise.resolve(null),
    ]);

    const providerStatuses = listPublicNotificationProviderStatuses();
    const whatsappProvider = providerStatuses.find((p) => p.channel === "WHATSAPP");

    res.json({
      notifications,
      unreadCount,
      pagination: {
        page,
        limit,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / limit)),
      },
      preferences: {
        whatsappOptIn: profile?.whatsappOptIn ?? true,
      },
      channels: {
        inApp: true,
        whatsappConfigured: Boolean(whatsappProvider?.configured),
      },
    });
  })
);

// PATCH /api/notifications/read-all — mark all notifications as read for current user
router.patch(
  "/read-all",
  asyncHandler(async (req, res) => {
    await prisma.customerNotification.updateMany({
      where: { userId: req.auth!.userId, isRead: false },
      data: { isRead: true },
    });

    res.json({ message: "All notifications marked as read." });
  })
);

// PATCH /api/notifications/preferences — allow customer to toggle WhatsApp notifications
router.patch(
  "/preferences",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const { whatsappOptIn } = updatePreferenceSchema.parse(req.body ?? {});

    const updated = await prisma.customerProfile.upsert({
      where: { userId },
      update: { whatsappOptIn },
      create: { userId, whatsappOptIn },
      select: { whatsappOptIn: true },
    });

    res.json({
      message: whatsappOptIn
        ? "WhatsApp order & reminder updates enabled."
        : "WhatsApp updates opted out; you will still receive in-app notifications.",
      preferences: updated,
    });
  })
);

// PATCH /api/notifications/:id/read — mark single notification as read (ownership verified)
router.patch(
  "/:id/read",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const existing = await prisma.customerNotification.findUnique({ where: { id } });

    if (!existing) {
      throw new AppError("Notification not found.", 404);
    }

    if (existing.userId !== req.auth!.userId) {
      throw new AppError("Forbidden: you can only manage your own notifications.", 403);
    }

    const updated = await prisma.customerNotification.update({
      where: { id },
      data: { isRead: true },
    });

    res.json({ notification: updated });
  })
);

export default router;
