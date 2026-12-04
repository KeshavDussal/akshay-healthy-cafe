import type { CustomerAddress } from "./auth";
import type { CartSummary } from "./cart";
import type { PaymentOption } from "./order";
import type { DeliveryConfig } from "./storefront";

export type FulfillmentType = "DELIVERY" | "PICKUP";

export interface CheckoutAddress extends CustomerAddress {
  isServiceable: boolean;
  serviceabilityReason: string | null;
}

export interface DeliveryDateOption {
  date: string;
  dayCode: string;
  label: string;
  isToday: boolean;
  isOpen: boolean;
}

export interface DeliverySlotOption {
  id: string;
  label: string;
  windowText: string;
  sameDayOnly: boolean;
  isActive?: boolean;
}

export interface CheckoutPricing {
  fulfillmentType?: FulfillmentType;
  originalSubtotal: number;
  subtotal: number;
  totalSavings: number;
  minOrderAmount: number;
  standardDeliveryFee: number;
  freeDeliveryThreshold: number;
  deliveryFee: number;
  payableTotal: number;
  meetsMinOrder: boolean;
  amountToMinOrder: number;
  isFreeDelivery: boolean;
  amountToFreeDelivery: number;
  currency: "INR";
}

export interface SavedCheckoutDraft {
  id: string;
  userId: string;
  fulfillmentType: FulfillmentType;
  addressId: string | null;
  deliveryDate: string;
  deliverySlot: string;
  deliveryInstructions: string | null;
  subtotal: number;
  deliveryFee: number;
  payableTotal: number;
  validatedAt: string;
}

export interface CheckoutSummaryResponse {
  cart: CartSummary;
  addresses: CheckoutAddress[];
  defaultDeliveryInstructions: string;
  deliveryConfig: DeliveryConfig;
  fulfillmentOptions: {
    deliveryEnabled: boolean;
    pickupEnabled: boolean;
    pickupAddress: string | null;
  };
  paymentOptions?: PaymentOption[];
  pricing: CheckoutPricing;
  deliveryDates: DeliveryDateOption[];
  deliverySlots: DeliverySlotOption[];
  savedDraft: SavedCheckoutDraft | null;
  blockers: string[];
  canPlaceOrder: boolean;
}

export interface SubmitCheckoutPayload {
  fulfillmentType: FulfillmentType;
  addressId?: string | null;
  deliveryDate: string;
  deliverySlot: string;
  deliveryInstructions: string | null;
}

export interface CheckoutSessionConfirmation {
  readyForOrderPlacement: boolean;
  draftId: string;
  fulfillmentType: FulfillmentType;
  checkoutSession: SavedCheckoutDraft;
  selectedAddress: CustomerAddress | null;
  pickupAddress: string | null;
  deliveryDateLabel: string;
  deliverySlot: DeliverySlotOption;
  pricing: CheckoutPricing;
  cart: CartSummary;
  note: string;
}
