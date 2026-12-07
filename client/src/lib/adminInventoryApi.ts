import { api } from "./api";
import type {
  CreateIngredientPayload,
  InventoryIngredient,
  InventoryListResponse,
  PurchaseHistoryResponse,
  RecordMovementPayload,
  StockMovementRecord,
  StockMovementsResponse,
  StockMovementType,
  UpdateIngredientPayload,
} from "../types/adminInventory";

export function fetchAdminInventory(params?: {
  page?: number;
  limit?: number;
  search?: string;
  category?: string;
  status?: "ALL" | "ACTIVE" | "INACTIVE";
  lowStockOnly?: boolean;
}): Promise<InventoryListResponse> {
  const qs = new URLSearchParams();
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  if (params?.search?.trim()) qs.set("search", params.search.trim());
  if (params?.category && params.category !== "ALL") qs.set("category", params.category);
  if (params?.status) qs.set("status", params.status);
  if (params?.lowStockOnly !== undefined) qs.set("lowStockOnly", String(params.lowStockOnly));
  const query = qs.toString();
  return api.get<InventoryListResponse>(`/admin/inventory${query ? `?${query}` : ""}`);
}

export function createAdminIngredient(
  payload: CreateIngredientPayload
): Promise<{ message: string; ingredient: InventoryIngredient }> {
  return api.post<{ message: string; ingredient: InventoryIngredient }>(
    "/admin/inventory",
    payload
  );
}

export function updateAdminIngredient(
  id: string,
  payload: UpdateIngredientPayload
): Promise<{ message: string; ingredient: InventoryIngredient }> {
  return api.patch<{ message: string; ingredient: InventoryIngredient }>(
    `/admin/inventory/${encodeURIComponent(id)}`,
    payload
  );
}

export function recordAdminStockMovement(
  id: string,
  payload: RecordMovementPayload
): Promise<{ message: string; ingredient: InventoryIngredient; movement: StockMovementRecord }> {
  return api.post<{
    message: string;
    ingredient: InventoryIngredient;
    movement: StockMovementRecord;
  }>(`/admin/inventory/${encodeURIComponent(id)}/movements`, payload);
}

export function fetchInventoryMovements(params?: {
  page?: number;
  limit?: number;
  ingredientId?: string;
  type?: "ALL" | StockMovementType;
}): Promise<StockMovementsResponse> {
  const qs = new URLSearchParams();
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  if (params?.ingredientId && params.ingredientId !== "ALL") {
    qs.set("ingredientId", params.ingredientId);
  }
  if (params?.type && params.type !== "ALL") qs.set("type", params.type);
  const query = qs.toString();
  return api.get<StockMovementsResponse>(`/admin/inventory/movements${query ? `?${query}` : ""}`);
}

export function fetchInventoryPurchases(params?: {
  page?: number;
  limit?: number;
  ingredientId?: string;
}): Promise<PurchaseHistoryResponse> {
  const qs = new URLSearchParams();
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  if (params?.ingredientId && params.ingredientId !== "ALL") {
    qs.set("ingredientId", params.ingredientId);
  }
  const query = qs.toString();
  return api.get<PurchaseHistoryResponse>(`/admin/inventory/purchases${query ? `?${query}` : ""}`);
}
