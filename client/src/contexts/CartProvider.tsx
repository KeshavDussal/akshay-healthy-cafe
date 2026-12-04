import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "../hooks/useAuth";
import { CartContext } from "../hooks/useCart";
import {
  acknowledgeAuthenticatedCartPrices,
  addAuthenticatedCartItem,
  clearAuthenticatedCart,
  fetchAuthenticatedCart,
  mergeGuestCart,
  removeAuthenticatedCartItem,
  updateAuthenticatedCartItem,
  validateGuestCart,
} from "../lib/cartApi";
import type { AddToCartInput, CartSummary, GuestCartRawItem } from "../types/cart";

const GUEST_CART_STORAGE_KEY = "akshav_guest_cart_v1";
const MAX_ITEM_QUANTITY = 20;

const EMPTY_CART: CartSummary = {
  mode: "guest",
  items: [],
  itemCount: 0,
  availableItemCount: 0,
  unavailableItemCount: 0,
  totalQuantity: 0,
  originalSubtotal: 0,
  subtotal: 0,
  totalSavings: 0,
  hasUnavailableItems: false,
  hasPriceChanges: false,
  currency: "INR",
};

function readGuestCart(): GuestCartRawItem[] {
  try {
    const raw = localStorage.getItem(GUEST_CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is GuestCartRawItem =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as GuestCartRawItem).productId === "string" &&
        typeof (item as GuestCartRawItem).quantity === "number"
    );
  } catch {
    return [];
  }
}

function writeGuestCart(items: GuestCartRawItem[]): void {
  try {
    if (items.length === 0) {
      localStorage.removeItem(GUEST_CART_STORAGE_KEY);
    } else {
      localStorage.setItem(GUEST_CART_STORAGE_KEY, JSON.stringify(items));
    }
  } catch {
    // ignore storage quota restrictions
  }
}

function normalizeGuestKey(
  productId: string,
  variantId?: string | null,
  addonIds: string[] = []
): { key: string; sortedAddonIds: string[] } {
  const sortedAddonIds = Array.from(
    new Set(addonIds.map((id) => id.trim()).filter(Boolean))
  ).sort();
  return {
    key: `${productId}::${variantId ?? "base"}::${sortedAddonIds.join(",")}`,
    sortedAddonIds,
  };
}

