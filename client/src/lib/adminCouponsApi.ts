import { api } from "./api";
import type {
  AdminCouponDetailResponse,
  AdminCouponRecord,
  AdminCouponsResponse,
  CouponDiscountType,
  CouponFormPayload,
  CouponLifecycleStatus,
} from "../types/adminCoupons";

export function fetchAdminCoupons(params?: {
  search?: string;
  status?: "ALL" | CouponLifecycleStatus;
  discountType?: "ALL" | CouponDiscountType;
}): Promise<AdminCouponsResponse> {
  const qs = new URLSearchParams();
  if (params?.search?.trim()) qs.set("search", params.search.trim());
  if (params?.status && params.status !== "ALL") qs.set("status", params.status);
  if (params?.discountType && params.discountType !== "ALL") {
    qs.set("discountType", params.discountType);
  }
  const query = qs.toString();
  return api.get<AdminCouponsResponse>(`/admin/coupons${query ? `?${query}` : ""}`);
}

export function fetchAdminCouponDetails(id: string): Promise<AdminCouponDetailResponse> {
  return api.get<AdminCouponDetailResponse>(`/admin/coupons/${encodeURIComponent(id)}`);
}

export function createAdminCoupon(
  payload: CouponFormPayload
): Promise<{ message: string; coupon: AdminCouponRecord }> {
  return api.post<{ message: string; coupon: AdminCouponRecord }>("/admin/coupons", payload);
}

export function updateAdminCoupon(
  id: string,
  payload: Partial<CouponFormPayload>
): Promise<{ message: string; coupon: AdminCouponRecord }> {
  return api.patch<{ message: string; coupon: AdminCouponRecord }>(
    `/admin/coupons/${encodeURIComponent(id)}`,
    payload
  );
}

export function toggleAdminCoupon(
  id: string,
  isActive?: boolean
): Promise<{ message: string; coupon: AdminCouponRecord }> {
  return api.patch<{ message: string; coupon: AdminCouponRecord }>(
    `/admin/coupons/${encodeURIComponent(id)}/toggle`,
    isActive === undefined ? {} : { isActive }
  );
}
