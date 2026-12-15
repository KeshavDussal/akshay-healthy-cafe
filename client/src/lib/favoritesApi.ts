import { api } from "./api";
import type { Product } from "../types/storefront";

export interface CustomerFavoriteItem {
  id: string;
  productId: string;
  createdAt: string;
  product: Product;
}

export interface CustomerFavoritesResponse {
  items: CustomerFavoriteItem[];
  favoriteProductIds: string[];
  totalCount: number;
}

export interface FavoriteMutationResponse {
  message: string;
  favorited: boolean;
  productId?: string;
}

export function fetchCustomerFavorites(): Promise<CustomerFavoritesResponse> {
  return api.get<CustomerFavoritesResponse>("/customer/favorites");
}

export function addCustomerFavorite(productId: string): Promise<FavoriteMutationResponse> {
  return api.post<FavoriteMutationResponse>(
    `/customer/favorites/${encodeURIComponent(productId)}`,
    {}
  );
}

export function removeCustomerFavorite(productId: string): Promise<FavoriteMutationResponse> {
  return api.delete<FavoriteMutationResponse>(
    `/customer/favorites/${encodeURIComponent(productId)}`
  );
}
