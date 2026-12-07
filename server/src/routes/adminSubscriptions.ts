import {
  PaymentMethod,
  PaymentStatus,
  SubscriptionDeliveryStatus,
  SubscriptionStatus,
  SubscriptionType,
} from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { normalizeDeliveryConfig } from "../lib/deliverySettings.js";
import { dispatchSubscriptionRenewalReminderNotification } from "../lib/notifications.js";
import { PERMISSIONS } from "../lib/permissions.js";
import { prisma } from "../lib/prisma.js";
import {
  addDays,
  assertManualRenewalBillingPolicy,
  buildCycleDeliverySchedule,
  buildRenewalReminderCopy,
  normalizeAndValidateDeliveryDays,
  slugifyPackageName,
} from "../lib/subscriptions.js";
import { requirePermission } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";

const router = Router();
router.use(requirePermission(PERMISSIONS.ORDERS_MANAGE));

const overviewQuerySchema = z.object({
  search: z.string().trim().optional().default(""),
  status: z.enum(["ALL", "ACTIVE", "PAUSED", "CANCELLED"]).optional().default("ALL"),
  type: z
    .enum(["ALL", "WEEKLY_SNACK", "MONTHLY_SNACK", "WEEKLY_BREAKFAST"])
    .optional()
    .default("ALL"),
  dueSoon: z.enum(["true", "false"]).optional().default("false"),
  paymentStatus: z.enum(["ALL", "PENDING", "PAID", "FAILED", "REFUNDED"]).optional().default("ALL"),
});

const packagePayloadSchema = z.object({
  name: z.string().trim().min(3, "Package name must be at least 3 characters.").max(100),
  slug: z.string().trim().optional(),
  type: z.nativeEnum(SubscriptionType),
  badgeText: z
    .union([z.string(), z.null()])
    .optional()
    .transform((v) => (v && v.trim() ? v.trim().slice(0, 40) : null)),
  description: z.string().trim().min(10, "Description must be at least 10 characters.").max(400),
  price: z.coerce.number().int().min(49, "Price must be at least ₹49.").max(100000),
  compareAtPrice: z
    .union([z.coerce.number().int().min(49), z.literal(""), z.null()])
    .optional()
    .transform((v) => (v === undefined || v === null || v === "" ? null : v)),
  durationDays: z.coerce.number().int().min(1).max(365),
  deliveriesPerCycle: z.coerce.number().int().min(1).max(60),
  includedItems: z.array(z.string().trim().min(1)).min(1, "Add at least one included item."),
  defaultDeliveryDays: z.array(z.string().trim().min(1)).min(1, "Select default delivery days."),
  defaultDeliverySlot: z.string().trim().min(1),
  imageUrl: z
    .union([z.string(), z.null()])
    .optional()
    .transform((v) => (v && v.trim() ? v.trim() : null)),
  sortOrder: z.coerce.number().int().min(0).max(999).default(1),
  isActive: z.boolean().default(true),
});

const updatePackageSchema = packagePayloadSchema.partial();

const adminStatusActionSchema = z.object({
  action: z.enum(["PAUSE", "RESUME", "CANCEL"]),
  reason: z.string().trim().max(250).optional(),
});

const updateRenewalDateSchema = z.object({
  nextRenewalDate: z.string().trim().min(1, "Next renewal date is required."),
  notes: z.string().trim().max(300).optional(),
});

const adminScheduleUpdateSchema = z.object({
  deliveryDays: z.array(z.string().trim().min(1)).min(1),
  deliverySlot: z.string().trim().min(1),
  deliveryInstructions: z.union([z.string(), z.null()]).optional(),
});

const updateDeliveryStatusSchema = z.object({
  status: z.nativeEnum(SubscriptionDeliveryStatus),
  note: z.string().trim().max(200).optional(),
});

const recordPaymentSchema = z.object({
  amount: z.coerce.number().int().min(1).max(100000).optional(),
  paymentMethod: z.nativeEnum(PaymentMethod).default(PaymentMethod.UPI_ON_DELIVERY),
  paymentStatus: z.enum(["PENDING", "PAID", "FAILED"]).default("PAID"),
  referenceNote: z.string().trim().max(200).optional(),
  extendCycle: z.boolean().optional().default(true),
});

