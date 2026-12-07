import {
  PaymentMethod,
  PaymentStatus,
  Prisma,
  RoleCode,
  SubscriptionDeliveryStatus,
  SubscriptionStatus,
} from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { isAddressEligibleForDelivery, normalizeDeliveryConfig } from "../lib/deliverySettings.js";
import { prisma } from "../lib/prisma.js";
import {
  addDays,
  assertManualRenewalBillingPolicy,
  buildCycleDeliverySchedule,
  generateSubscriptionNumber,
  getIstDayCode,
  normalizeAndValidateDeliveryDays,
} from "../lib/subscriptions.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";

const router = Router();

const createSubscriptionSchema = z.object({
  packageId: z.string().trim().min(1, "Please select a subscription package."),
  fulfillmentType: z.enum(["DELIVERY", "PICKUP"]).default("DELIVERY"),
  addressId: z.string().trim().min(1).nullable().optional(),
  deliveryDays: z.array(z.string().trim().min(1)).optional(),
  deliverySlot: z.string().trim().min(1).optional(),
  startDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid start date format (YYYY-MM-DD).")
    .optional(),
  deliveryInstructions: z
    .union([z.string(), z.null()])
    .optional()
    .transform((v) => {
      if (v === undefined || v === null) return null;
      const t = v.trim();
      return t.length > 0 ? t.slice(0, 300) : null;
    }),
  paymentMethod: z.nativeEnum(PaymentMethod).default(PaymentMethod.UPI_ON_DELIVERY),
  autoRenew: z.boolean().optional().default(false),
});

const updateScheduleSchema = z.object({
  deliveryDays: z.array(z.string().trim().min(1)).min(1),
  deliverySlot: z.string().trim().min(1),
  fulfillmentType: z.enum(["DELIVERY", "PICKUP"]).optional(),
  addressId: z.string().trim().min(1).nullable().optional(),
  deliveryInstructions: z
    .union([z.string(), z.null()])
    .optional()
    .transform((v) => {
      if (v === undefined) return undefined;
      if (v === null) return null;
      const t = v.trim();
      return t.length > 0 ? t.slice(0, 300) : null;
    }),
  preferredPaymentMethod: z.nativeEnum(PaymentMethod).optional(),
});

const renewSubscriptionSchema = z.object({
  paymentMethod: z.nativeEnum(PaymentMethod).optional(),
  autoRenew: z.boolean().optional().default(false),
  confirmManualRenewal: z.boolean().optional().default(true),
});

const cancelSubscriptionSchema = z.object({
  reason: z
    .string()
    .trim()
    .max(250, "Cancellation reason must be 250 characters or fewer.")
    .optional(),
});

const updateDeliveryItemSchema = z.object({
  action: z.enum(["SKIP", "RESTORE"]),
  note: z.string().trim().max(200).optional(),
});

const subscriptionInclude = {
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

// GET /api/subscriptions/packages — public listing of available subscription plans
router.get(
  "/packages",
  asyncHandler(async (_req, res) => {
    const [packages, configRecord] = await Promise.all([
      prisma.subscriptionPackage.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { price: "asc" }],
      }),
      prisma.deliveryConfig.findUnique({ where: { id: "default" } }),
    ]);

    const deliveryConfig = normalizeDeliveryConfig(configRecord);

    res.json({
      packages,
      deliveryConfig: {
        operatingDays: deliveryConfig.operatingDays,
        deliverySlots: deliveryConfig.deliverySlots.filter((s) => s.isActive && !s.sameDayOnly),
        isDeliveryEnabled: deliveryConfig.isDeliveryEnabled,
        isPickupEnabled: deliveryConfig.isPickupEnabled,
        pickupAddress: deliveryConfig.pickupAddress,
        servicePincodes: deliveryConfig.servicePincodes,
        serviceAreas: deliveryConfig.serviceAreas,
        isAcceptingOrders: deliveryConfig.isAcceptingOrders,
      },
      billingPolicy: {
        autoChargeEnabled: false,
        mandateRequiredForAutoRenew: true,
        supportedBillingMode: "MANUAL_RENEWAL",
        notice:
          "Customers are never automatically charged without an explicit, authorized payment mandate. Renewals are confirmed manually with Cash or UPI on delivery.",
      },
    });
  })
);

