import crypto from "node:crypto";
import { OrderStatus, PaymentMethod, PaymentStatus, Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { checkoutPayloadSchema, validateCheckoutSubmission } from "../lib/checkoutValidation.js";
import { validateAndEvaluateCoupon } from "../lib/coupons.js";
import { normalizeDeliveryConfig } from "../lib/deliverySettings.js";
import {
  debitLoyaltyPointsForOrder,
  reverseRedeemedLoyaltyPointsOnCancel,
  validateCheckoutPointsRedemption,
} from "../lib/loyalty.js";
import {
  dispatchAdminNewOrderNotification,
  dispatchPaymentNotification,
} from "../lib/notifications.js";
import {
  buildWhatsappOrderUrl,
  DELIVERY_PROGRESSION_STEPS,
  evaluateCancellationEligibility,
  PICKUP_PROGRESSION_STEPS,
  recordOrderStatusTransition,
} from "../lib/orderNotifications.js";
import { initializeOrderPayment } from "../lib/paymentGateway.js";
import { prisma } from "../lib/prisma.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";
import { buildConfigSignature, fetchReconciledCustomerCart, normalizeAddonIds } from "./cart.js";

const router = Router();
const MAX_CART_ITEM_QUANTITY = 20;

const listOrdersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(20).default(6),
  filter: z.enum(["ALL", "ACTIVE", "DELIVERED", "CANCELLED"]).default("ALL"),
});

const placeOrderBodySchema = z.object({
  useSavedDraft: z.boolean().optional().default(false),
  fulfillmentType: z.enum(["DELIVERY", "PICKUP"]).optional(),
  addressId: z.string().trim().min(1).nullable().optional(),
  deliveryDate: z.string().trim().optional(),
  deliverySlot: z.string().trim().optional(),
  deliveryInstructions: z.union([z.string(), z.null()]).optional(),
  couponCode: z.union([z.string(), z.null()]).optional(),
  couponCodes: z.array(z.string()).optional(),
  redeemPoints: z.coerce.number().int().min(0).optional(),
  paymentMethod: z.nativeEnum(PaymentMethod, {
    errorMap: () => ({ message: "Please select a valid payment method." }),
  }),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
});

const cancelOrderSchema = z.object({
  reason: z
    .string()
    .trim()
    .max(200, "Cancellation reason must be 200 characters or fewer.")
    .optional(),
});

const rateOrderSchema = z.object({
  rating: z.coerce
    .number()
    .int("Rating must be a whole number from 1 to 5.")
    .min(1, "Minimum rating is 1 star.")
    .max(5, "Maximum rating is 5 stars."),
  comment: z
    .union([
      z.string().trim().max(300, "Review comment must be 300 characters or fewer."),
      z.null(),
    ])
    .optional()
    .transform((v) => (v && v.trim().length > 0 ? v.trim() : null)),
});

export function generateOrderNumber(now = new Date()): string {
  const datePart = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(now)
    .replace(/-/g, "");
  const randomSuffix = crypto.randomInt(100000, 999999);
  return `AKV-${datePart}-${randomSuffix}`;
}

function enrichOrderForCustomer<
  T extends {
    orderNumber: string;
    status: OrderStatus;
    fulfillmentType: string;
    estimatedDeliveryText?: string | null;
    internalNotes?: string | null;
    review?: {
      id: string;
      rating: number;
      comment: string | null;
      createdAt: Date;
      updatedAt: Date;
    } | null;
    statusHistory?: Array<{
      id: string;
      status: OrderStatus;
      note: string | null;
      createdAt: Date;
    }>;
  },
>(order: T, config: ReturnType<typeof normalizeDeliveryConfig>) {
  const { internalNotes: _internalNotes, ...safeOrder } = order;
  void _internalNotes;
  const cancelCheck = evaluateCancellationEligibility(order.status, config);
  const progressionSteps =
    order.fulfillmentType === "PICKUP" ? PICKUP_PROGRESSION_STEPS : DELIVERY_PROGRESSION_STEPS;

  const isTerminal =
    order.status === OrderStatus.DELIVERED ||
    order.status === OrderStatus.CANCELLED ||
    order.status === OrderStatus.REJECTED;

  return {
    ...safeOrder,
    statusHistory: order.statusHistory ?? [],
    canCancel: cancelCheck.canCancel,
    cancellationPolicyMessage: cancelCheck.reason,
    estimatedDeliveryDisplay: isTerminal
      ? null
      : (order.estimatedDeliveryText ?? config.estimatedDeliveryMins),
    whatsappContactUrl: buildWhatsappOrderUrl(
      config.whatsappNumber,
      order.orderNumber,
      config.cafeName
    ),
    progressionSteps,
  };
}

