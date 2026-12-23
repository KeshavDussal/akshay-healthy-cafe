import { NotificationChannel, NotificationDeliveryStatus } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import {
  dispatchWebPushBroadcast,
  listPublicNotificationProviderStatuses,
} from "../lib/notifications.js";
import { PERMISSIONS } from "../lib/permissions.js";
import { prisma } from "../lib/prisma.js";
import { requirePermission } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";

const router = Router();
router.use(requirePermission(PERMISSIONS.ADMIN_ACCESS));

const overviewQuerySchema = z.object({
  channel: z.enum(["ALL", "IN_APP", "WHATSAPP", "EMAIL", "SMS"]).optional().default("ALL"),
  status: z.enum(["ALL", "SENT", "FAILED", "SKIPPED"]).optional().default("ALL"),
  onlyUnread: z
    .string()
    .optional()
    .transform((v) => v === "true"),
});

// GET /api/admin/notifications — admin new order alerts, safe provider statuses & delivery audit logs
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const query = overviewQuerySchema.parse(req.query);

    const logWhere = {
      ...(query.channel !== "ALL" ? { channel: query.channel as NotificationChannel } : {}),
      ...(query.status !== "ALL" ? { status: query.status as NotificationDeliveryStatus } : {}),
    };

    const [alerts, unreadCount, deliveryLogs] = await Promise.all([
      prisma.adminNotification.findMany({
        where: query.onlyUnread ? { isRead: false } : undefined,
        orderBy: { createdAt: "desc" },
        take: 40,
      }),
      prisma.adminNotification.count({
        where: { isRead: false },
      }),
      prisma.notificationDeliveryLog.findMany({
        where: logWhere,
        orderBy: { createdAt: "desc" },
        take: 60,
      }),
    ]);

    // Returns only sanitized non-secret capabilities — NEVER exposes env tokens or webhook secrets
    const providers = listPublicNotificationProviderStatuses();

    res.json({
      unreadCount,
      alerts,
      providers,
      deliveryLogs,
    });
  })
);

// PATCH /api/admin/notifications/read-all — marks all admin notifications as acknowledged
router.patch(
  "/read-all",
  asyncHandler(async (req, res) => {
    await prisma.adminNotification.updateMany({
      where: { isRead: false },
      data: {
        isRead: true,
        readAt: new Date(),
        readByAdminId: req.auth!.userId,
      },
    });

    res.json({ message: "All admin alerts marked as read." });
  })
);

// PATCH /api/admin/notifications/:id/read — acknowledges a single admin alert
router.patch(
  "/:id/read",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const existing = await prisma.adminNotification.findUnique({ where: { id } });

    if (!existing) {
      throw new AppError("Admin notification not found.", 404);
    }

    const updated = await prisma.adminNotification.update({
      where: { id },
      data: {
        isRead: true,
        readAt: existing.readAt ?? new Date(),
        readByAdminId: existing.readByAdminId ?? req.auth!.userId,
      },
    });

    res.json({ alert: updated });
  })
);

const broadcastPushSchema = z.object({
  title: z.string().trim().min(3, "Title is required.").max(80),
  message: z.string().trim().min(5, "Message is required.").max(220),
  url: z
    .string()
    .trim()
    .max(200)
    .optional()
    .default("/menu")
    .refine((val) => val.startsWith("/"), "Destination path must start with '/'."),
});

// POST /api/admin/notifications/broadcast-push — send a PWA push alert to opted-in customers
router.post(
  "/broadcast-push",
  asyncHandler(async (req, res) => {
    const parsed = broadcastPushSchema.parse(req.body ?? {});
    const summary = await dispatchWebPushBroadcast(prisma, parsed);
    if (!summary.configured) {
      throw new AppError("Web Push VAPID keys are not configured on the server yet.", 503);
    }

    res.json({
      message:
        summary.recipientCount === 0
          ? "No customers have subscribed to push notifications yet."
          : `Push broadcast delivered to ${summary.sentCount} of ${summary.recipientCount} device(s).`,
      ...summary,
    });
  })
);

export default router;