const updatePaymentStatusSchema = z.object({
  paymentStatus: z.nativeEnum(PaymentStatus),
  referenceNote: z.string().trim().max(200).optional(),
});

const remindSchema = z.object({
  channel: z.enum(["IN_APP", "WHATSAPP_PREP"]).optional().default("IN_APP"),
  customMessage: z.string().trim().max(300).optional(),
});

const adminSubscriptionInclude = {
  user: {
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      isBlocked: true,
    },
  },
  package: true,
  payments: {
    orderBy: { cycleNumber: "desc" as const },
  },
  deliveries: {
    orderBy: { scheduledDate: "asc" as const },
  },
  reminders: {
    orderBy: { sentAt: "desc" as const },
    take: 5,
  },
} as const;

// GET /api/admin/subscriptions/overview — KPIs, packages, customer subscriptions & payments
router.get(
  "/overview",
  asyncHandler(async (req, res) => {
    const query = overviewQuerySchema.parse(req.query);
    const now = new Date();
    const sevenDaysLater = addDays(now, 7);

    const [packages, subscriptions, payments, configRecord] = await Promise.all([
      prisma.subscriptionPackage.findMany({
        orderBy: [{ sortOrder: "asc" }, { price: "asc" }],
        include: {
          _count: {
            select: { subscriptions: true },
          },
        },
      }),
      prisma.customerSubscription.findMany({
        include: adminSubscriptionInclude,
        orderBy: [{ createdAt: "desc" }],
      }),
      prisma.subscriptionPayment.findMany({
        include: {
          user: { select: { id: true, fullName: true, email: true, phone: true } },
          subscription: {
            select: {
              id: true,
              subscriptionNumber: true,
              package: { select: { name: true, type: true } },
            },
          },
        },
        orderBy: [{ createdAt: "desc" }],
        take: 100,
      }),
      prisma.deliveryConfig.findUnique({ where: { id: "default" } }),
    ]);

    const deliveryConfig = normalizeDeliveryConfig(configRecord);

    const searchLower = query.search.toLowerCase();
    const filteredSubs = subscriptions.filter((sub) => {
      if (query.status !== "ALL" && sub.status !== query.status) return false;
      if (query.type !== "ALL" && sub.package.type !== query.type) return false;
      if (
        query.dueSoon === "true" &&
        (sub.status !== SubscriptionStatus.ACTIVE || sub.nextRenewalDate > sevenDaysLater)
      ) {
        return false;
      }
      if (searchLower) {
        const hitSub = sub.subscriptionNumber.toLowerCase().includes(searchLower);
        const hitPkg = sub.package.name.toLowerCase().includes(searchLower);
        const hitName = sub.user.fullName.toLowerCase().includes(searchLower);
        const hitEmail = sub.user.email.toLowerCase().includes(searchLower);
        const hitPhone = (sub.user.phone ?? "").toLowerCase().includes(searchLower);
        if (!hitSub && !hitPkg && !hitName && !hitEmail && !hitPhone) {
          return false;
        }
      }
      return true;
    });

    const filteredPayments = payments.filter((p) => {
      if (query.paymentStatus !== "ALL" && p.paymentStatus !== query.paymentStatus) return false;
      if (searchLower) {
        const hitSub = p.subscription.subscriptionNumber.toLowerCase().includes(searchLower);
        const hitName = p.user.fullName.toLowerCase().includes(searchLower);
        if (!hitSub && !hitName) return false;
      }
      return true;
    });

    const activeCount = subscriptions.filter((s) => s.status === SubscriptionStatus.ACTIVE).length;
    const pausedCount = subscriptions.filter((s) => s.status === SubscriptionStatus.PAUSED).length;
    const cancelledCount = subscriptions.filter(
      (s) => s.status === SubscriptionStatus.CANCELLED
    ).length;
    const dueWithin7Days = subscriptions.filter(
      (s) => s.status === SubscriptionStatus.ACTIVE && s.nextRenewalDate <= sevenDaysLater
    ).length;

    const collectedRevenue = payments
      .filter((p) => p.paymentStatus === PaymentStatus.PAID)
      .reduce((sum, p) => sum + p.amount, 0);
    const pendingPaymentsCount = payments.filter(
      (p) => p.paymentStatus === PaymentStatus.PENDING
    ).length;

    res.json({
      summary: {
        totalPackages: packages.length,
        activePackages: packages.filter((p) => p.isActive).length,
        totalSubscriptions: subscriptions.length,
        activeSubscriptions: activeCount,
        pausedSubscriptions: pausedCount,
        cancelledSubscriptions: cancelledCount,
        dueWithin7Days,
        pendingPaymentsCount,
        collectedRevenue,
      },
      packages,
      subscriptions: filteredSubs,
      payments: filteredPayments,
      deliveryConfig: {
        operatingDays: deliveryConfig.operatingDays,
        deliverySlots: deliveryConfig.deliverySlots.filter((s) => s.isActive && !s.sameDayOnly),
      },
    });
  })
);

