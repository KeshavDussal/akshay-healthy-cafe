import type { CheckoutAddress } from "./checkout";
import type { PaymentMethod } from "./order";
import type { DietType } from "./storefront";

export type PartyOrderStatus =
  "PENDING_REVIEW" | "QUOTED" | "APPROVED" | "CONVERTED" | "REJECTED" | "CANCELLED";

export interface PartyCatalogProductVariant {
  id: string;
  label: string;
  price: number;
  discountedPrice: number | null;
  isAvailable: boolean;
}

export interface PartyCatalogProduct {
  id: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  dietType: DietType;
  basePrice: number;
  discountedPrice: number | null;
  category: {
    id: string;
    name: string;
    slug: string;
  };
  variants: PartyCatalogProductVariant[];
}

export interface PartyCatalogResponse {
  products: PartyCatalogProduct[];
  deliveryConfig: {
    isDeliveryEnabled: boolean;
    isPickupEnabled: boolean;
    pickupAddress: string | null;
    servicePincodes: string[];
    serviceAreas: string[];
    operatingHours: string;
  };
  policy: {
    minGuests: number;
    maxGuests: number;
    maxAdvanceDays: number;
    autoAcceptEnabled: boolean;
    requiresOwnerConfirmation: boolean;
    notice: string;
  };
}

export interface PartyOrderItemRecord {
  id: string;
  partyOrderId: string;
  productId: string | null;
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

export interface PartyDeliveryAddressSnapshot {
  label?: string;
  recipientName: string;
  contactPhone: string;
  addressLine1: string;
  addressLine2?: string | null;
  landmark?: string | null;
  city: string;
  state: string;
  pincode: string;
}

export interface PartyOrderRequestRecord {
  id: string;
  requestNumber: string;
  userId: string | null;
  status: PartyOrderStatus;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  eventType: string | null;
  guestCount: number;
  eventDate: string;
  eventTimeSlot: string | null;
  fulfillmentType: "DELIVERY" | "PICKUP";
  deliveryAddressJson: PartyDeliveryAddressSnapshot | null;
  pickupAddressSnapshot: string | null;
  specialRequirements: string | null;
  indicativeSubtotal: number;
  indicativeTotal: number;
  customQuotedAmount: number | null;
  customDeliveryFee: number;
  finalQuotedTotal: number | null;
  pricingNotes: string | null;
  adminNotes: string | null;
  rejectionReason: string | null;
  autoAccepted: boolean;
  approvedAt: string | null;
  rejectedAt: string | null;
  convertedOrderId: string | null;
  convertedOrderNumber: string | null;
  convertedAt: string | null;
  items: PartyOrderItemRecord[];
  createdAt: string;
  updatedAt: string;
  user?: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    isBlocked?: boolean;
  } | null;
}

export interface MyPartyOrdersResponse {
  items: PartyOrderRequestRecord[];
  addresses: CheckoutAddress[];
}

export interface CreatePartyOrderPayload {
  eventType?: string | null;
  guestCount: number;
  eventDate: string;
  eventTimeSlot?: string | null;
  fulfillmentType: "DELIVERY" | "PICKUP";
  addressId?: string | null;
  customAddress?: PartyDeliveryAddressSnapshot | null;
  specialRequirements?: string | null;
  customerName?: string;
  customerPhone?: string;
  items: Array<{
    productId: string;
    variantId?: string | null;
    quantity: number;
  }>;
}

export interface AdminPartyOrdersResponse {
  items: PartyOrderRequestRecord[];
  summary: {
    totalRequests: number;
    pendingReview: number;
    quoted: number;
    approved: number;
    converted: number;
    totalGuestsActive: number;
  };
}

export interface AdminPartyQuotePayload {
  customQuotedAmount: number;
  customDeliveryFee: number;
  pricingNotes?: string;
  adminNotes?: string;
  eventDate?: string;
  eventTimeSlot?: string;
}

export interface AdminPartyConvertPayload {
  paymentMethod: PaymentMethod;
}
