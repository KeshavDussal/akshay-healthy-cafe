import { createContext, useContext } from "react";
import type { CustomerFavoriteItem } from "../lib/favoritesApi";

export interface FavoritesContextValue {
  items: CustomerFavoriteItem[];
  favoriteIds: Set<string>;
  totalCount: number;
  loading: boolean;
  isFavorite: (productId: string) => boolean;
  isToggling: (productId: string) => boolean;
  refreshFavorites: () => Promise<void>;
  toggleFavorite: (productId: string, productName?: string) => Promise<boolean>;
  removeFavorite: (productId: string, productName?: string) => Promise<void>;
}

export const FavoritesContext = createContext<FavoritesContextValue | null>(null);

export function useFavorites(): FavoritesContextValue {
  const ctx = useContext(FavoritesContext);
  if (!ctx) {
    throw new Error("useFavorites must be used within a FavoritesProvider");
  }
  return ctx;
}