// POST /api/admin/subscriptions/packages — create a new subscription package
router.post(
  "/packages",
  asyncHandler(async (req, res) => {
    const data = packagePayloadSchema.parse(req.body ?? {});

    if (data.compareAtPrice !== null && data.compareAtPrice <= data.price) {
      throw new AppError("Compare-at price must be higher than the package price.", 400);
    }

    const configRecord = await prisma.deliveryConfig.findUnique({ where: { id: "default" } });
    const deliveryConfig = normalizeDeliveryConfig(configRecord);
    const defaultDeliveryDays = normalizeAndValidateDeliveryDays(
      data.defaultDeliveryDays,
      deliveryConfig.operatingDays
    );

    const slug = slugifyPackageName(data.slug || data.name);
    if (!slug) {
      throw new AppError("A valid package name or slug is required.", 400);
    }

    const conflict = await prisma.subscriptionPackage.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (conflict) {
      throw new AppError(`Subscription package with slug "${slug}" already exists.`, 409);
    }

    const created = await prisma.subscriptionPackage.create({
      data: {
        name: data.name,
        slug,
        type: data.type,
        badgeText: data.badgeText ?? null,
        description: data.description,
        price: data.price,
        compareAtPrice: data.compareAtPrice ?? null,
        durationDays: data.durationDays,
        deliveriesPerCycle: data.deliveriesPerCycle,
        includedItems: data.includedItems,
        defaultDeliveryDays,
        defaultDeliverySlot: data.defaultDeliverySlot,
        imageUrl: data.imageUrl ?? null,
        sortOrder: data.sortOrder,
        isActive: data.isActive,
      },
    });

    res.status(201).json({
      message: `Subscription package "${created.name}" created.`,
      package: created,
    });
  })
);

// PATCH /api/admin/subscriptions/packages/:id — edit pricing, cadence, items, or toggle active status
router.patch(
  "/packages/:id",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const existing = await prisma.subscriptionPackage.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError("Subscription package not found.", 404);
    }

    const data = updatePackageSchema.parse(req.body ?? {});
    const nextPrice = data.price ?? existing.price;
    const nextCompare =
      data.compareAtPrice !== undefined ? data.compareAtPrice : existing.compareAtPrice;

    if (nextCompare !== null && nextCompare <= nextPrice) {
      throw new AppError("Compare-at price must be higher than the package price.", 400);
    }

    let nextDays = existing.defaultDeliveryDays;
    if (data.defaultDeliveryDays) {
      const configRecord = await prisma.deliveryConfig.findUnique({ where: { id: "default" } });
      const deliveryConfig = normalizeDeliveryConfig(configRecord);
      nextDays = normalizeAndValidateDeliveryDays(
        data.defaultDeliveryDays,
        deliveryConfig.operatingDays
      );
    }

    const updated = await prisma.subscriptionPackage.update({
      where: { id },
      data: {
        name: data.name ?? existing.name,
        type: data.type ?? existing.type,
        badgeText: data.badgeText !== undefined ? data.badgeText : existing.badgeText,
        description: data.description ?? existing.description,
        price: nextPrice,
        compareAtPrice: nextCompare,
        durationDays: data.durationDays ?? existing.durationDays,
        deliveriesPerCycle: data.deliveriesPerCycle ?? existing.deliveriesPerCycle,
        includedItems: data.includedItems ?? existing.includedItems,
        defaultDeliveryDays: nextDays,
        defaultDeliverySlot: data.defaultDeliverySlot ?? existing.defaultDeliverySlot,
        imageUrl: data.imageUrl !== undefined ? data.imageUrl : existing.imageUrl,
        sortOrder: data.sortOrder ?? existing.sortOrder,
        isActive: data.isActive ?? existing.isActive,
      },
    });

    res.json({
      message: `Subscription package "${updated.name}" updated.`,
      package: updated,
    });
  })
);