// ============================================================================
// Customer Order Notifications (Placed before /:orderNumber route!)
// ============================================================================

// GET /api/orders/notifications — lists status notifications strictly for authenticated customer
router.get(
  "/notifications",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;

    const [notifications, unreadCount] = await Promise.all([
      prisma.customerNotification.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
      prisma.customerNotification.count({
        where: { userId, isRead: false },
      }),
    ]);

    res.json({ notifications, unreadCount });
  })
);

// PATCH /api/orders/notifications/read-all — marks all customer's notifications as read
router.patch(
  "/notifications/read-all",
  asyncHandler(async (req, res) => {
    await prisma.customerNotification.updateMany({
      where: { userId: req.auth!.userId, isRead: false },
      data: { isRead: true },
    });

    res.json({ message: "All notifications marked as read." });
  })
);

// PATCH /api/orders/notifications/:id/read — marks a single customer notification as read
router.patch(
  "/notifications/:id/read",
  asyncHandler(async (req, res) => {
    const notifId = String(req.params.id ?? "").trim();
    const existing = await prisma.customerNotification.findUnique({ where: { id: notifId } });

    if (!existing) {
      throw new AppError("Notification not found.", 404);
    }

    if (existing.userId !== req.auth!.userId) {
      throw new AppError("Forbidden: you can only manage your own notifications.", 403);
    }

    const updated = await prisma.customerNotification.update({
      where: { id: notifId },
      data: { isRead: true },
    });

    res.json({ notification: updated });
  })
);

// ============================================================================
// Customer Order History & Creation
// ============================================================================

// GET /api/orders — paginated order history strictly for the authenticated customer
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const { page, limit, filter } = listOrdersQuerySchema.parse(req.query);

    const statusWhere: Prisma.OrderWhereInput =
      filter === "ACTIVE"
        ? {
            status: {
              in: [
                OrderStatus.PLACED,
                OrderStatus.ACCEPTED,
                OrderStatus.PREPARING,
                OrderStatus.READY_FOR_DELIVERY,
                OrderStatus.OUT_FOR_DELIVERY,
              ],
            },
          }
        : filter === "DELIVERED"
          ? { status: OrderStatus.DELIVERED }
          : filter === "CANCELLED"
            ? { status: { in: [OrderStatus.CANCELLED, OrderStatus.REJECTED] } }
            : {};

    const where: Prisma.OrderWhereInput = {
      userId,
      ...statusWhere,
    };

    const [totalItems, orders, configRecord, unreadNotifications] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.findMany({
        where,
        orderBy: { placedAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          items: true,
          statusHistory: {
            orderBy: { createdAt: "asc" },
          },
        },
      }),
      prisma.deliveryConfig.findUnique({ where: { id: "default" } }),
      prisma.customerNotification.count({
        where: { userId, isRead: false },
      }),
    ]);

    const config = normalizeDeliveryConfig(configRecord);
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));

    const reviewMap = new Map<
      string,
      { id: string; rating: number; comment: string | null; createdAt: Date; updatedAt: Date }
    >();
    const partialPrisma = prisma as Partial<typeof prisma>;
    if (orders.length > 0 && typeof partialPrisma.orderReview?.findMany === "function") {
      const reviews = await partialPrisma.orderReview
        .findMany({
          where: { orderId: { in: orders.map((o) => o.id) } },
          select: {
            id: true,
            orderId: true,
            rating: true,
            comment: true,
            createdAt: true,
            updatedAt: true,
          },
        })
        .catch(() => []);
      for (const r of reviews) {
        reviewMap.set(r.orderId, {
          id: r.id,
          rating: r.rating,
          comment: r.comment,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        });
      }
    }

    res.json({
      items: orders.map((order) =>
        enrichOrderForCustomer({ ...order, review: reviewMap.get(order.id) ?? null }, config)
      ),
      pagination: {
        page,
        limit,
        totalItems,
        totalPages,
      },
      unreadNotifications,
      policy: {
        allowOrderCancellation: config.allowOrderCancellation,
        cancellableStatuses: config.cancellableStatuses,
        whatsappNumber: config.whatsappNumber,
      },
    });
  })
);

