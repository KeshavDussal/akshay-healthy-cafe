import { api } from "./api";
import type { AdminCategory, CategorySummary } from "../types/storefront";

export interface CategoryPayload {
  name: string;
  slug?: string;
  description?: string | null;
  imageUrl?: string | null;
  sortOrder?: number;
  isActive?: boolean;
}

export function fetchPublicCategories(): Promise<CategorySummary[]> {
  return api.get<CategorySummary[]>("/categories");
}

export function fetchAdminCategories(): Promise<AdminCategory[]> {
  return api.get<AdminCategory[]>("/admin/categories");
}

export function createCategory(payload: CategoryPayload): Promise<AdminCategory> {
  return api.post<AdminCategory>("/admin/categories", payload);
}

export function updateCategory(
  id: string,
  payload: Partial<CategoryPayload>
): Promise<AdminCategory> {
  return api.patch<AdminCategory>(`/admin/categories/${encodeURIComponent(id)}`, payload);
}

export function toggleCategoryStatus(id: string, isActive: boolean): Promise<AdminCategory> {
  return api.patch<AdminCategory>(`/admin/categories/${encodeURIComponent(id)}/status`, {
    isActive,
  });
}

export function reorderCategories(orderedIds: string[]): Promise<AdminCategory[]> {
  return api.patch<AdminCategory[]>("/admin/categories/reorder", { orderedIds });
}

export function deleteCategory(id: string): Promise<{ message: string; id: string }> {
  return api.delete<{ message: string; id: string }>(`/admin/categories/${encodeURIComponent(id)}`);
}