// All endpoints below require authenticated Customer or Admin session
router.use(authenticate, requireRole(RoleCode.CUSTOMER, RoleCode.ADMIN));

// GET /api/subscriptions/my — lists authenticated customer's subscriptions, payments, schedules & reminders
router.get(
  "/my",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;

    const [subscriptions, rawAddresses, configRecord] = await Promise.all([
      prisma.customerSubscription.findMany({
        where: { userId },
        include: subscriptionInclude,
        orderBy: [{ createdAt: "desc" }],
      }),
      prisma.address.findMany({
        where: { userId },
        orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
      }),
      prisma.deliveryConfig.findUnique({ where: { id: "default" } }),
    ]);

    const deliveryConfig = normalizeDeliveryConfig(configRecord);
    const addresses = rawAddresses.map((addr) => {
      const check = isAddressEligibleForDelivery(addr, deliveryConfig);
      return {
        ...addr,
        isServiceable: check.eligible,
        serviceabilityReason: check.reason,
      };
    });

    res.json({
      items: subscriptions,
      addresses,
      deliveryConfig: {
        operatingDays: deliveryConfig.operatingDays,
        deliverySlots: deliveryConfig.deliverySlots.filter((s) => s.isActive && !s.sameDayOnly),
        isDeliveryEnabled: deliveryConfig.isDeliveryEnabled,
        isPickupEnabled: deliveryConfig.isPickupEnabled,
        pickupAddress: deliveryConfig.pickupAddress,
      },
    });
  })
);

