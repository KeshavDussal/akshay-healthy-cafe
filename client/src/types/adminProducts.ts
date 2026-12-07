import type { DietType, Product, ProductAddon, ProductVariant } from "./storefront";

export type AdminProductStatusFilter = "ALL" | "ACTIVE" | "INACTIVE" | "UNAVAILABLE";

export interface AdminProductRecord extends Omit<Product, "category"> {
  categoryId: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  category: {
    id: string;
    name: string;
    slug: string;
    isActive: boolean;
  };
  variants: Array<ProductVariant & { sortOrder: number }>;
  addons: ProductAddon[];
  _count: {
    orderItems: number;
    cartItems: number;
  };
}

export interface AdminProductsResponse {
  items: AdminProductRecord[];
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
  counts: {
    total: number;
    active: number;
    inactive: number;
    unavailable: number;
  };
}

export interface AdminVariantInput {
  id?: string;
  label: string;
  price: number;
  discountedPrice: number | null;
  isDefault: boolean;
  isAvailable: boolean;
  sortOrder?: number;
}

export interface AdminAddonInput {
  id?: string;
  name: string;
  price: number;
  dietType: DietType;
  isAvailable: boolean;
}

export interface AdminProductPayload {
  categoryId: string;
  name: string;
  slug?: string;
  description: string;
  ingredients: string[];
  dietType: DietType;
  imageUrl: string;
  basePrice: number;
  discountedPrice: number | null;
  isActive: boolean;
  isAvailable: boolean;
  isTodaysSpecial: boolean;
  isBestseller: boolean;
  dailyStockLimit: number | null;
  prepTimeMins: number;
  preparationNote: string | null;
  calories: number | null;
  proteinGrams: number | null;
  variants: AdminVariantInput[];
  addons: AdminAddonInput[];
}

export interface CloudinaryUploadConfig {
  configured: boolean;
  cloudName: string | null;
  folder: string;
  maxFileSizeBytes: number;
}

export interface CloudinaryUploadResponse {
  message: string;
  imageUrl: string;
  publicId: string;
  width?: number;
  height?: number;
  format?: string;
  bytes?: number;
}
