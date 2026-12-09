import crypto from "node:crypto";
import {
  DietType,
  OrderStatus,
  PartyOrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
} from "@prisma/client";
import { normalizeDeliveryConfig } from "./deliverySettings.js";
import { recordOrderStatusTransition } from "./orderNotifications.js";
import { initializeOrderPayment } from "./paymentGateway.js";
import { AppError } from "../middleware/errorHandler.js";

export const MIN_PARTY_GUESTS = 10;
export const MAX_PARTY_GUESTS = 50;
export const MAX_PARTY_ADVANCE_DAYS = 90;

export function generatePartyRequestNumber(now = new Date()): string {
  const datePart = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(now)
    .replace(/-/g, "");
  const suffix = crypto.randomInt(100000, 999999);
  return `PTY-${datePart}-${suffix}`;
}

export function generateConvertedOrderNumber(now = new Date()): string {
  const datePart = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(now)
    .replace(/-/g, "");
  const suffix = crypto.randomInt(100000, 999999);
  return `AKV-${datePart}-${suffix}`;
}

export function validateAdvanceEventDate(eventDateStr: string, now = new Date()): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDateStr)) {
    throw new AppError("Invalid event date format. Expected YYYY-MM-DD.", 400);
  }

  const todayIst = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

  if (eventDateStr <= todayIst) {
    throw new AppError(
      "Party and bulk orders require advance booking (please select tomorrow or a future date).",
      400
    );
  }

  const maxDate = new Date(now.getTime() + MAX_PARTY_ADVANCE_DAYS * 24 * 60 * 60 * 1000);
  const maxDateIst = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(maxDate);

  if (eventDateStr > maxDateIst) {
    throw new AppError(
      `Advance party booking is open up to ${MAX_PARTY_ADVANCE_DAYS} days ahead.`,
      400
    );
  }
}

export interface RequestedPartyItemInput {
  productId: string;
  variantId?: string | null;
  quantity: number;
}

export interface CatalogProductForParty {
  id: string;
  name: string;
  slug: string;
  imageUrl: string;
  dietType: DietType;
  basePrice: number;
  discountedPrice: number | null;
  isActive: boolean;
  isAvailable: boolean;
  variants: Array<{
    id: string;
    label: string;
    price: number;
    discountedPrice: number | null;
    isAvailable: boolean;
  }>;
}

export interface ResolvedPartyItem {
  productId: string;
  productName: string;
  productSlug: string;
  imageUrl: string;
  dietType: DietType;
  variantId: string | null;
  variantLabel: string | null;
  quantity: number;
  indicativeUnitPrice: number;
  indicativeLineTotal: number;
}

export const PARTY_PIZZA_RATE_BY_SLUG: Record<
  string,
  { regularPrice: number; partyPrice: number }
> = {
  "farmhouse-healthy-pizza": { regularPrice: 219, partyPrice: 199 },
  "paneer-onion-healthy-pizza": { regularPrice: 259, partyPrice: 239 },
};

export function applyPartyCatalogPricing<T extends CatalogProductForParty>(products: T[]): T[] {
  return products.map((product) => {
    const rule = PARTY_PIZZA_RATE_BY_SLUG[product.slug];
    if (!rule || product.basePrice !== rule.regularPrice || product.discountedPrice !== null) {
      return product;
    }

    return {
      ...product,
      discountedPrice: rule.partyPrice,
      variants: product.variants.map((variant) =>
        variant.price === rule.regularPrice && variant.discountedPrice === null
          ? { ...variant, discountedPrice: rule.partyPrice }
          : variant
      ),
    };
  });
}