// POST /api/subscriptions — subscribe customer to a package with explicit manual-renewal billing
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const body = createSubscriptionSchema.parse(req.body ?? {});

    // Guard: reject unauthorized auto-debit attempts
    const billingPolicy = assertManualRenewalBillingPolicy({
      paymentMethod: body.paymentMethod,
      autoRenewRequested: body.autoRenew,
      mandateAuthorized: false,
    });

    const [pkg, configRecord, address] = await Promise.all([
      prisma.subscriptionPackage.findUnique({ where: { id: body.packageId } }),
      prisma.deliveryConfig.findUnique({ where: { id: "default" } }),
      body.addressId ? prisma.address.findUnique({ where: { id: body.addressId } }) : null,
    ]);

    if (!pkg || !pkg.isActive) {
      throw new AppError("Selected subscription package is unavailable.", 404);
    }

    const deliveryConfig = normalizeDeliveryConfig(configRecord);
    if (!deliveryConfig.isAcceptingOrders) {
      throw new AppError(
        deliveryConfig.closureReason ??
          "Kitchen is temporarily paused and not accepting new subscriptions.",
        409
      );
    }

    if (body.fulfillmentType === "DELIVERY" && !deliveryConfig.isDeliveryEnabled) {
      throw new AppError("Home delivery is currently disabled. Choose Self-Pickup.", 409);
    }
    if (body.fulfillmentType === "PICKUP" && !deliveryConfig.isPickupEnabled) {
      throw new AppError("Self-pickup is currently unavailable.", 409);
    }

    let addressSnapshot: Record<string, unknown> | null = null;
    if (body.fulfillmentType === "DELIVERY") {
      if (!address) {
        throw new AppError("Please select a delivery address.", 400);
      }
      if (address.userId !== userId) {
        throw new AppError("Forbidden: you can only deliver to your own saved address.", 403);
      }
      const check = isAddressEligibleForDelivery(address, deliveryConfig);
      if (!check.eligible) {
        throw new AppError(check.reason ?? "Selected address is outside our delivery zone.", 400);
      }
      addressSnapshot = {
        id: address.id,
        label: address.label,
        recipientName: address.recipientName,
        contactPhone: address.contactPhone,
        addressLine1: address.addressLine1,
        addressLine2: address.addressLine2,
        landmark: address.landmark,
        city: address.city,
        state: address.state,
        pincode: address.pincode,
      };
    }

    const deliveryDays = normalizeAndValidateDeliveryDays(
      body.deliveryDays && body.deliveryDays.length > 0
        ? body.deliveryDays
        : pkg.defaultDeliveryDays,
      deliveryConfig.operatingDays
    );

    const activeSlots = deliveryConfig.deliverySlots.filter((s) => s.isActive && !s.sameDayOnly);
    const requestedSlotId = body.deliverySlot ?? pkg.defaultDeliverySlot;
    const matchedSlot =
      activeSlots.find((s) => s.id === requestedSlotId) ??
      deliveryConfig.deliverySlots.find((s) => s.isActive && s.id === requestedSlotId) ??
      activeSlots[0];

    if (!matchedSlot) {
      throw new AppError("No active delivery time slot available for subscriptions.", 400);
    }

    const startDate = body.startDate
      ? new Date(`${body.startDate}T08:00:00+05:30`)
      : addDays(new Date(), 1);
    if (Number.isNaN(startDate.getTime())) {
      throw new AppError("Invalid subscription start date.", 400);
    }

    const nextRenewalDate = addDays(startDate, pkg.durationDays);
    const slotLabel = `${matchedSlot.label} (${matchedSlot.windowText})`;

    const scheduleRows = buildCycleDeliverySchedule({
      startDate,
      durationDays: pkg.durationDays,
      maxDeliveries: pkg.deliveriesPerCycle,
      deliveryDays,
      slotId: matchedSlot.id,
      slotLabel,
    });

    const subscriptionNumber = generateSubscriptionNumber();

    const created = await prisma.$transaction(async (tx) => {
      const sub = await tx.customerSubscription.create({
        data: {
          subscriptionNumber,
          userId,
          packageId: pkg.id,
          status: SubscriptionStatus.ACTIVE,
          fulfillmentType: body.fulfillmentType,
          addressId: body.fulfillmentType === "DELIVERY" ? address!.id : null,
          addressSnapshot: addressSnapshot as Prisma.InputJsonValue,
          pickupAddressSnapshot:
            body.fulfillmentType === "PICKUP" ? deliveryConfig.pickupAddress : null,
          deliveryDays,
          deliverySlot: matchedSlot.id,
          deliverySlotLabel: slotLabel,
          deliveryInstructions: body.deliveryInstructions,
          pricePerCycle: pkg.price,
          durationDays: pkg.durationDays,
          currentPeriodStart: startDate,
          nextRenewalDate,
          autoRenew: billingPolicy.autoRenew,
          mandateStatus: billingPolicy.mandateStatus,
          mandateAuthorized: billingPolicy.mandateAuthorized,
          preferredPaymentMethod: body.paymentMethod,
          payments: {
            create: {
              userId,
              cycleNumber: 1,
              amount: pkg.price,
              paymentMethod: body.paymentMethod,
              paymentStatus: PaymentStatus.PENDING,
              billingMode: billingPolicy.billingMode,
              mandateAuthorized: false,
              billingPeriodStart: startDate,
              billingPeriodEnd: nextRenewalDate,
              dueDate: startDate,
              referenceNote: "Initial cycle activated (manual renewal billing — no auto-debit).",
            },
          },
          deliveries: {
            create: scheduleRows,
          },
        },
        include: subscriptionInclude,
      });

      return sub;
    });

    res.status(201).json({
      message: `Subscribed to ${pkg.name} (${created.subscriptionNumber}).`,
      subscription: created,
    });
  })
);

// POST /api/subscriptions/:id/pause — pause an active subscription
router.post(
  "/:id/pause",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const userId = req.auth!.userId;

    const existing = await prisma.customerSubscription.findUnique({
      where: { id },
      include: subscriptionInclude,
    });

    if (!existing) {
      throw new AppError("Subscription not found.", 404);
    }
    if (existing.userId !== userId) {
      throw new AppError("Forbidden: you can only manage your own subscriptions.", 403);
    }
    if (existing.status !== SubscriptionStatus.ACTIVE) {
      throw new AppError(
        `Only active subscriptions can be paused (currently ${existing.status}).`,
        409
      );
    }

    const now = new Date();
    const updated = await prisma.$transaction(async (tx) => {
      await tx.subscriptionDelivery.updateMany({
        where: {
          subscriptionId: id,
          status: SubscriptionDeliveryStatus.SCHEDULED,
          scheduledDate: { gte: now },
        },
        data: {
          status: SubscriptionDeliveryStatus.SKIPPED,
          note: "Skipped automatically while subscription was paused.",
        },
      });

      return tx.customerSubscription.update({
        where: { id },
        data: {
          status: SubscriptionStatus.PAUSED,
          pausedAt: now,
        },
        include: subscriptionInclude,
      });
    });

    res.json({
      message: `Subscription ${updated.subscriptionNumber} has been paused.`,
      subscription: updated,
    });
  })
);

