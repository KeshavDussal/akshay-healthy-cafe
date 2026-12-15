import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "../hooks/useAuth";
import { FavoritesContext } from "../hooks/useFavorites";
import { useToast } from "../hooks/useToast";
import {
  addCustomerFavorite,
  fetchCustomerFavorites,
  removeCustomerFavorite,
  type CustomerFavoriteItem,
} from "../lib/favoritesApi";

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const { toast } = useToast();

  const [items, setItems] = useState<CustomerFavoriteItem[]>([]);
  const [favoriteIdsList, setFavoriteIdsList] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [togglingIds, setTogglingIds] = useState<Set<string>>(() => new Set());

  const refreshFavorites = useCallback(async () => {
    if (!isAuthenticated) {
      setItems([]);
      setFavoriteIdsList([]);
      return;
    }

    setLoading(true);
    try {
      const res = await fetchCustomerFavorites();
      setItems(res.items);
      setFavoriteIdsList(res.favoriteProductIds);
    } catch {
      // Fail quietly if offline; page views surface explicit errors when needed
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void refreshFavorites();
  }, [refreshFavorites]);

  const favoriteIds = useMemo(() => new Set(favoriteIdsList), [favoriteIdsList]);

  const isFavorite = useCallback((productId: string) => favoriteIds.has(productId), [favoriteIds]);

  const isToggling = useCallback((productId: string) => togglingIds.has(productId), [togglingIds]);

  const toggleFavorite = useCallback(
    async (productId: string, productName?: string): Promise<boolean> => {
      if (!isAuthenticated) {
        return false;
      }
      if (togglingIds.has(productId)) {
        return favoriteIds.has(productId);
      }

      const wasFavorited = favoriteIds.has(productId);

      // Optimistic toggle
      setTogglingIds((prev) => new Set(prev).add(productId));
      setFavoriteIdsList((prev) =>
        wasFavorited ? prev.filter((id) => id !== productId) : [...prev, productId]
      );
      if (wasFavorited) {
        setItems((prev) => prev.filter((item) => item.productId !== productId));
      }

      try {
        if (wasFavorited) {
          await removeCustomerFavorite(productId);
          toast.info(
            productName ? `${productName} removed from favourites.` : "Removed from favourites."
          );
          return false;
        } else {
          await addCustomerFavorite(productId);
          toast.success(
            productName ? `${productName} saved to favourites.` : "Saved to favourites."
          );
          void refreshFavorites();
          return true;
        }
      } catch (err: unknown) {
        // Rollback optimistic update on failure
        setFavoriteIdsList((prev) =>
          wasFavorited ? [...prev, productId] : prev.filter((id) => id !== productId)
        );
        void refreshFavorites();
        toast.error(err instanceof Error ? err.message : "Could not update favourites.");
        return wasFavorited;
      } finally {
        setTogglingIds((prev) => {
          const next = new Set(prev);
          next.delete(productId);
          return next;
        });
      }
    },
    [favoriteIds, isAuthenticated, refreshFavorites, toast, togglingIds]
  );

  const removeFavorite = useCallback(
    async (productId: string, productName?: string): Promise<void> => {
      if (!isAuthenticated) return;
      if (!favoriteIds.has(productId)) return;
      await toggleFavorite(productId, productName);
    },
    [favoriteIds, isAuthenticated, toggleFavorite]
  );

  const value = useMemo(
    () => ({
      items,
      favoriteIds,
      totalCount: favoriteIdsList.length,
      loading,
      isFavorite,
      isToggling,
      refreshFavorites,
      toggleFavorite,
      removeFavorite,
    }),
    [
      items,
      favoriteIds,
      favoriteIdsList.length,
      loading,
      isFavorite,
      isToggling,
      refreshFavorites,
      toggleFavorite,
      removeFavorite,
    ]
  );

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}
