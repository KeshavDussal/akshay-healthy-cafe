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

export interface AppliedCouponSummary {
  id: string;
  code: string;
  title: string;
  description: string | null;
  discountType: "PERCENTAGE" | "FLAT";
  discountValue: number;
  maxDiscountAmount: number | null;
  minOrderAmount: number;
  isFirstOrderOnly: boolean;
  isStackable: boolean;
  productSpecific: boolean;
  applicableProductNames: string[];
  eligibleSubtotal: number;
  discountAmount: number;
}

export interface CheckoutCouponOffer {
  id: string;
  code: string;
  title: string;
  description: string | null;
  discountType: "PERCENTAGE" | "FLAT";
  discountValue: number;
  maxDiscountAmount: number | null;
  minOrderAmount: number;
  isFirstOrderOnly: boolean;
  isStackable: boolean;
  productSpecific: boolean;
  applicableProductNames: string[];
  expiresAt: string | null;
  isEligible: boolean;
  ineligibleReason: string | null;
  estimatedDiscount: number;
}

export interface CheckoutPricing {
  fulfillmentType?: FulfillmentType;
  originalSubtotal: number;
  subtotal: number;
  totalSavings: number;
  couponDiscount?: number;
  appliedCoupon?: AppliedCouponSummary | null;
  loyaltyDiscount?: number;
  loyaltyPointsRedeemed?: number;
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
  couponCode?: string | null;
  couponDiscount?: number;
  loyaltyPointsRedeemed?: number;
  loyaltyDiscount?: number;
  subtotal: number;
  deliveryFee: number;
  payableTotal: number;
  validatedAt: string;
}

export interface CheckoutLoyaltySummary {
  isLoyaltyEnabled: boolean;
  pointsBalance: number;
  pointValueInr: number;
  minPointsToRedeem: number;
  maxRedeemPointsPerOrder: number;
  maxRedemptionPct: number;
  maxPointsAllowed: number;
  maxDiscountInr: number;
  appliedPoints: number;
  appliedDiscount: number;
  notice: string | null;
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
  availableCoupons?: CheckoutCouponOffer[];
  couponNotice?: string | null;
  loyaltySummary?: CheckoutLoyaltySummary | null;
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
  couponCode?: string | null;
  redeemPoints?: number;
}

export interface LoyaltyRedemptionResponse {
  message: string;
  redeemPoints: number;
  loyaltyDiscount: number;
  pointsBalance: number;
  pricing: CheckoutPricing;
}

export interface CouponValidationResponse {
  message: string;
  appliedCoupon: AppliedCouponSummary | null;
  couponDiscount: number;
  pricing: CheckoutPricing;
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