// PATCH /api/admin/subscriptions/:id/status — pause, resume, or cancel customer subscription
router.patch(
  "/:id/status",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const body = adminStatusActionSchema.parse(req.body ?? {});
    const existing = await prisma.customerSubscription.findUnique({
      where: { id },
      include: { package: true },
    });

    if (!existing) {
      throw new AppError("Customer subscription not found.", 404);
    }

    const now = new Date();

    if (body.action === "PAUSE") {
      if (existing.status !== SubscriptionStatus.ACTIVE) {
        throw new AppError("Only active subscriptions can be paused.", 409);
      }

      const updated = await prisma.$transaction(async (tx) => {
        await tx.subscriptionDelivery.updateMany({
          where: {
            subscriptionId: id,
            status: SubscriptionDeliveryStatus.SCHEDULED,
            scheduledDate: { gte: now },
          },
          data: {
            status: SubscriptionDeliveryStatus.SKIPPED,
            note: body.reason ?? "Paused by kitchen admin.",
          },
        });

        return tx.customerSubscription.update({
          where: { id },
          data: {
            status: SubscriptionStatus.PAUSED,
            pausedAt: now,
            notes: body.reason ?? existing.notes,
          },
          include: adminSubscriptionInclude,
        });
      });

      res.json({
        message: `Subscription ${updated.subscriptionNumber} paused.`,
        subscription: updated,
      });
      return;
    }

    if (body.action === "RESUME") {
      if (existing.status !== SubscriptionStatus.PAUSED) {
        throw new AppError("Only paused subscriptions can be resumed.", 409);
      }

      const pausedDays = existing.pausedAt
        ? Math.max(0, Math.floor((now.getTime() - existing.pausedAt.getTime()) / 86400000))
        : 0;
      const baseRenewal =
        existing.nextRenewalDate > now
          ? existing.nextRenewalDate
          : addDays(now, existing.durationDays);
      const shiftedRenewalDate = addDays(baseRenewal, pausedDays);
      const remainingDays = Math.max(
        1,
        Math.ceil((shiftedRenewalDate.getTime() - now.getTime()) / 86400000)
      );

      const rebuilt = buildCycleDeliverySchedule({
        startDate: addDays(now, 1),
        durationDays: remainingDays,
        maxDeliveries: existing.package.deliveriesPerCycle,
        deliveryDays: existing.deliveryDays,
        slotId: existing.deliverySlot,
        slotLabel: existing.deliverySlotLabel,
      });

      const updated = await prisma.$transaction(async (tx) => {
        await tx.subscriptionDelivery.deleteMany({
          where: {
            subscriptionId: id,
            status: {
              in: [SubscriptionDeliveryStatus.SCHEDULED, SubscriptionDeliveryStatus.SKIPPED],
            },
            scheduledDate: { gte: now },
          },
        });

        return tx.customerSubscription.update({
          where: { id },
          data: {
            status: SubscriptionStatus.ACTIVE,
            pausedAt: null,
            nextRenewalDate: shiftedRenewalDate,
            notes: body.reason ?? existing.notes,
            deliveries: { create: rebuilt },
          },
          include: adminSubscriptionInclude,
        });
      });

      res.json({
        message: `Subscription ${updated.subscriptionNumber} resumed.`,
        subscription: updated,
      });
      return;
    }

    // CANCEL
    if (existing.status === SubscriptionStatus.CANCELLED) {
      throw new AppError("Subscription is already cancelled.", 409);
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.subscriptionDelivery.updateMany({
        where: {
          subscriptionId: id,
          status: {
            in: [SubscriptionDeliveryStatus.SCHEDULED, SubscriptionDeliveryStatus.SKIPPED],
          },
          scheduledDate: { gte: now },
        },
        data: {
          status: SubscriptionDeliveryStatus.CANCELLED,
          note: body.reason ?? "Cancelled by kitchen admin.",
        },
      });

      return tx.customerSubscription.update({
        where: { id },
        data: {
          status: SubscriptionStatus.CANCELLED,
          cancelledAt: now,
          cancellationReason: body.reason ?? "Cancelled by kitchen admin",
          autoRenew: false,
        },
        include: adminSubscriptionInclude,
      });
    });

    res.json({
      message: `Subscription ${updated.subscriptionNumber} cancelled.`,
      subscription: updated,
    });
  })
);

