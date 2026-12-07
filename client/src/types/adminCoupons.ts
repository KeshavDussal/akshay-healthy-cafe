import type { DietType } from "./storefront";

export type CouponDiscountType = "PERCENTAGE" | "FLAT";

export type CouponLifecycleStatus = "ACTIVE" | "SCHEDULED" | "EXPIRED" | "DISABLED" | "EXHAUSTED";

export interface CouponSelectableProduct {
  id: string;
  name: string;
  slug: string;
  dietType: DietType;
  price?: number;
  categoryName?: string;
  isActive?: boolean;
}

export interface AdminCouponRecord {
  id: string;
  code: string;
  title: string;
  description: string | null;
  discountType: CouponDiscountType;
  discountValue: number;
  maxDiscountAmount: number | null;
  minOrderAmount: number;
  isFirstOrderOnly: boolean;
  usageLimit: number | null;
  perUserLimit: number | null;
  usageCount: number;
  recordedUsagesCount: number;
  totalDiscountGranted: number;
  startsAt: string | null;
  expiresAt: string | null;
  isActive: boolean;
  isStackable: boolean;
  lifecycleStatus: CouponLifecycleStatus;
  productSpecific: boolean;
  applicableProducts: CouponSelectableProduct[];
  createdAt: string;
  updatedAt: string;
}

export interface AdminCouponsSummary {
  totalCoupons: number;
  activeCoupons: number;
  scheduledCoupons: number;
  expiredCoupons: number;
  disabledCoupons: number;
  totalRedemptions: number;
  totalDiscountGranted: number;
}

export interface AdminCouponsResponse {
  items: AdminCouponRecord[];
  summary: AdminCouponsSummary;
  products: CouponSelectableProduct[];
}

export interface AdminCouponUsageRecord {
  id: string;
  couponId: string;
  userId: string;
  orderId: string;
  orderNumber: string;
  discountAmount: number;
  usedAt: string;
  user: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
  };
  order: {
    id: string;
    orderNumber: string;
    status: string;
    subtotal: number;
    totalAmount: number;
    placedAt: string;
  };
}

export interface AdminCouponDetailResponse {
  coupon: AdminCouponRecord;
  usages: AdminCouponUsageRecord[];
}

export interface CouponFormPayload {
  code: string;
  title: string;
  description: string | null;
  discountType: CouponDiscountType;
  discountValue: number;
  maxDiscountAmount: number | null;
  minOrderAmount: number;
  isFirstOrderOnly: boolean;
  usageLimit: number | null;
  perUserLimit: number | null;
  startsAt: string | null;
  expiresAt: string | null;
  isActive: boolean;
  productIds: string[];
}