// POST /api/orders — converts validated checkout details into a persisted Order transactionally
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const body = placeOrderBodySchema.parse(req.body ?? {});

    const headerKey = req.header("idempotency-key")?.trim();
    const idempotencyKey =
      body.idempotencyKey ?? (headerKey && headerKey.length >= 8 ? headerKey : undefined);

    if (idempotencyKey) {
      const existingOrder = await prisma.order.findUnique({
        where: {
          userId_idempotencyKey: {
            userId,
            idempotencyKey,
          },
        },
        include: {
          items: true,
          statusHistory: { orderBy: { createdAt: "asc" } },
        },
      });

      if (existingOrder) {
        const configRecord = await prisma.deliveryConfig.findUnique({ where: { id: "default" } });
        res.status(200).json({
          message: "Order already confirmed.",
          duplicatePrevented: true,
          order: enrichOrderForCustomer(existingOrder, normalizeDeliveryConfig(configRecord)),
        });
        return;
      }
    }

    let resolvedCheckoutPayload: Record<string, unknown>;
    let checkoutDraftId: string | null = null;

    if (body.useSavedDraft || (!body.deliveryDate && !body.deliverySlot)) {
      const draft = await prisma.checkoutSession.findUnique({ where: { userId } });
      if (!draft) {
        throw new AppError(
          "No validated checkout session found. Please complete delivery details first.",
          400
        );
      }
      checkoutDraftId = draft.id;
      resolvedCheckoutPayload = {
        fulfillmentType: body.fulfillmentType ?? draft.fulfillmentType,
        addressId: body.addressId !== undefined ? body.addressId : draft.addressId,
        deliveryDate: body.deliveryDate ?? draft.deliveryDate,
        deliverySlot: body.deliverySlot ?? draft.deliverySlot,
        deliveryInstructions:
          body.deliveryInstructions !== undefined
            ? body.deliveryInstructions
            : draft.deliveryInstructions,
        couponCode: body.couponCode !== undefined ? body.couponCode : (draft.couponCode ?? null),
        couponCodes: body.couponCodes,
        redeemPoints:
          body.redeemPoints !== undefined ? body.redeemPoints : (draft.loyaltyPointsRedeemed ?? 0),
      };
    } else {
      const existingDraft = await prisma.checkoutSession.findUnique({
        where: { userId },
        select: { id: true, couponCode: true, loyaltyPointsRedeemed: true },
      });
      checkoutDraftId = existingDraft?.id ?? null;
      resolvedCheckoutPayload = {
        fulfillmentType: body.fulfillmentType ?? "DELIVERY",
        addressId: body.addressId,
        deliveryDate: body.deliveryDate,
        deliverySlot: body.deliverySlot,
        deliveryInstructions: body.deliveryInstructions,
        couponCode:
          body.couponCode !== undefined ? body.couponCode : (existingDraft?.couponCode ?? null),
        couponCodes: body.couponCodes,
        redeemPoints:
          body.redeemPoints !== undefined
            ? body.redeemPoints
            : (existingDraft?.loyaltyPointsRedeemed ?? 0),
      };
    }

    const parsedCheckout = checkoutPayloadSchema.parse(resolvedCheckoutPayload);

    const [
      {
        cart,
        deliveryConfig,
        matchedDate,
        matchedSlot,
        validatedAddress,
        pricing,
        couponEvaluation,
        loyaltyRedemption,
      },
      user,
    ] = await Promise.all([
      validateCheckoutSubmission(userId, parsedCheckout),
      prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, fullName: true, email: true, phone: true },
      }),
    ]);

    if (!user) {
      throw new AppError("Customer account not found.", 404);
    }

    const orderNumber = generateOrderNumber();
    const paymentInit = await initializeOrderPayment({
      method: body.paymentMethod,
      amountInr: pricing.payableTotal,
      orderNumber,
      userId,
    });

    const addressSnapshot = validatedAddress
      ? {
          id: validatedAddress.id,
          label: validatedAddress.label,
          recipientName: validatedAddress.recipientName,
          contactPhone: validatedAddress.contactPhone,
          addressLine1: validatedAddress.addressLine1,
          addressLine2: validatedAddress.addressLine2,
          landmark: validatedAddress.landmark,
          city: validatedAddress.city,
          state: validatedAddress.state,
          pincode: validatedAddress.pincode,
        }
      : null;

    const pickupAddressSnapshot =
      parsedCheckout.fulfillmentType === "PICKUP" ? deliveryConfig.pickupAddress : null;

    const estimatedDeliveryText =
      matchedSlot.sameDayOnly && parsedCheckout.fulfillmentType === "DELIVERY"
        ? `${deliveryConfig.estimatedDeliveryMins} (${matchedDate.label})`
        : `${matchedDate.label} · ${matchedSlot.windowText}`;

    let createdOrder;
    try {
      createdOrder = await prisma.$transaction(async (tx) => {
        let txCouponEval = couponEvaluation;
        if (txCouponEval) {
          // Re-validate atomically inside transaction to enforce limits & prevent race stacking
          txCouponEval = await validateAndEvaluateCoupon({
            db: tx,
            userId,
            rawCouponCode: txCouponEval.couponCode,
            cartItems: cart.items,
            cartSubtotal: cart.subtotal,
          });

          const couponRecord = await tx.coupon.findUnique({
            where: { id: txCouponEval.couponId },
            select: { id: true, usageLimit: true },
          });

          if (!couponRecord) {
            throw new AppError("Applied coupon is no longer available.", 409);
          }

          if (couponRecord.usageLimit !== null) {
            const incremented = await tx.coupon.updateMany({
              where: {
                id: couponRecord.id,
                isActive: true,
                usageCount: { lt: couponRecord.usageLimit },
              },
              data: {
                usageCount: { increment: 1 },
              },
            });
            if (incremented.count === 0) {
              throw new AppError(
                `Coupon "${txCouponEval.couponCode}" has just reached its maximum redemption limit.`,
                409
              );
            }
          } else {
            await tx.coupon.update({
              where: { id: couponRecord.id },
              data: {
                usageCount: { increment: 1 },
              },
            });
          }
        }

        const effectiveCouponDiscount = txCouponEval?.discountAmount ?? 0;
        const effectiveNetAfterCoupon = Math.max(0, pricing.subtotal - effectiveCouponDiscount);
        const hasTxLoyaltyModel =
          typeof (tx as Partial<typeof tx>).loyaltyAccount?.findUnique === "function";

        let effectiveRedeemPoints = 0;
        let effectiveLoyaltyDiscount = 0;
        if (loyaltyRedemption.redeemPoints > 0 && hasTxLoyaltyModel) {
          const validTxRedemption = await validateCheckoutPointsRedemption({
            db: tx,
            userId,
            requestedPoints: loyaltyRedemption.redeemPoints,
            netSubtotalAfterCoupon: effectiveNetAfterCoupon,
          });
          effectiveRedeemPoints = validTxRedemption.redeemPoints;
          effectiveLoyaltyDiscount = validTxRedemption.loyaltyDiscount;
        }

        const effectivePayableTotal =
          Math.max(0, effectiveNetAfterCoupon - effectiveLoyaltyDiscount) + pricing.deliveryFee;

        const order = await tx.order.create({
          data: {
            orderNumber,
            userId,
            idempotencyKey: idempotencyKey ?? null,
            status: OrderStatus.PLACED,
            fulfillmentType: parsedCheckout.fulfillmentType,
            deliveryDate: matchedDate.date,
            deliverySlot: matchedSlot.id,
            deliverySlotLabel: `${matchedSlot.label} (${matchedSlot.windowText})`,
            deliveryInstructions: parsedCheckout.deliveryInstructions,
            estimatedDeliveryText,
            customerName: user.fullName,
            customerEmail: user.email,
            customerPhone: user.phone ?? validatedAddress?.contactPhone ?? null,
            deliveryAddressSnapshot: addressSnapshot as Prisma.InputJsonValue,
            pickupAddressSnapshot,
            originalSubtotal: pricing.originalSubtotal,
            discountSavings: pricing.totalSavings,
            subtotal: pricing.subtotal,
            couponId: txCouponEval?.couponId ?? null,
            couponCode: txCouponEval?.couponCode ?? null,
            couponDiscount: effectiveCouponDiscount,
            loyaltyPointsRedeemed: effectiveRedeemPoints,
            loyaltyDiscount: effectiveLoyaltyDiscount,
            deliveryFee: pricing.deliveryFee,
            totalAmount: effectivePayableTotal,
            paymentMethod: paymentInit.paymentMethod,
            paymentStatus: paymentInit.paymentStatus,
            paymentProvider: paymentInit.paymentProvider,
            gatewayOrderId: paymentInit.gatewayOrderId,
            checkoutDraftId,
            items: {
              create: cart.items
                .filter((item) => item.isAvailable)
                .map((item) => ({
                  productId: item.productId || null,
                  productName: item.productName,
                  productSlug: item.productSlug,
                  imageUrl: item.imageUrl,
                  dietType: item.dietType,
                  variantId: item.variantId,
                  variantLabel: item.variantLabel,
                  addonsSnapshot: item.addons.map((a) => ({
                    id: a.id,
                    name: a.name,
                    price: a.price,
                    dietType: a.dietType,
                  })) as unknown as Prisma.InputJsonValue,
                  quantity: item.quantity,
                  unitOriginalPrice: item.unitOriginalPrice,
                  unitPrice: item.unitPrice,
                  lineTotal: item.lineTotal,
                })),
            },
          },
          include: {
            items: true,
          },
        });

        if (txCouponEval) {
          await tx.couponUsage.create({
            data: {
              couponId: txCouponEval.couponId,
              userId,
              orderId: order.id,
              orderNumber: order.orderNumber,
              discountAmount: effectiveCouponDiscount,
            },
          });
        }

        if (effectiveRedeemPoints > 0 && hasTxLoyaltyModel) {
          await debitLoyaltyPointsForOrder({
            tx,
            userId,
            orderId: order.id,
            orderNumber: order.orderNumber,
            redeemPoints: effectiveRedeemPoints,
            loyaltyDiscount: effectiveLoyaltyDiscount,
          });
        }

        await recordOrderStatusTransition(tx, {
          orderId: order.id,
          orderNumber: order.orderNumber,
          userId,
          status: OrderStatus.PLACED,
          fulfillmentType: order.fulfillmentType,
          customerPhone: order.customerPhone,
          note: "Order received by Akshav Healthy Cafe kitchen.",
        });

        await dispatchAdminNewOrderNotification(tx, {
          orderId: order.id,
          orderNumber: order.orderNumber,
          customerName: order.customerName,
          totalAmount: order.totalAmount,
          fulfillmentType: order.fulfillmentType,
          paymentMethod: order.paymentMethod,
        });

        if (
          paymentInit.paymentStatus === PaymentStatus.PAID ||
          paymentInit.paymentStatus === PaymentStatus.AUTHORIZED
        ) {
          await dispatchPaymentNotification(tx, {
            userId,
            customerPhone: order.customerPhone,
            orderId: order.id,
            orderNumber: order.orderNumber,
            amountInr: order.totalAmount,
            paymentMethod: order.paymentMethod,
            paymentStatus: paymentInit.paymentStatus,
          });
        }

        // Clear cart and checkout draft ONLY after Order + OrderItems succeed inside transaction
        await tx.cartItem.deleteMany({
          where: { cart: { userId } },
        });

        await tx.checkoutSession.deleteMany({
          where: { userId },
        });

        return order;
      });
    } catch (err) {
      if (
        idempotencyKey &&
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        const racedOrder = await prisma.order.findUnique({
          where: {
            userId_idempotencyKey: {
              userId,
              idempotencyKey,
            },
          },
          include: {
            items: true,
            statusHistory: { orderBy: { createdAt: "asc" } },
          },
        });
        if (racedOrder) {
          res.status(200).json({
            message: "Order already confirmed.",
            duplicatePrevented: true,
            order: enrichOrderForCustomer(racedOrder, deliveryConfig),
          });
          return;
        }
      }
      throw err;
    }

    const hydrated = await prisma.order.findUnique({
      where: { id: createdOrder.id },
      include: {
        items: true,
        statusHistory: { orderBy: { createdAt: "asc" } },
      },
    });

    res.status(201).json({
      message: "Order placed successfully.",
      paymentInstructions: paymentInit.instructions,
      order: enrichOrderForCustomer(hydrated ?? createdOrder, deliveryConfig),
    });
  })
);