// PATCH /api/admin/subscriptions/:id/renewal-date — update renewal date
router.patch(
  "/:id/renewal-date",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const body = updateRenewalDateSchema.parse(req.body ?? {});
    const parsedDate = new Date(body.nextRenewalDate);
    if (Number.isNaN(parsedDate.getTime())) {
      throw new AppError("Invalid renewal date format.", 400);
    }

    const existing = await prisma.customerSubscription.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError("Subscription not found.", 404);
    }

    const updated = await prisma.customerSubscription.update({
      where: { id },
      data: {
        nextRenewalDate: parsedDate,
        notes: body.notes !== undefined ? body.notes : existing.notes,
      },
      include: adminSubscriptionInclude,
    });

    res.json({
      message: `Updated renewal date for ${updated.subscriptionNumber}.`,
      subscription: updated,
    });
  })
);

// PATCH /api/admin/subscriptions/:id/schedule — update recurring delivery days/slot by admin
router.patch(
  "/:id/schedule",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const body = adminScheduleUpdateSchema.parse(req.body ?? {});

    const existing = await prisma.customerSubscription.findUnique({
      where: { id },
      include: { package: true },
    });
    if (!existing) {
      throw new AppError("Subscription not found.", 404);
    }

    const configRecord = await prisma.deliveryConfig.findUnique({ where: { id: "default" } });
    const deliveryConfig = normalizeDeliveryConfig(configRecord);
    const deliveryDays = normalizeAndValidateDeliveryDays(
      body.deliveryDays,
      deliveryConfig.operatingDays
    );

    const matchedSlot = deliveryConfig.deliverySlots.find(
      (s) => s.isActive && s.id === body.deliverySlot
    );
    if (!matchedSlot) {
      throw new AppError("Selected delivery slot is invalid.", 400);
    }

    const now = new Date();
    const slotLabel = `${matchedSlot.label} (${matchedSlot.windowText})`;
    const remainingDays = Math.max(
      1,
      Math.ceil((existing.nextRenewalDate.getTime() - now.getTime()) / 86400000)
    );

    const rebuilt =
      existing.status === SubscriptionStatus.ACTIVE
        ? buildCycleDeliverySchedule({
            startDate: addDays(now, 1),
            durationDays: remainingDays,
            maxDeliveries: existing.package.deliveriesPerCycle,
            deliveryDays,
            slotId: matchedSlot.id,
            slotLabel,
          })
        : [];

    const updated = await prisma.$transaction(async (tx) => {
      await tx.subscriptionDelivery.deleteMany({
        where: {
          subscriptionId: id,
          status: SubscriptionDeliveryStatus.SCHEDULED,
          scheduledDate: { gte: now },
        },
      });

      return tx.customerSubscription.update({
        where: { id },
        data: {
          deliveryDays,
          deliverySlot: matchedSlot.id,
          deliverySlotLabel: slotLabel,
          deliveryInstructions:
            body.deliveryInstructions !== undefined
              ? body.deliveryInstructions
              : existing.deliveryInstructions,
          deliveries: rebuilt.length > 0 ? { create: rebuilt } : undefined,
        },
        include: adminSubscriptionInclude,
      });
    });

    res.json({
      message: `Updated recurring delivery schedule for ${updated.subscriptionNumber}.`,
      subscription: updated,
    });
  })
);

// PATCH /api/admin/subscriptions/deliveries/:deliveryId — mark drop delivered/skipped/scheduled
router.patch(
  "/deliveries/:deliveryId",
  asyncHandler(async (req, res) => {
    const deliveryId = String(req.params.deliveryId ?? "").trim();
    const body = updateDeliveryStatusSchema.parse(req.body ?? {});

    const existing = await prisma.subscriptionDelivery.findUnique({ where: { id: deliveryId } });
    if (!existing) {
      throw new AppError("Scheduled delivery not found.", 404);
    }

    const updated = await prisma.subscriptionDelivery.update({
      where: { id: deliveryId },
      data: {
        status: body.status,
        note: body.note ?? existing.note,
        deliveredAt: body.status === SubscriptionDeliveryStatus.DELIVERED ? new Date() : null,
      },
    });

    res.json({
      message: `Delivery status updated to ${updated.status}.`,
      delivery: updated,
    });
  })
);