export function calculateIndicativePartyPricing(params: {
  requestedItems: RequestedPartyItemInput[];
  products: CatalogProductForParty[];
  guestCount: number;
}): {
  items: ResolvedPartyItem[];
  indicativeSubtotal: number;
  indicativeTotal: number;
  perGuestEstimate: number;
} {
  const { requestedItems, guestCount } = params;
  const products = applyPartyCatalogPricing(params.products);
  const productMap = new Map(products.map((p) => [p.id, p]));

  const resolved: ResolvedPartyItem[] = [];
  let indicativeSubtotal = 0;

  for (const entry of requestedItems) {
    const product = productMap.get(entry.productId);
    if (!product || !product.isActive || !product.isAvailable) {
      throw new AppError(
        "One or more selected dishes are currently unavailable for party booking.",
        400
      );
    }

    let variantId: string | null = null;
    let variantLabel: string | null = null;
    let unitPrice = product.discountedPrice ?? product.basePrice;

    if (entry.variantId) {
      const matchedVariant = product.variants.find((v) => v.id === entry.variantId);
      if (!matchedVariant || !matchedVariant.isAvailable) {
        throw new AppError(`Selected portion for "${product.name}" is unavailable.`, 400);
      }
      variantId = matchedVariant.id;
      variantLabel = matchedVariant.label;
      unitPrice = matchedVariant.discountedPrice ?? matchedVariant.price;
    } else if (product.variants.length > 0) {
      const fallbackVariant = product.variants.find((v) => v.isAvailable) ?? product.variants[0]!;
      variantId = fallbackVariant.id;
      variantLabel = fallbackVariant.label;
      unitPrice = fallbackVariant.discountedPrice ?? fallbackVariant.price;
    }

    const lineTotal = unitPrice * entry.quantity;
    indicativeSubtotal += lineTotal;

    resolved.push({
      productId: product.id,
      productName: product.name,
      productSlug: product.slug,
      imageUrl: product.imageUrl,
      dietType: product.dietType,
      variantId,
      variantLabel,
      quantity: entry.quantity,
      indicativeUnitPrice: unitPrice,
      indicativeLineTotal: lineTotal,
    });
  }

  return {
    items: resolved,
    indicativeSubtotal,
    indicativeTotal: indicativeSubtotal,
    perGuestEstimate: Math.round(indicativeSubtotal / Math.max(1, guestCount)),
  };
}

/**
 * Converts an owner-approved PartyOrderRequest into a real regular Order.
 * Explicitly blocks conversion if owner confirmation (APPROVED) has not occurred.
 */
