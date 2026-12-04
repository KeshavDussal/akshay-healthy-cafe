import type { CustomerAddress } from "./auth";
import type { CartSummary } from "./cart";
import type { DeliveryConfig } from "./storefront";

export interface DeliveryDateOption {
  date: string;
  label: string;
  isToday: boolean;
}

export interface DeliverySlotOption {
  id: string;
  label: string;
  windowText: string;
  sameDayOnly: boolean;
}

export interface CheckoutPricing {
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
  addresses: CustomerAddress[];
  defaultDeliveryInstructions: string;
  deliveryConfig: DeliveryConfig;
  pricing: CheckoutPricing;
  deliveryDates: DeliveryDateOption[];
  deliverySlots: DeliverySlotOption[];
  savedDraft: SavedCheckoutDraft | null;
  blockers: string[];
  canPlaceOrder: boolean;
}

export interface SubmitCheckoutPayload {
  addressId: string;
  deliveryDate: string;
  deliverySlot: string;
  deliveryInstructions: string | null;
}

export interface CheckoutSessionConfirmation {
  readyForOrderPlacement: boolean;
  draftId: string;
  checkoutSession: SavedCheckoutDraft;
  selectedAddress: CustomerAddress;
  deliveryDateLabel: string;
  deliverySlot: DeliverySlotOption;
  pricing: CheckoutPricing;
  cart: CartSummary;
  note: string;
}