// POST /api/admin/subscriptions/:id/payments — record a manual cycle payment without auto-debiting
router.post(
  "/:id/payments",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const body = recordPaymentSchema.parse(req.body ?? {});

    const billingPolicy = assertManualRenewalBillingPolicy({
      paymentMethod: body.paymentMethod,
      autoRenewRequested: false,
      mandateAuthorized: false,
    });

    const existing = await prisma.customerSubscription.findUnique({
      where: { id },
      include: {
        package: true,
        payments: {
          orderBy: { cycleNumber: "desc" },
          take: 1,
        },
      },
    });

    if (!existing) {
      throw new AppError("Subscription not found.", 404);
    }
    if (existing.status === SubscriptionStatus.CANCELLED) {
      throw new AppError("Cannot record new cycle payments on a cancelled subscription.", 409);
    }

    const now = new Date();
    const nextCycleNumber = (existing.payments[0]?.cycleNumber ?? 0) + 1;
    const periodStart = existing.nextRenewalDate > now ? existing.nextRenewalDate : now;
    const periodEnd = addDays(periodStart, existing.durationDays);
    const amount = body.amount ?? existing.pricePerCycle;

    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.subscriptionPayment.create({
        data: {
          subscriptionId: id,
          userId: existing.userId,
          cycleNumber: nextCycleNumber,
          amount,
          paymentMethod: body.paymentMethod,
          paymentStatus: body.paymentStatus,
          billingMode: billingPolicy.billingMode,
          mandateAuthorized: false,
          billingPeriodStart: periodStart,
          billingPeriodEnd: periodEnd,
          dueDate: periodStart,
          paidAt: body.paymentStatus === PaymentStatus.PAID ? now : null,
          referenceNote:
            body.referenceNote ?? `Manual renewal cycle #${nextCycleNumber} recorded by admin.`,
        },
      });

      if (body.extendCycle) {
        const schedule = buildCycleDeliverySchedule({
          startDate: periodStart,
          durationDays: existing.durationDays,
          maxDeliveries: existing.package.deliveriesPerCycle,
          deliveryDays: existing.deliveryDays,
          slotId: existing.deliverySlot,
          slotLabel: existing.deliverySlotLabel,
        });

        await tx.customerSubscription.update({
          where: { id },
          data: {
            currentPeriodStart: periodStart,
            nextRenewalDate: periodEnd,
            deliveries: { create: schedule },
          },
        });
      }

      return payment;
    });

    res.status(201).json({
      message: `Recorded cycle #${nextCycleNumber} payment (₹${result.amount} · ${result.paymentStatus}).`,
      payment: result,
    });
  })
);

// PATCH /api/admin/subscriptions/payments/:paymentId — update payment status (PAID/FAILED/REFUNDED)
router.patch(
  "/payments/:paymentId",
  asyncHandler(async (req, res) => {
    const paymentId = String(req.params.paymentId ?? "").trim();
    const body = updatePaymentStatusSchema.parse(req.body ?? {});

    const existing = await prisma.subscriptionPayment.findUnique({ where: { id: paymentId } });
    if (!existing) {
      throw new AppError("Subscription payment record not found.", 404);
    }

    const updated = await prisma.subscriptionPayment.update({
      where: { id: paymentId },
      data: {
        paymentStatus: body.paymentStatus,
        paidAt:
          body.paymentStatus === PaymentStatus.PAID
            ? (existing.paidAt ?? new Date())
            : body.paymentStatus === PaymentStatus.PENDING
              ? null
              : existing.paidAt,
        referenceNote:
          body.referenceNote !== undefined ? body.referenceNote : existing.referenceNote,
      },
    });

    res.json({
      message: `Payment marked as ${updated.paymentStatus}.`,
      payment: updated,
    });
  })
);