// POST /api/subscriptions/:id/resume — resume a paused subscription & extend renewal date fairly
router.post(
  "/:id/resume",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const userId = req.auth!.userId;

    const existing = await prisma.customerSubscription.findUnique({
      where: { id },
      include: { package: true },
    });

    if (!existing) {
      throw new AppError("Subscription not found.", 404);
    }
    if (existing.userId !== userId) {
      throw new AppError("Forbidden: you can only manage your own subscriptions.", 403);
    }
    if (existing.status !== SubscriptionStatus.PAUSED) {
      throw new AppError("Only paused subscriptions can be resumed.", 409);
    }

    const now = new Date();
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

    const resumeStart = addDays(now, 1);
    const rebuiltSchedule = buildCycleDeliverySchedule({
      startDate: resumeStart,
      durationDays: remainingDays,
      maxDeliveries: existing.package.deliveriesPerCycle,
      deliveryDays: existing.deliveryDays,
      slotId: existing.deliverySlot,
      slotLabel: existing.deliverySlotLabel,
    });

    const updated = await prisma.$transaction(async (tx) => {
      // Clear unfulfilled future skipped/scheduled rows after today before rebuilding fresh schedule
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
          deliveries: {
            create: rebuiltSchedule,
          },
        },
        include: subscriptionInclude,
      });
    });

    res.json({
      message: `Subscription ${updated.subscriptionNumber} resumed${pausedDays > 0 ? ` (renewal extended by ${pausedDays} paused day${pausedDays === 1 ? "" : "s"})` : ""}.`,
      subscription: updated,
    });
  })
);

// POST /api/subscriptions/:id/cancel — cancel subscription cleanly without further charges
router.post(
  "/:id/cancel",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const userId = req.auth!.userId;
    const { reason } = cancelSubscriptionSchema.parse(req.body ?? {});

    const existing = await prisma.customerSubscription.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError("Subscription not found.", 404);
    }
    if (existing.userId !== userId) {
      throw new AppError("Forbidden: you can only manage your own subscriptions.", 403);
    }
    if (existing.status === SubscriptionStatus.CANCELLED) {
      throw new AppError("Subscription is already cancelled.", 409);
    }

    const now = new Date();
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
          note: "Cancelled when subscription ended.",
        },
      });

      return tx.customerSubscription.update({
        where: { id },
        data: {
          status: SubscriptionStatus.CANCELLED,
          cancelledAt: now,
          cancellationReason: reason ?? "Cancelled by customer",
          autoRenew: false,
        },
        include: subscriptionInclude,
      });
    });

    res.json({
      message: `Subscription ${updated.subscriptionNumber} has been cancelled.`,
      subscription: updated,
    });
  })
);

