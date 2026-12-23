import { RoleCode } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { listPublicNotificationProviderStatuses } from "../lib/notifications.js";
import { prisma } from "../lib/prisma.js";
import { getVapidRuntimeConfig, sendWebPushMessage } from "../lib/webPush.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";

const router = Router();
router.use(authenticate, requireRole(RoleCode.CUSTOMER, RoleCode.ADMIN));

const listNotificationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  filter: z.enum(["ALL", "UNREAD"]).default("ALL"),
});

const updatePreferenceSchema = z
  .object({
    whatsappOptIn: z.boolean().optional(),
    pushOptIn: z.boolean().optional(),
  })
  .refine((data) => data.whatsappOptIn !== undefined || data.pushOptIn !== undefined, {
    message: "Provide at least one preference field to update.",
  });

const pushSubscribeSchema = z.object({
  endpoint: z.string().trim().url("Valid push endpoint URL is required.").max(1000),
  keys: z.object({
    p256dh: z.string().trim().min(10, "Invalid p256dh key."),
    auth: z.string().trim().min(8, "Invalid auth secret."),
  }),
});

const pushUnsubscribeSchema = z.object({
  endpoint: z.string().trim().url().optional(),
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
            select: { whatsappOptIn: true, pushOptIn: true },
          })
        : Promise.resolve(null),
    ]);

    const providerStatuses = listPublicNotificationProviderStatuses();
    const whatsappProvider = providerStatuses.find((p) => p.channel === "WHATSAPP");
    const pushProvider = providerStatuses.find((p) => p.channel === "PUSH");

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
        pushOptIn: profile?.pushOptIn ?? true,
      },
      channels: {
        inApp: true,
        whatsappConfigured: Boolean(whatsappProvider?.configured),
        pushConfigured: Boolean(pushProvider?.configured),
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

// PATCH /api/notifications/preferences — allow customer to toggle WhatsApp / Web Push notifications
router.patch(
  "/preferences",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const parsed = updatePreferenceSchema.parse(req.body ?? {});

    const updateData: { whatsappOptIn?: boolean; pushOptIn?: boolean } = {};
    if (parsed.whatsappOptIn !== undefined) updateData.whatsappOptIn = parsed.whatsappOptIn;
    if (parsed.pushOptIn !== undefined) updateData.pushOptIn = parsed.pushOptIn;

    const updated = await prisma.customerProfile.upsert({
      where: { userId },
      update: updateData,
      create: {
        userId,
        whatsappOptIn: parsed.whatsappOptIn ?? true,
        pushOptIn: parsed.pushOptIn ?? true,
      },
      select: { whatsappOptIn: true, pushOptIn: true },
    });

    const msg =
      parsed.pushOptIn !== undefined && parsed.whatsappOptIn === undefined
        ? parsed.pushOptIn
          ? "PWA Web Push notifications enabled."
          : "PWA Web Push notifications muted."
        : updated.whatsappOptIn
          ? "WhatsApp order & reminder updates enabled."
          : "WhatsApp updates opted out; you will still receive in-app notifications.";

    res.json({
      message: msg,
      preferences: updated,
    });
  })
);

// GET /api/notifications/push/config — returns VAPID public key & current device subscription status
router.get(
  "/push/config",
  asyncHandler(async (req, res) => {
    const cfg = getVapidRuntimeConfig();
    const activeCount =
      typeof (prisma as Partial<typeof prisma>).pushSubscription?.count === "function"
        ? await prisma.pushSubscription.count({
            where: { userId: req.auth!.userId, isActive: true },
          })
        : 0;

    res.json({
      configured: cfg.configured,
      publicKey: cfg.publicKey,
      activeDeviceCount: activeCount,
    });
  })
);

// POST /api/notifications/push/subscribe — saves browser PushSubscription for this user
router.post(
  "/push/subscribe",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const parsed = pushSubscribeSchema.parse(req.body ?? {});
    const userAgent = String(req.headers["user-agent"] ?? "").slice(0, 240) || null;

    await prisma.pushSubscription.upsert({
      where: { endpoint: parsed.endpoint },
      update: {
        userId,
        p256dh: parsed.keys.p256dh,
        auth: parsed.keys.auth,
        userAgent,
        isActive: true,
      },
      create: {
        userId,
        endpoint: parsed.endpoint,
        p256dh: parsed.keys.p256dh,
        auth: parsed.keys.auth,
        userAgent,
        isActive: true,
      },
    });

    if (typeof (prisma as Partial<typeof prisma>).customerProfile?.upsert === "function") {
      await prisma.customerProfile.upsert({
        where: { userId },
        update: { pushOptIn: true },
        create: { userId, pushOptIn: true },
      });
    }

    res.status(201).json({ message: "Device subscribed for live Web Push alerts." });
  })
);

// POST /api/notifications/push/unsubscribe — disables push alerts on this device (or all user devices)
router.post(
  "/push/unsubscribe",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const parsed = pushUnsubscribeSchema.parse(req.body ?? {});

    await prisma.pushSubscription.updateMany({
      where: {
        userId,
        ...(parsed.endpoint ? { endpoint: parsed.endpoint } : {}),
      },
      data: { isActive: false },
    });

    res.json({ message: "Web Push notifications disabled for this device." });
  })
);

// POST /api/notifications/push/test — sends a test Web Push alert to user's subscribed devices
router.post(
  "/push/test",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const cfg = getVapidRuntimeConfig();
    if (!cfg.configured) {
      throw new AppError(
        "Web Push VAPID keys are not configured on the server yet (run npm --prefix server run vapid:generate).",
        503
      );
    }

    const subs = await prisma.pushSubscription.findMany({
      where: { userId, isActive: true },
      select: { id: true, endpoint: true, p256dh: true, auth: true },
    });

    if (subs.length === 0) {
      throw new AppError("No active push subscription found for your account.", 404);
    }

    const results = await Promise.all(
      subs.map((sub) =>
        sendWebPushMessage(sub, {
          title: "Akshav Healthy Cafe",
          body: "Web Push notifications are active! You'll get live kitchen & batch updates here.",
          url: "/menu",
          tag: "akshav-push-test",
        })
      )
    );

    const goneIds = subs.filter((_, idx) => results[idx]?.gone).map((s) => s.id);
    if (goneIds.length > 0) {
      await prisma.pushSubscription.updateMany({
        where: { id: { in: goneIds } },
        data: { isActive: false },
      });
    }

    const sentCount = results.filter((r) => r.ok).length;
    res.json({
      message:
        sentCount > 0
          ? `Sent test notification to ${sentCount} device(s).`
          : "Could not deliver test notification to registered device(s).",
      sentCount,
      failedCount: subs.length - sentCount,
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
