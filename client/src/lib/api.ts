import type {
  CartUpsellsResponse,
  CategorySummary,
  DietType,
  HomePayload,
  PaginatedProductsResponse,
  Product,
  ProductSortOption,
  ValidatedSelectionResponse,
} from "../types/storefront";

const API_BASE = import.meta.env.VITE_API_URL ?? "/api";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
    this.name = "ApiError";
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    ...init,
    headers: {
      Accept: "application/json",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // ignore non-JSON error bodies
    }
    throw new ApiError(message, response.status);
  }

  return response.json() as Promise<T>;
}

export const api = {
  get: <T>(path: string) => apiRequest<T>(path, { method: "GET" }),
  post: <T>(path: string, body?: unknown, init?: RequestInit) =>
    apiRequest<T>(path, {
      ...init,
      method: "POST",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  patch: <T>(path: string, body?: unknown) =>
    apiRequest<T>(path, {
      method: "PATCH",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  put: <T>(path: string, body?: unknown) =>
    apiRequest<T>(path, {
      method: "PUT",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  delete: <T>(path: string) => apiRequest<T>(path, { method: "DELETE" }),
};

export function fetchHome(): Promise<HomePayload> {
  return api.get<HomePayload>("/home");
}

export function fetchCategories(): Promise<CategorySummary[]> {
  return api.get<CategorySummary[]>("/categories");
}

export interface ProductQueryParams {
  category?: string;
  diet?: DietType | "";
  search?: string;
  special?: boolean;
  bestseller?: boolean;
  sort?: ProductSortOption;
  page?: number;
  limit?: number;
}

export function fetchProducts(params: ProductQueryParams = {}): Promise<PaginatedProductsResponse> {
  const qs = new URLSearchParams();
  if (params.category && params.category !== "all") qs.set("category", params.category);
  if (params.diet) qs.set("diet", params.diet);
  if (params.search?.trim()) qs.set("search", params.search.trim());
  if (params.special) qs.set("special", "true");
  if (params.bestseller) qs.set("bestseller", "true");
  if (params.sort) qs.set("sort", params.sort);
  if (params.page) qs.set("page", String(params.page));
  if (params.limit) qs.set("limit", String(params.limit));

  const queryStr = qs.toString();
  return api.get<PaginatedProductsResponse>(`/products${queryStr ? `?${queryStr}` : ""}`);
}

export function fetchProductBySlug(slug: string): Promise<Product> {
  return api.get<Product>(`/products/${encodeURIComponent(slug)}`);
}

export interface ValidateProductSelectionPayload {
  variantId?: string;
  addonIds: string[];
  quantity: number;
}

export function validateProductSelection(
  slug: string,
  payload: ValidateProductSelectionPayload
): Promise<ValidatedSelectionResponse> {
  return api.post<ValidatedSelectionResponse>(
    `/products/${encodeURIComponent(slug)}/validate-selection`,
    payload
  );
}

export function fetchCartUpsells(): Promise<CartUpsellsResponse> {
  return api.get<CartUpsellsResponse>("/cart-upsells");
}
