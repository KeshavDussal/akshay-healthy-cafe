export type DietType = "VEG" | "NON_VEG";

export type ProductSortOption = "category" | "popular" | "price_asc" | "price_desc";

export interface CategorySummary {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  sortOrder?: number;
  isActive?: boolean;
  productCount: number;
}

export interface AdminCategory extends CategorySummary {
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductVariant {
  id: string;
  label: string;
  price: number;
  discountedPrice: number | null;
  isDefault: boolean;
  isAvailable: boolean;
}

export interface ProductAddon {
  id: string;
  name: string;
  price: number;
  dietType: DietType;
  isAvailable: boolean;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  ingredients: string[];
  dietType: DietType;
  imageUrl: string;
  basePrice: number;
  discountedPrice: number | null;
  isActive?: boolean;
  isAvailable: boolean;
  isTodaysSpecial: boolean;
  isBestseller: boolean;
  popularityScore?: number;
  dailyStockLimit: number | null;
  prepTimeMins: number;
  preparationNote?: string | null;
  calories: number | null;
  proteinGrams: number | null;
  category: {
    id: string;
    name: string;
    slug: string;
    description?: string | null;
    sortOrder?: number;
  };
  variants: ProductVariant[];
  addons: ProductAddon[];
}

export interface PaginatedProductsResponse {
  items: Product[];
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
}

export interface OfferBanner {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  discountLabel: string;
}

export interface CustomerReview {
  id: string;
  customerName: string;
  location: string;
  rating: number;
  comment: string;
  productOrdered: string;
}

export interface DeliveryConfig {
  id: string;
  cafeName: string;
  tagline: string;
  serviceAreas: string[];
  minOrderAmount: number;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  operatingHours: string;
  estimatedDeliveryMins: string;
  whatsappNumber: string;
  isAcceptingOrders: boolean;
}

export interface ValidatedSelectionResponse {
  valid: boolean;
  product: {
    id: string;
    name: string;
    slug: string;
    imageUrl: string;
    dietType: DietType;
    prepTimeMins: number;
  };
  selectedVariant: {
    id: string;
    label: string;
    price: number;
    discountedPrice: number | null;
  } | null;
  selectedAddons: Array<{
    id: string;
    name: string;
    price: number;
    dietType: DietType;
  }>;
  quantity: number;
  pricing: {
    variantOriginalPrice: number;
    variantPrice: number;
    addonsTotal: number;
    unitOriginalPrice: number;
    unitPrice: number;
    unitSavings: number;
    totalOriginalPrice: number;
    totalPrice: number;
    totalSavings: number;
    currency: "INR";
  };
  note: string;
}

export interface HomePayload {
  deliveryConfig: DeliveryConfig | null;
  offers: OfferBanner[];
  categories: CategorySummary[];
  todaysSpecials: Product[];
  bestsellers: Product[];
  reviews: CustomerReview[];
}
