import { createContext, useContext } from "react";
import type { AddToCartInput, CartSummary } from "../types/cart";

export interface CartContextValue {
  cart: CartSummary;
  loading: boolean;
  mutating: boolean;
  error: string | null;
  refreshCart: () => Promise<void>;
  addItem: (input: AddToCartInput) => Promise<CartSummary>;
  updateQuantity: (itemIdOrKey: string, quantity: number) => Promise<void>;
  removeItem: (itemIdOrKey: string) => Promise<void>;
  clearCart: () => Promise<void>;
  acknowledgePriceChanges: () => Promise<void>;
}

export const CartContext = createContext<CartContextValue | null>(null);

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return ctx;
}
