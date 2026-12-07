import { api } from "./api";
import type {
  AdminProductPayload,
  AdminProductRecord,
  AdminProductsResponse,
  AdminProductStatusFilter,
  CloudinaryUploadConfig,
  CloudinaryUploadResponse,
} from "../types/adminProducts";
import type { DietType } from "../types/storefront";

export function fetchAdminProducts(params?: {
  page?: number;
  limit?: number;
  search?: string;
  categoryId?: string;
  dietType?: "ALL" | DietType;
  status?: AdminProductStatusFilter;
}): Promise<AdminProductsResponse> {
  const qs = new URLSearchParams();
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  if (params?.search?.trim()) qs.set("search", params.search.trim());
  if (params?.categoryId && params.categoryId !== "ALL") qs.set("categoryId", params.categoryId);
  if (params?.dietType && params.dietType !== "ALL") qs.set("dietType", params.dietType);
  if (params?.status && params.status !== "ALL") qs.set("status", params.status);
  const query = qs.toString();
  return api.get<AdminProductsResponse>(`/admin/products${query ? `?${query}` : ""}`);
}

export function createAdminProduct(
  payload: AdminProductPayload
): Promise<{ message: string; product: AdminProductRecord }> {
  return api.post<{ message: string; product: AdminProductRecord }>("/admin/products", payload);
}

export function updateAdminProduct(
  id: string,
  payload: AdminProductPayload
): Promise<{ message: string; product: AdminProductRecord }> {
  return api.patch<{ message: string; product: AdminProductRecord }>(
    `/admin/products/${encodeURIComponent(id)}`,
    payload
  );
}

export function toggleAdminProductStatus(
  id: string,
  payload: { isActive?: boolean; isAvailable?: boolean; dailyStockLimit?: number | null }
): Promise<{ message: string; product: AdminProductRecord }> {
  return api.patch<{ message: string; product: AdminProductRecord }>(
    `/admin/products/${encodeURIComponent(id)}/status`,
    payload
  );
}

export function deleteAdminProduct(id: string): Promise<{ message: string; id: string }> {
  return api.delete<{ message: string; id: string }>(`/admin/products/${encodeURIComponent(id)}`);
}

export function fetchCloudinaryUploadConfig(): Promise<CloudinaryUploadConfig> {
  return api.get<CloudinaryUploadConfig>("/admin/products/upload-config");
}

export function uploadProductImageToCloudinary(dataUri: string): Promise<CloudinaryUploadResponse> {
  return api.post<CloudinaryUploadResponse>("/admin/products/upload-image", { dataUri });
}
