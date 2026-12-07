import { api } from "./api";
import type {
  CheckoutSessionConfirmation,
  CheckoutSummaryResponse,
  CouponValidationResponse,
  FulfillmentType,
  LoyaltyRedemptionResponse,
  SubmitCheckoutPayload,
} from "../types/checkout";

export function fetchCheckoutSummary(): Promise<CheckoutSummaryResponse> {
  return api.get<CheckoutSummaryResponse>("/checkout/summary");
}

export function validateCheckoutCoupon(payload: {
  couponCode: string;
  currentCouponCode?: string | null;
  fulfillmentType?: FulfillmentType;
}): Promise<CouponValidationResponse> {
  return api.post<CouponValidationResponse>("/checkout/coupon/validate", payload);
}

export function removeCheckoutCoupon(
  fulfillmentType: FulfillmentType = "DELIVERY"
): Promise<CouponValidationResponse> {
  return api.delete<CouponValidationResponse>(
    `/checkout/coupon?fulfillmentType=${encodeURIComponent(fulfillmentType)}`
  );
}

export function validateCheckoutLoyalty(payload: {
  redeemPoints: number;
  fulfillmentType?: FulfillmentType;
  couponCode?: string | null;
}): Promise<LoyaltyRedemptionResponse> {
  return api.post<LoyaltyRedemptionResponse>("/checkout/loyalty/validate", payload);
}

export function removeCheckoutLoyalty(
  fulfillmentType: FulfillmentType = "DELIVERY"
): Promise<LoyaltyRedemptionResponse> {
  return api.delete<LoyaltyRedemptionResponse>(
    `/checkout/loyalty?fulfillmentType=${encodeURIComponent(fulfillmentType)}`
  );
}

export function submitCheckoutSession(
  payload: SubmitCheckoutPayload
): Promise<CheckoutSessionConfirmation> {
  return api.post<CheckoutSessionConfirmation>("/checkout/session", payload);
}
