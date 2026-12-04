import { api } from "./api";
import type {
  CheckoutSessionConfirmation,
  CheckoutSummaryResponse,
  SubmitCheckoutPayload,
} from "../types/checkout";

export function fetchCheckoutSummary(): Promise<CheckoutSummaryResponse> {
  return api.get<CheckoutSummaryResponse>("/checkout/summary");
}

export function submitCheckoutSession(
  payload: SubmitCheckoutPayload
): Promise<CheckoutSessionConfirmation> {
  return api.post<CheckoutSessionConfirmation>("/checkout/session", payload);
}
