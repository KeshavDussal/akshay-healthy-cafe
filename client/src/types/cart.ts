import type { DietType } from "./storefront";

export interface CartAddonItem {
  id: string;
  name: string;
  price: number;
  dietType: DietType;
  isAvailable: boolean;
}

export interface CartItem {
  id: string;
  key: string;
  productId: string;
  productName: string;
  productSlug: string;
  imageUrl: string;
  dietType: DietType;
  categoryName: string;
  categorySlug: string;
  prepTimeMins: number;
  variantId: string | null;
  variantLabel: string | null;
  addons: CartAddonItem[];
  quantity: number;
  isAvailable: boolean;
  unavailableReason: string | null;
  previousUnitPrice: number;
  unitOriginalPrice: number;
  unitPrice: number;
  unitSavings: number;
  priceChanged: boolean;
  priceChangeDirection: "increased" | "decreased" | null;
  lineOriginalTotal: number;
  lineTotal: number;
  lineSavings: number;
}

export interface CartSummary {
  mode: "authenticated" | "guest";
  items: CartItem[];
  itemCount: number;
  availableItemCount: number;
  unavailableItemCount: number;
  totalQuantity: number;
  originalSubtotal: number;
  subtotal: number;
  totalSavings: number;
  hasUnavailableItems: boolean;
  hasPriceChanges: boolean;
  currency: "INR";
}

export interface GuestCartRawItem {
  key: string;
  productId: string;
  variantId?: string | null;
  addonIds: string[];
  quantity: number;
  snapshotUnitPrice?: number;
}

export interface AddToCartInput {
  productId: string;
  variantId?: string | null;
  addonIds?: string[];
  quantity?: number;
}
