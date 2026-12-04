import crypto from "node:crypto";
import { OrderStatus, PaymentMethod, Prisma, RoleCode } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { checkoutPayloadSchema, validateCheckoutSubmission } from "../lib/checkoutValidation.js";
import { initializeOrderPayment } from "../lib/paymentGateway.js";
import { prisma } from "../lib/prisma.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";

const router = Router();

const placeOrderBodySchema = z.object({
  useSavedDraft: z.boolean().optional().default(false),
  fulfillmentType: z.enum(["DELIVERY", "PICKUP"]).optional(),
  addressId: z.string().trim().min(1).nullable().optional(),
  deliveryDate: z.string().trim().optional(),
  deliverySlot: z.string().trim().optional(),
  deliveryInstructions: z.union([z.string(), z.null()]).optional(),
  paymentMethod: z.nativeEnum(PaymentMethod, {
    errorMap: () => ({ message: "Please select a valid payment method." }),
  }),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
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
        },
      });

      if (existingOrder) {
        res.status(200).json({
          message: "Order already confirmed.",
          duplicatePrevented: true,
          order: existingOrder,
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
      };
    } else {
      const existingDraft = await prisma.checkoutSession.findUnique({
        where: { userId },
        select: { id: true },
      });
      checkoutDraftId = existingDraft?.id ?? null;
      resolvedCheckoutPayload = {
        fulfillmentType: body.fulfillmentType ?? "DELIVERY",
        addressId: body.addressId,
        deliveryDate: body.deliveryDate,
        deliverySlot: body.deliverySlot,
        deliveryInstructions: body.deliveryInstructions,
      };
    }

    const parsedCheckout = checkoutPayloadSchema.parse(resolvedCheckoutPayload);

    const [{ cart, deliveryConfig, matchedDate, matchedSlot, validatedAddress, pricing }, user] =
      await Promise.all([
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

    let createdOrder;
    try {
      createdOrder = await prisma.$transaction(async (tx) => {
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
            customerName: user.fullName,
            customerEmail: user.email,
            customerPhone: user.phone ?? validatedAddress?.contactPhone ?? null,
            deliveryAddressSnapshot: addressSnapshot as Prisma.InputJsonValue,
            pickupAddressSnapshot,
            originalSubtotal: pricing.originalSubtotal,
            discountSavings: pricing.totalSavings,
            subtotal: pricing.subtotal,
            deliveryFee: pricing.deliveryFee,
            totalAmount: pricing.payableTotal,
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

        // Clear cart and checkout draft ONLY after Order + OrderItems succeed inside the transaction
        await tx.cartItem.deleteMany({
          where: { cart: { userId } },
        });

        await tx.checkoutSession.deleteMany({
          where: { userId },
        });

        return order;
      });
    } catch (err) {
      // Handle concurrent duplicate race cleanly on idempotencyKey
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
          include: { items: true },
        });
        if (racedOrder) {
          res.status(200).json({
            message: "Order already confirmed.",
            duplicatePrevented: true,
            order: racedOrder,
          });
          return;
        }
      }
      throw err;
    }

    res.status(201).json({
      message: "Order placed successfully.",
      paymentInstructions: paymentInit.instructions,
      order: createdOrder,
    });
  })
);

// GET /api/orders/:orderNumber — fetches confirmed order details for the owning customer (or admin)
router.get(
  "/:orderNumber",
  asyncHandler(async (req, res) => {
    const orderNumber = String(req.params.orderNumber ?? "").trim();
    if (!orderNumber) {
      throw new AppError("Order number is required.", 400);
    }

    const order = await prisma.order.findUnique({
      where: { orderNumber },
      include: {
        items: true,
      },
    });

    if (!order) {
      throw new AppError("Order not found.", 404);
    }

    if (order.userId !== req.auth!.userId && req.auth!.role !== RoleCode.ADMIN) {
      throw new AppError("Forbidden: you can only view your own order details.", 403);
    }

    res.json({ order });
  })
);

export default router;