// GET /api/orders/:orderNumber — fetches single order tracking details strictly for owning customer
router.get(
  "/:orderNumber",
  asyncHandler(async (req, res) => {
    const orderNumber = String(req.params.orderNumber ?? "").trim();
    if (!orderNumber) {
      throw new AppError("Order number is required.", 400);
    }

    const [order, configRecord] = await Promise.all([
      prisma.order.findUnique({
        where: { orderNumber },
        include: {
          items: true,
          statusHistory: {
            orderBy: { createdAt: "asc" },
          },
        },
      }),
      prisma.deliveryConfig.findUnique({ where: { id: "default" } }),
    ]);

    if (!order) {
      throw new AppError("Order not found.", 404);
    }

    if (order.userId !== req.auth!.userId) {
      throw new AppError("Forbidden: you can only access your own orders.", 403);
    }

    const config = normalizeDeliveryConfig(configRecord);
    const partialPrisma = prisma as Partial<typeof prisma>;
    const review =
      typeof partialPrisma.orderReview?.findUnique === "function"
        ? await partialPrisma.orderReview
            .findUnique({
              where: { orderId: order.id },
              select: { id: true, rating: true, comment: true, createdAt: true, updatedAt: true },
            })
            .catch(() => null)
        : null;

    res.json({
      order: enrichOrderForCustomer({ ...order, review }, config),
    });
  })
);