// POST /api/admin/subscriptions/:id/remind — send manual renewal reminder notification to customer
router.post(
  "/:id/remind",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const adminId = req.auth!.userId;
    const body = remindSchema.parse(req.body ?? {});

    const existing = await prisma.customerSubscription.findUnique({
      where: { id },
      include: { package: true, user: { select: { id: true, fullName: true, phone: true } } },
    });

    if (!existing) {
      throw new AppError("Subscription not found.", 404);
    }
    if (existing.status === SubscriptionStatus.CANCELLED) {
      throw new AppError("Cannot send renewal reminders for a cancelled subscription.", 409);
    }

    const copy = buildRenewalReminderCopy({
      subscriptionNumber: existing.subscriptionNumber,
      packageName: existing.package.name,
      nextRenewalDate: existing.nextRenewalDate,
      amount: existing.pricePerCycle,
    });

    const finalMessage = body.customMessage?.trim() || copy.message;
    const now = new Date();

    const reminder = await prisma.$transaction(async (tx) => {
      await dispatchSubscriptionRenewalReminderNotification(tx, {
        subscriptionId: existing.id,
        subscriptionNumber: existing.subscriptionNumber,
        packageName: existing.package.name,
        nextRenewalDate: existing.nextRenewalDate,
        amount: existing.pricePerCycle,
        userId: existing.userId,
        customerPhone: existing.user.phone,
        customMessage: finalMessage,
        requestedChannel: body.channel,
      });

      const log = await tx.subscriptionReminderLog.create({
        data: {
          subscriptionId: existing.id,
          userId: existing.userId,
          channel: body.channel,
          message: finalMessage,
          renewalDateSnapshot: existing.nextRenewalDate,
          sentByAdminId: adminId,
          sentAt: now,
        },
      });

      await tx.customerSubscription.update({
        where: { id: existing.id },
        data: { lastReminderSentAt: now },
      });

      return log;
    });

    res.status(201).json({
      message: `Renewal reminder sent to ${existing.user.fullName}.`,
      reminder,
    });
  })
);

// POST /api/admin/subscriptions/send-due-reminders — send reminders to active subscribers due within 3 days
router.post(
  "/send-due-reminders",
  asyncHandler(async (req, res) => {
    const adminId = req.auth!.userId;
    const now = new Date();
    const threeDaysAhead = addDays(now, 3);
    const cooldownCutoff = addDays(now, -1);

    const dueSubscriptions = await prisma.customerSubscription.findMany({
      where: {
        status: SubscriptionStatus.ACTIVE,
        nextRenewalDate: { lte: threeDaysAhead },
      },
      include: {
        package: true,
        user: { select: { id: true, fullName: true, phone: true } },
      },
    });

    let sentCount = 0;
    let skippedRecentlyReminded = 0;

    for (const sub of dueSubscriptions) {
      if (sub.lastReminderSentAt && sub.lastReminderSentAt > cooldownCutoff) {
        skippedRecentlyReminded += 1;
        continue;
      }

      await prisma.$transaction(async (tx) => {
        const sentCopy = await dispatchSubscriptionRenewalReminderNotification(tx, {
          subscriptionId: sub.id,
          subscriptionNumber: sub.subscriptionNumber,
          packageName: sub.package.name,
          nextRenewalDate: sub.nextRenewalDate,
          amount: sub.pricePerCycle,
          userId: sub.userId,
          customerPhone: sub.user.phone,
        });

        await tx.subscriptionReminderLog.create({
          data: {
            subscriptionId: sub.id,
            userId: sub.userId,
            channel: "IN_APP",
            message: sentCopy.message,
            renewalDateSnapshot: sub.nextRenewalDate,
            sentByAdminId: adminId,
            sentAt: now,
          },
        });

        await tx.customerSubscription.update({
          where: { id: sub.id },
          data: { lastReminderSentAt: now },
        });
      });

      sentCount += 1;
    }

    res.json({
      message:
        sentCount > 0
          ? `Sent ${sentCount} renewal reminder${sentCount === 1 ? "" : "s"}${skippedRecentlyReminded > 0 ? ` (${skippedRecentlyReminded} already reminded recently)` : ""}.`
          : "No due active subscriptions needed a reminder right now.",
      sentCount,
      skippedRecentlyReminded,
    });
  })
);

export default router;