function toGuestRawItems(summary: CartSummary): GuestCartRawItem[] {
  return summary.items
    .filter((item) => item.productId)
    .map((item) => ({
      key: item.key,
      productId: item.productId,
      variantId: item.variantId,
      addonIds: item.addons.map((a) => a.id).sort(),
      quantity: item.quantity,
      snapshotUnitPrice: item.previousUnitPrice,
    }));
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, user, loading: authLoading } = useAuth();

  const [cart, setCart] = useState<CartSummary>(EMPTY_CART);
  const [loading, setLoading] = useState<boolean>(true);
  const [mutating, setMutating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const refreshCart = useCallback(async () => {
    if (authLoading) return;

    setLoading(true);
    setError(null);
    try {
      if (isAuthenticated && user) {
        const guestItems = readGuestCart();
        if (guestItems.length > 0) {
          const merged = await mergeGuestCart(guestItems);
          writeGuestCart([]);
          setCart(merged.cart);
        } else {
          const current = await fetchAuthenticatedCart();
          setCart(current);
        }
      } else {
        const guestItems = readGuestCart();
        if (guestItems.length === 0) {
          setCart({ ...EMPTY_CART, mode: "guest" });
        } else {
          const validated = await validateGuestCart(guestItems);
          setCart(validated);
        }
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load shopping cart.");
    } finally {
      setLoading(false);
    }
  }, [authLoading, isAuthenticated, user]);

  useEffect(() => {
    void refreshCart();
  }, [refreshCart]);

  const addItem = useCallback(
    async (input: AddToCartInput): Promise<CartSummary> => {
      const quantityToAdd = input.quantity ?? 1;
      const addonIds = input.addonIds ?? [];

      setMutating(true);
      setError(null);
      try {
        if (isAuthenticated) {
          const res = await addAuthenticatedCartItem({
            productId: input.productId,
            variantId: input.variantId ?? undefined,
            addonIds,
            quantity: quantityToAdd,
          });
          setCart(res.cart);
          return res.cart;
        }

        // Guest flow: validate product, variant, add-ons, availability & live DB price with backend first
        const candidateCheck = await validateGuestCart([
          {
            key: "__candidate__",
            productId: input.productId,
            variantId: input.variantId ?? null,
            addonIds,
            quantity: quantityToAdd,
          },
        ]);

        const candidate = candidateCheck.items[0];
        if (!candidate || !candidate.isAvailable) {
          throw new Error(
            candidate?.unavailableReason ?? "This product configuration is currently unavailable."
          );
        }

        const resolvedVariantId = candidate.variantId;
        const { key, sortedAddonIds } = normalizeGuestKey(
          candidate.productId,
          resolvedVariantId,
          candidate.addons.map((a) => a.id)
        );

        const existingGuest = readGuestCart();
        const existingIndex = existingGuest.findIndex((entry) => entry.key === key);
        const nextRaw = [...existingGuest];

        if (existingIndex >= 0) {
          const nextQty = nextRaw[existingIndex].quantity + quantityToAdd;
          if (nextQty > MAX_ITEM_QUANTITY) {
            throw new Error(`Maximum quantity of ${MAX_ITEM_QUANTITY} per configuration exceeded.`);
          }
          nextRaw[existingIndex] = {
            ...nextRaw[existingIndex],
            quantity: nextQty,
            snapshotUnitPrice: candidate.unitPrice,
          };
        } else {
          nextRaw.push({
            key,
            productId: candidate.productId,
            variantId: resolvedVariantId,
            addonIds: sortedAddonIds,
            quantity: quantityToAdd,
            snapshotUnitPrice: candidate.unitPrice,
          });
        }

        const fullValidated = await validateGuestCart(nextRaw);
        writeGuestCart(toGuestRawItems(fullValidated));
        setCart(fullValidated);
        return fullValidated;
      } finally {
        setMutating(false);
      }
    },
    [isAuthenticated]
  );

  const updateQuantity = useCallback(
    async (itemIdOrKey: string, quantity: number) => {
      const clamped = Math.max(0, Math.min(MAX_ITEM_QUANTITY, quantity));
      setMutating(true);
      setError(null);
      try {
        if (isAuthenticated) {
          const res = await updateAuthenticatedCartItem(itemIdOrKey, clamped);
          setCart(res.cart);
          return;
        }

        const existingGuest = readGuestCart();
        const nextRaw =
          clamped === 0
            ? existingGuest.filter((item) => item.key !== itemIdOrKey)
            : existingGuest.map((item) =>
                item.key === itemIdOrKey ? { ...item, quantity: clamped } : item
              );

        if (nextRaw.length === 0) {
          writeGuestCart([]);
          setCart({ ...EMPTY_CART, mode: "guest" });
          return;
        }

        const validated = await validateGuestCart(nextRaw);
        const target = validated.items.find((i) => i.key === itemIdOrKey);
        if (clamped > 0 && target && !target.isAvailable) {
          throw new Error(target.unavailableReason ?? "This item is currently unavailable.");
        }

        const syncedRaw = nextRaw.map((entry) => {
          const matched = validated.items.find((i) => i.key === entry.key);
          return matched && matched.isAvailable
            ? { ...entry, snapshotUnitPrice: matched.unitPrice }
            : entry;
        });

        const finalValidated = await validateGuestCart(syncedRaw);
        writeGuestCart(syncedRaw);
        setCart(finalValidated);
      } finally {
        setMutating(false);
      }
    },
    [isAuthenticated]
  );

  const removeItem = useCallback(
    async (itemIdOrKey: string) => {
      setMutating(true);
      setError(null);
      try {
        if (isAuthenticated) {
          const res = await removeAuthenticatedCartItem(itemIdOrKey);
          setCart(res.cart);
          return;
        }

        const nextRaw = readGuestCart().filter((item) => item.key !== itemIdOrKey);
        if (nextRaw.length === 0) {
          writeGuestCart([]);
          setCart({ ...EMPTY_CART, mode: "guest" });
          return;
        }

        const validated = await validateGuestCart(nextRaw);
        writeGuestCart(nextRaw);
        setCart(validated);
      } finally {
        setMutating(false);
      }
    },
    [isAuthenticated]
  );

  const clearCart = useCallback(async () => {
    setMutating(true);
    setError(null);
    try {
      if (isAuthenticated) {
        const res = await clearAuthenticatedCart();
        setCart(res.cart);
      } else {
        writeGuestCart([]);
        setCart({ ...EMPTY_CART, mode: "guest" });
      }
    } finally {
      setMutating(false);
    }
  }, [isAuthenticated]);

  const acknowledgePriceChanges = useCallback(async () => {
    setMutating(true);
    setError(null);
    try {
      if (isAuthenticated) {
        const res = await acknowledgeAuthenticatedCartPrices();
        setCart(res.cart);
        return;
      }

      const currentGuest = readGuestCart();
      if (currentGuest.length === 0) return;

      const synced = currentGuest.map((entry) => {
        const matched = cart.items.find((i) => i.key === entry.key);
        return matched && matched.isAvailable
          ? { ...entry, snapshotUnitPrice: matched.unitPrice }
          : entry;
      });
      writeGuestCart(synced);
      const refreshed = await validateGuestCart(synced);
      setCart(refreshed);
    } finally {
      setMutating(false);
    }
  }, [cart.items, isAuthenticated]);

  const value = useMemo(
    () => ({
      cart,
      loading,
      mutating,
      error,
      refreshCart,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
      acknowledgePriceChanges,
    }),
    [
      cart,
      loading,
      mutating,
      error,
      refreshCart,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
      acknowledgePriceChanges,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