// POST /api/orders/:orderNumber/cancel — cancels an order strictly according to configured policy
router.post(
  "/:orderNumber/cancel",
  asyncHandler(async (req, res) => {
    const orderNumber = String(req.params.orderNumber ?? "").trim();
    const { reason } = cancelOrderSchema.parse(req.body ?? {});

    const [order, configRecord] = await Promise.all([
      prisma.order.findUnique({
        where: { orderNumber },
        include: { items: true },
      }),
      prisma.deliveryConfig.findUnique({ where: { id: "default" } }),
    ]);

    if (!order) {
      throw new AppError("Order not found.", 404);
    }

    if (order.userId !== req.auth!.userId) {
      throw new AppError("Forbidden: you can only cancel your own orders.", 403);
    }

    const config = normalizeDeliveryConfig(configRecord);
    const eligibility = evaluateCancellationEligibility(order.status, config);
    if (!eligibility.canCancel) {
      throw new AppError(eligibility.reason, 409);
    }

    const cancellationNote = reason || "Cancelled by customer.";

    const updatedOrder = await prisma.$transaction(async (tx) => {
      const updated = await tx.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.CANCELLED,
          cancellationReason: cancellationNote,
          cancelledAt: new Date(),
        },
        include: {
          items: true,
        },
      });

      await recordOrderStatusTransition(tx, {
        orderId: order.id,
        orderNumber: order.orderNumber,
        userId: req.auth!.userId,
        status: OrderStatus.CANCELLED,
        fulfillmentType: order.fulfillmentType,
        customerPhone: order.customerPhone,
        note: cancellationNote,
      });

      if (typeof (tx as Partial<typeof tx>).loyaltyAccount?.findUnique === "function") {
        await reverseRedeemedLoyaltyPointsOnCancel({
          tx,
          orderId: order.id,
          reason: cancellationNote,
        });
      }

      return tx.order.findUnique({
        where: { id: updated.id },
        include: {
          items: true,
          statusHistory: { orderBy: { createdAt: "asc" } },
        },
      });
    });

    res.json({
      message: `Order ${order.orderNumber} has been cancelled.`,
      order: enrichOrderForCustomer(updatedOrder!, config),
    });
  })
);