export async function convertApprovedPartyOrderToRegularOrder(params: {
  tx: Prisma.TransactionClient;
  partyOrderId: string;
  paymentMethod?: PaymentMethod;
  deliveryConfigRecord: Parameters<typeof normalizeDeliveryConfig>[0];
}) {
  const {
    tx,
    partyOrderId,
    paymentMethod = PaymentMethod.UPI_ON_DELIVERY,
    deliveryConfigRecord,
  } = params;

  const partyRequest = await tx.partyOrderRequest.findUnique({
    where: { id: partyOrderId },
    include: { items: true },
  });

  if (!partyRequest) {
    throw new AppError("Party order request not found.", 404);
  }

  if (partyRequest.convertedOrderId) {
    throw new AppError(
      `Party order ${partyRequest.requestNumber} has already been converted to order ${partyRequest.convertedOrderNumber ?? ""}.`,
      409
    );
  }

  if (partyRequest.status !== PartyOrderStatus.APPROVED) {
    throw new AppError(
      `Only APPROVED party order requests can be converted into regular orders (current status: ${partyRequest.status}).`,
      409
    );
  }

  let customerUserId = partyRequest.userId;
  if (!customerUserId) {
    const matchedUser = await tx.user.findUnique({
      where: { email: partyRequest.customerEmail.toLowerCase() },
      select: { id: true },
    });
    customerUserId = matchedUser?.id ?? null;
  }

  if (!customerUserId) {
    throw new AppError(
      `No registered customer account found for ${partyRequest.customerEmail}. Customer must register or submit while signed in before converting to a regular order.`,
      409
    );
  }

  const deliveryConfig = normalizeDeliveryConfig(deliveryConfigRecord);
  const subtotal = partyRequest.customQuotedAmount ?? partyRequest.indicativeSubtotal;
  const deliveryFee = partyRequest.customDeliveryFee ?? 0;
  const totalAmount = Math.max(0, subtotal + deliveryFee);
  const savings = Math.max(0, partyRequest.indicativeSubtotal - subtotal);
  const orderNumber = generateConvertedOrderNumber();

  const paymentInit = await initializeOrderPayment({
    method: paymentMethod,
    amountInr: totalAmount,
    orderNumber,
    userId: customerUserId,
  });

  const slotLabel = partyRequest.eventTimeSlot
    ? `Party Event (${partyRequest.eventTimeSlot})`
    : "Scheduled Event Batch";

  const internalNotesParts = [
    `Converted from approved Party Order ${partyRequest.requestNumber} (${partyRequest.guestCount} guests).`,
    partyRequest.eventType ? `Event: ${partyRequest.eventType}.` : null,
    partyRequest.pricingNotes ? `Quote Note: ${partyRequest.pricingNotes}.` : null,
    partyRequest.specialRequirements
      ? `Special Requirements: ${partyRequest.specialRequirements}.`
      : null,
  ].filter(Boolean);

  const createdOrder = await tx.order.create({
    data: {
      orderNumber,
      userId: customerUserId,
      status: OrderStatus.ACCEPTED,
      fulfillmentType: partyRequest.fulfillmentType,
      deliveryDate: partyRequest.eventDate,
      deliverySlot: "PARTY_EVENT",
      deliverySlotLabel: slotLabel,
      deliveryInstructions: partyRequest.specialRequirements,
      estimatedDeliveryText: `${partyRequest.eventDate} · ${slotLabel}`,
      customerName: partyRequest.customerName,
      customerEmail: partyRequest.customerEmail,
      customerPhone: partyRequest.customerPhone,
      deliveryAddressSnapshot: partyRequest.deliveryAddressJson as Prisma.InputJsonValue,
      pickupAddressSnapshot:
        partyRequest.fulfillmentType === "PICKUP"
          ? (partyRequest.pickupAddressSnapshot ?? deliveryConfig.pickupAddress)
          : null,
      originalSubtotal: partyRequest.indicativeSubtotal,
      discountSavings: savings,
      subtotal,
      deliveryFee,
      totalAmount,
      paymentMethod: paymentInit.paymentMethod,
      paymentStatus: PaymentStatus.PENDING,
      paymentProvider: paymentInit.paymentProvider,
      gatewayOrderId: paymentInit.gatewayOrderId,
      internalNotes: internalNotesParts.join(" "),
      items: {
        create: partyRequest.items.map((item) => ({
          productId: item.productId,
          productName: item.productName,
          productSlug: item.productSlug,
          imageUrl: item.imageUrl,
          dietType: item.dietType,
          variantId: item.variantId,
          variantLabel: item.variantLabel,
          addonsSnapshot: [] as unknown as Prisma.InputJsonValue,
          quantity: item.quantity,
          unitOriginalPrice: item.indicativeUnitPrice,
          unitPrice: item.indicativeUnitPrice,
          lineTotal: item.indicativeLineTotal,
        })),
      },
    },
    include: {
      items: true,
    },
  });

  await recordOrderStatusTransition(tx, {
    orderId: createdOrder.id,
    orderNumber: createdOrder.orderNumber,
    userId: customerUserId,
    status: OrderStatus.ACCEPTED,
    note: `Party Order ${partyRequest.requestNumber} confirmed & scheduled (${partyRequest.guestCount} guests, Total ₹${totalAmount}).`,
  });

  const updatedPartyRequest = await tx.partyOrderRequest.update({
    where: { id: partyRequest.id },
    data: {
      status: PartyOrderStatus.CONVERTED,
      finalQuotedTotal: totalAmount,
      convertedOrderId: createdOrder.id,
      convertedOrderNumber: createdOrder.orderNumber,
      convertedAt: new Date(),
    },
    include: { items: true },
  });

  return {
    order: createdOrder,
    partyRequest: updatedPartyRequest,
  };
}
