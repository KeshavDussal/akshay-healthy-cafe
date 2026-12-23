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
  remainingStockToday?: number | null;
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
  ctaLabel?: string | null;
  ctaUrl?: string | null;
  imageUrl?: string | null;
}

export interface CustomerReview {
  id: string;
  customerName: string;
  location: string;
  rating: number;
  comment: string;
  productOrdered: string;
}

export interface DeliveryTimeSlotConfig {
  id: string;
  label: string;
  windowText: string;
  sameDayOnly: boolean;
  isActive: boolean;
}

export interface DeliveryConfig {
  id: string;
  cafeName: string;
  tagline: string;
  isDeliveryEnabled: boolean;
  isPickupEnabled: boolean;
  pickupAddress: string | null;
  serviceAreas: string[];
  servicePincodes: string[];
  minOrderAmount: number;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  operatingDays: string[];
  operatingHours: string;
  deliverySlots: DeliveryTimeSlotConfig[];
  estimatedDeliveryMins: string;
  whatsappNumber: string;
  allowOrderCancellation?: boolean;
  cancellableStatuses?: string[];
  isAcceptingOrders: boolean;
  closureReason: string | null;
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

export interface UpsellCouponMilestone {
  code: string;
  title: string;
  description: string;
  discountType: "PERCENTAGE" | "FLAT";
  discountValue: number;
  maxDiscountAmount: number | null;
  minOrderAmount: number;
  isFirstOrderOnly: boolean;
}

export interface CartUpsellsResponse {
  delivery: {
    freeDeliveryThreshold: number;
    deliveryFee: number;
    minOrderAmount: number;
  };
  activeCoupons: UpsellCouponMilestone[];
  suggestions: Product[];
}