// POST /api/orders/:orderNumber/request-cancellation — submits a cancellation request for kitchen review
router.post(
  "/:orderNumber/request-cancellation",
  asyncHandler(async (req, res) => {
    const orderNumber = String(req.params.orderNumber ?? "").trim();
    const { reason } = cancelOrderSchema.parse(req.body ?? {});

    if (!reason || reason.length < 4) {
      throw new AppError(
        "Please provide a short reason (at least 4 characters) for your cancellation request.",
        400
      );
    }

    const [order, configRecord] = await Promise.all([
      prisma.order.findUnique({ where: { orderNumber } }),
      prisma.deliveryConfig.findUnique({ where: { id: "default" } }),
    ]);

    if (!order) {
      throw new AppError("Order not found.", 404);
    }

    if (order.userId !== req.auth!.userId) {
      throw new AppError("Forbidden: you can only manage your own orders.", 403);
    }

    if (
      order.status === OrderStatus.DELIVERED ||
      order.status === OrderStatus.CANCELLED ||
      order.status === OrderStatus.REJECTED
    ) {
      throw new AppError(`Cannot request cancellation for ${order.status} orders.`, 409);
    }

    if (order.cancellationRequestStatus === "PENDING") {
      throw new AppError("A cancellation request is already pending kitchen review.", 409);
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: order.id },
        data: {
          cancellationRequestStatus: "PENDING",
          cancellationRequestReason: reason,
          cancellationRequestedAt: new Date(),
          cancellationResolvedNote: null,
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          status: order.status,
          note: `Customer requested cancellation: ${reason}`,
        },
      });

      return tx.order.findUnique({
        where: { id: order.id },
        include: {
          items: true,
          statusHistory: { orderBy: { createdAt: "asc" } },
        },
      });
    });

    const config = normalizeDeliveryConfig(configRecord);
    res.json({
      message: `Cancellation request submitted for ${order.orderNumber}. Our kitchen team will review it shortly.`,
      order: enrichOrderForCustomer(updated!, config),
    });
  })
);

