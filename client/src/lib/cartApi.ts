import { api } from "./api";
import type { AddToCartInput, CartSummary, GuestCartRawItem } from "../types/cart";

export function fetchAuthenticatedCart(): Promise<CartSummary> {
  return api.get<CartSummary>("/cart");
}

export function addAuthenticatedCartItem(
  payload: AddToCartInput
): Promise<{ message: string; cart: CartSummary }> {
  return api.post<{ message: string; cart: CartSummary }>("/cart/items", payload);
}

export function updateAuthenticatedCartItem(
  itemId: string,
  quantity: number
): Promise<{ message: string; cart: CartSummary }> {
  return api.patch<{ message: string; cart: CartSummary }>(
    `/cart/items/${encodeURIComponent(itemId)}`,
    { quantity }
  );
}

export function removeAuthenticatedCartItem(
  itemId: string
): Promise<{ message: string; cart: CartSummary }> {
  return api.delete<{ message: string; cart: CartSummary }>(
    `/cart/items/${encodeURIComponent(itemId)}`
  );
}

export function clearAuthenticatedCart(): Promise<{ message: string; cart: CartSummary }> {
  return api.delete<{ message: string; cart: CartSummary }>("/cart");
}

export function acknowledgeAuthenticatedCartPrices(): Promise<{
  message: string;
  cart: CartSummary;
}> {
  return api.post<{ message: string; cart: CartSummary }>("/cart/acknowledge-prices");
}

export function mergeGuestCart(
  items: GuestCartRawItem[]
): Promise<{ mergedCount: number; skippedCount: number; cart: CartSummary }> {
  return api.post<{ mergedCount: number; skippedCount: number; cart: CartSummary }>("/cart/merge", {
    items,
  });
}

export function validateGuestCart(items: GuestCartRawItem[]): Promise<CartSummary> {
  return api.post<CartSummary>("/cart/validate", { items });
}