// PATCH /api/subscriptions/:id/schedule — update recurring delivery days, slot, or address
router.patch(
  "/:id/schedule",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const userId = req.auth!.userId;
    const body = updateScheduleSchema.parse(req.body ?? {});

    const existing = await prisma.customerSubscription.findUnique({
      where: { id },
      include: { package: true },
    });

    if (!existing) {
      throw new AppError("Subscription not found.", 404);
    }
    if (existing.userId !== userId) {
      throw new AppError("Forbidden: you can only manage your own subscriptions.", 403);
    }
    if (existing.status === SubscriptionStatus.CANCELLED) {
      throw new AppError("Cancelled subscriptions cannot modify recurring schedules.", 409);
    }

    const configRecord = await prisma.deliveryConfig.findUnique({ where: { id: "default" } });
    const deliveryConfig = normalizeDeliveryConfig(configRecord);

    const deliveryDays = normalizeAndValidateDeliveryDays(
      body.deliveryDays,
      deliveryConfig.operatingDays
    );

    const activeSlots = deliveryConfig.deliverySlots.filter((s) => s.isActive && !s.sameDayOnly);
    const matchedSlot =
      activeSlots.find((s) => s.id === body.deliverySlot) ??
      deliveryConfig.deliverySlots.find((s) => s.isActive && s.id === body.deliverySlot);
    if (!matchedSlot) {
      throw new AppError("Selected delivery time slot is invalid or unavailable.", 400);
    }

    if (body.preferredPaymentMethod) {
      assertManualRenewalBillingPolicy({
        paymentMethod: body.preferredPaymentMethod,
        autoRenewRequested: false,
        mandateAuthorized: false,
      });
    }

    const fulfillmentType =
      body.fulfillmentType ?? (existing.fulfillmentType as "DELIVERY" | "PICKUP");
    let addressId = existing.addressId;
    let addressSnapshot: unknown = existing.addressSnapshot;
    let pickupAddressSnapshot = existing.pickupAddressSnapshot;

    if (fulfillmentType === "DELIVERY") {
      const targetAddrId = body.addressId !== undefined ? body.addressId : existing.addressId;
      if (!targetAddrId) {
        throw new AppError("Select a delivery address for home delivery.", 400);
      }
      const addr = await prisma.address.findUnique({ where: { id: targetAddrId } });
      if (!addr || addr.userId !== userId) {
        throw new AppError("Selected delivery address was not found.", 404);
      }
      const check = isAddressEligibleForDelivery(addr, deliveryConfig);
      if (!check.eligible) {
        throw new AppError(check.reason ?? "Selected address is outside delivery zone.", 400);
      }
      addressId = addr.id;
      addressSnapshot = {
        id: addr.id,
        label: addr.label,
        recipientName: addr.recipientName,
        contactPhone: addr.contactPhone,
        addressLine1: addr.addressLine1,
        addressLine2: addr.addressLine2,
        landmark: addr.landmark,
        city: addr.city,
        state: addr.state,
        pincode: addr.pincode,
      };
      pickupAddressSnapshot = null;
    } else {
      addressId = null;
      addressSnapshot = null;
      pickupAddressSnapshot = deliveryConfig.pickupAddress;
    }

    const now = new Date();
    const slotLabel = `${matchedSlot.label} (${matchedSlot.windowText})`;
    const remainingDays = Math.max(
      1,
      Math.ceil((existing.nextRenewalDate.getTime() - now.getTime()) / 86400000)
    );

    const newDeliveries =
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
          fulfillmentType,
          addressId,
          addressSnapshot: addressSnapshot as Prisma.InputJsonValue,
          pickupAddressSnapshot,
          deliveryDays,
          deliverySlot: matchedSlot.id,
          deliverySlotLabel: slotLabel,
          deliveryInstructions:
            body.deliveryInstructions !== undefined
              ? body.deliveryInstructions
              : existing.deliveryInstructions,
          preferredPaymentMethod: body.preferredPaymentMethod ?? existing.preferredPaymentMethod,
          deliveries: newDeliveries.length > 0 ? { create: newDeliveries } : undefined,
        },
        include: subscriptionInclude,
      });
    });

    res.json({
      message: "Recurring delivery schedule updated.",
      subscription: updated,
    });
  })
);

