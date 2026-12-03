import type { CategorySummary, DietType, HomePayload, Product } from "../types/storefront";

const API_BASE = import.meta.env.VITE_API_URL ?? "/api";

async function request<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // ignore non-JSON body
    }
    throw new Error(message);
  }

  return response.json() as Promise<T>;
}

export function fetchHome(): Promise<HomePayload> {
  return request<HomePayload>("/home");
}

export function fetchCategories(): Promise<CategorySummary[]> {
  return request<CategorySummary[]>("/categories");
}

export interface ProductQueryParams {
  category?: string;
  diet?: DietType | "";
  search?: string;
  special?: boolean;
  availableOnly?: boolean;
}

export function fetchProducts(params: ProductQueryParams = {}): Promise<Product[]> {
  const qs = new URLSearchParams();
  if (params.category && params.category !== "all") qs.set("category", params.category);
  if (params.diet) qs.set("diet", params.diet);
  if (params.search?.trim()) qs.set("search", params.search.trim());
  if (params.special) qs.set("special", "true");
  if (params.availableOnly) qs.set("availableOnly", "true");

  const queryStr = qs.toString();
  return request<Product[]>(`/products${queryStr ? `?${queryStr}` : ""}`);
}

export function fetchProductBySlug(slug: string): Promise<Product> {
  return request<Product>(`/products/${encodeURIComponent(slug)}`);
}