// POST /api/orders/:orderNumber/reorder — re-validates items against live menu & adds available ones to cart
router.post(
  "/:orderNumber/reorder",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const orderNumber = String(req.params.orderNumber ?? "").trim();

    const order = await prisma.order.findUnique({
      where: { orderNumber },
      include: { items: true },
    });

    if (!order) {
      throw new AppError("Order not found.", 404);
    }

    if (order.userId !== userId) {
      throw new AppError("Forbidden: you can only reorder your own past orders.", 403);
    }

    const productIds = Array.from(
      new Set(order.items.map((i) => i.productId).filter((id): id is string => Boolean(id)))
    );

    const liveProducts = await prisma.product.findMany({
      where: { id: { in: productIds } },
      include: {
        category: { select: { isActive: true } },
        variants: true,
        addons: true,
      },
    });
    const productMap = new Map(liveProducts.map((p) => [p.id, p]));

    const cart = await prisma.cart.upsert({
      where: { userId },
      update: {},
      create: { userId },
    });

    let addedCount = 0;
    const skippedItems: Array<{ productName: string; reason: string }> = [];

    for (const pastItem of order.items) {
      const liveProduct = pastItem.productId ? productMap.get(pastItem.productId) : undefined;
      if (
        !liveProduct ||
        !liveProduct.isActive ||
        !liveProduct.category.isActive ||
        !liveProduct.isAvailable
      ) {
        skippedItems.push({
          productName: pastItem.productName,
          reason: "Dish is currently unavailable.",
        });
        continue;
      }

      let selectedVariant: (typeof liveProduct.variants)[number] | null = null;
      if (pastItem.variantId) {
        selectedVariant = liveProduct.variants.find((v) => v.id === pastItem.variantId) ?? null;
        if (!selectedVariant || !selectedVariant.isAvailable) {
          skippedItems.push({
            productName: pastItem.productName,
            reason: `Portion "${pastItem.variantLabel ?? "selected"}" is currently unavailable.`,
          });
          continue;
        }
      } else if (liveProduct.variants.length > 0) {
        selectedVariant =
          liveProduct.variants.find((v) => v.isDefault && v.isAvailable) ??
          liveProduct.variants.find((v) => v.isAvailable) ??
          null;
        if (!selectedVariant) {
          skippedItems.push({
            productName: pastItem.productName,
            reason: "No portion options are currently available.",
          });
          continue;
        }
      }

      const pastAddons = Array.isArray(pastItem.addonsSnapshot)
        ? (pastItem.addonsSnapshot as Array<{ id?: string }>)
        : [];
      const pastAddonIds = pastAddons
        .map((a) => (typeof a?.id === "string" ? a.id : ""))
        .filter(Boolean);

      const resolvedAddons = pastAddonIds
        .map((id) => liveProduct.addons.find((a) => a.id === id))
        .filter((a): a is NonNullable<typeof a> => Boolean(a && a.isAvailable));

      const sortedAddonIds = normalizeAddonIds(resolvedAddons.map((a) => a.id));
      const configSignature = buildConfigSignature(selectedVariant?.id ?? null, sortedAddonIds);

      const variantPrice = selectedVariant
        ? (selectedVariant.discountedPrice ?? selectedVariant.price)
        : (liveProduct.discountedPrice ?? liveProduct.basePrice);
      const addonsTotal = resolvedAddons.reduce((sum, a) => sum + a.price, 0);
      const liveUnitPrice = variantPrice + addonsTotal;

      const existingCartItem = await prisma.cartItem.findUnique({
        where: {
          cartId_productId_configSignature: {
            cartId: cart.id,
            productId: liveProduct.id,
            configSignature,
          },
        },
      });

      if (existingCartItem) {
        await prisma.cartItem.update({
          where: { id: existingCartItem.id },
          data: {
            quantity: Math.min(
              MAX_CART_ITEM_QUANTITY,
              existingCartItem.quantity + pastItem.quantity
            ),
            snapshotUnitPrice: liveUnitPrice,
          },
        });
      } else {
        await prisma.cartItem.create({
          data: {
            cartId: cart.id,
            productId: liveProduct.id,
            variantId: selectedVariant?.id ?? null,
            addonIds: sortedAddonIds,
            configSignature,
            quantity: Math.min(MAX_CART_ITEM_QUANTITY, pastItem.quantity),
            snapshotUnitPrice: liveUnitPrice,
          },
        });
      }

      addedCount += 1;
    }

    if (addedCount === 0) {
      throw new AppError(
        "None of the items from this order are currently available for reorder.",
        409
      );
    }

    const updatedCart = await fetchReconciledCustomerCart(userId);
    res.json({
      message:
        skippedItems.length > 0
          ? `${addedCount} item(s) added to cart; ${skippedItems.length} unavailable item(s) skipped.`
          : `All ${addedCount} item(s) from order ${order.orderNumber} added to cart.`,
      addedCount,
      skippedCount: skippedItems.length,
      skippedItems,
      cart: updatedCart,
    });
  })
);

// POST /api/orders/:orderNumber/rating — post-delivery 1-tap customer rating & optional feedback
router.post(
  "/:orderNumber/rating",
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const orderNumber = String(req.params.orderNumber ?? "").trim();
    const { rating, comment } = rateOrderSchema.parse(req.body ?? {});

    const order = await prisma.order.findUnique({
      where: { orderNumber },
      select: { id: true, userId: true, status: true, orderNumber: true },
    });

    if (!order) {
      throw new AppError("Order not found.", 404);
    }

    if (order.userId !== userId) {
      throw new AppError("Forbidden: you can only rate your own orders.", 403);
    }

    if (order.status !== OrderStatus.DELIVERED) {
      throw new AppError("You can rate an order once it has been delivered.", 409);
    }

    const review = await prisma.orderReview.upsert({
      where: { orderId: order.id },
      update: {
        rating,
        ...(comment !== undefined ? { comment } : {}),
      },
      create: {
        orderId: order.id,
        userId,
        rating,
        comment: comment ?? null,
      },
      select: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    res.json({
      message: `Thanks for rating order ${order.orderNumber} (${rating}★)!`,
      review,
    });
  })
);

export default router;