// PATCH /api/subscriptions/:id/deliveries/:deliveryId — skip or restore a single scheduled drop
router.patch(
  "/:id/deliveries/:deliveryId",
  asyncHandler(async (req, res) => {
    const subscriptionId = String(req.params.id ?? "").trim();
    const deliveryId = String(req.params.deliveryId ?? "").trim();
    const userId = req.auth!.userId;
    const body = updateDeliveryItemSchema.parse(req.body ?? {});

    const delivery = await prisma.subscriptionDelivery.findUnique({
      where: { id: deliveryId },
      include: { subscription: { select: { id: true, userId: true, status: true } } },
    });

    if (!delivery || delivery.subscriptionId !== subscriptionId) {
      throw new AppError("Scheduled delivery not found.", 404);
    }
    if (delivery.subscription.userId !== userId) {
      throw new AppError("Forbidden: you can only modify your own delivery schedule.", 403);
    }
    if (delivery.status === SubscriptionDeliveryStatus.DELIVERED) {
      throw new AppError("Delivered drops cannot be modified.", 409);
    }
    if (delivery.subscription.status === SubscriptionStatus.CANCELLED) {
      throw new AppError("Cannot update deliveries on a cancelled subscription.", 409);
    }

    const nextStatus =
      body.action === "SKIP"
        ? SubscriptionDeliveryStatus.SKIPPED
        : SubscriptionDeliveryStatus.SCHEDULED;

    await prisma.subscriptionDelivery.update({
      where: { id: deliveryId },
      data: {
        status: nextStatus,
        note:
          body.note ?? (body.action === "SKIP" ? "Skipped by customer." : "Restored by customer."),
        dayCode: getIstDayCode(delivery.scheduledDate),
      },
    });

    const refreshed = await prisma.customerSubscription.findUnique({
      where: { id: subscriptionId },
      include: subscriptionInclude,
    });

    res.json({
      message:
        body.action === "SKIP"
          ? "Upcoming delivery skipped."
          : "Skipped delivery restored to schedule.",
      subscription: refreshed,
    });
  })
);

// POST /api/subscriptions/:id/renew — customer explicitly confirms next renewal cycle (no unauthorized auto-charge)
router.post(
  "/:id/renew",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const userId = req.auth!.userId;
    const body = renewSubscriptionSchema.parse(req.body ?? {});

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
    if (existing.userId !== userId) {
      throw new AppError("Forbidden: you can only renew your own subscriptions.", 403);
    }
    if (existing.status === SubscriptionStatus.CANCELLED) {
      throw new AppError(
        "Cancelled subscriptions cannot be renewed. Subscribe again to restart.",
        409
      );
    }

    const paymentMethod = body.paymentMethod ?? existing.preferredPaymentMethod;
    const billingPolicy = assertManualRenewalBillingPolicy({
      paymentMethod,
      autoRenewRequested: body.autoRenew,
      mandateAuthorized: false,
    });

    if (!body.confirmManualRenewal) {
      throw new AppError("Explicit customer renewal confirmation is required.", 400);
    }

    const now = new Date();
    const newPeriodStart =
      existing.nextRenewalDate > now ? existing.nextRenewalDate : addDays(now, 1);
    const newPeriodEnd = addDays(newPeriodStart, existing.package.durationDays);
    const nextCycleNumber = (existing.payments[0]?.cycleNumber ?? 1) + 1;

    const nextSchedule = buildCycleDeliverySchedule({
      startDate: newPeriodStart,
      durationDays: existing.package.durationDays,
      maxDeliveries: existing.package.deliveriesPerCycle,
      deliveryDays: existing.deliveryDays,
      slotId: existing.deliverySlot,
      slotLabel: existing.deliverySlotLabel,
    });

    const updated = await prisma.$transaction(async (tx) => {
      await tx.subscriptionPayment.create({
        data: {
          subscriptionId: id,
          userId,
          cycleNumber: nextCycleNumber,
          amount: existing.package.price,
          paymentMethod,
          paymentStatus: PaymentStatus.PENDING,
          billingMode: billingPolicy.billingMode,
          mandateAuthorized: false,
          billingPeriodStart: newPeriodStart,
          billingPeriodEnd: newPeriodEnd,
          dueDate: newPeriodStart,
          referenceNote: `Customer-confirmed manual renewal for cycle #${nextCycleNumber}.`,
        },
      });

      return tx.customerSubscription.update({
        where: { id },
        data: {
          status: SubscriptionStatus.ACTIVE,
          pausedAt: null,
          pricePerCycle: existing.package.price,
          durationDays: existing.package.durationDays,
          currentPeriodStart: newPeriodStart,
          nextRenewalDate: newPeriodEnd,
          preferredPaymentMethod: paymentMethod,
          deliveries: {
            create: nextSchedule,
          },
        },
        include: subscriptionInclude,
      });
    });

    res.json({
      message: `Cycle #${nextCycleNumber} confirmed for ${updated.subscriptionNumber} (Payable on delivery/pickup via ${paymentMethod.replace(/_/g, " ")}).`,
      subscription: updated,
    });
  })
);

export default router;
