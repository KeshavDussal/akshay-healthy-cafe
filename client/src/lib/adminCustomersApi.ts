import { api } from "./api";
import type {
  AdminCustomerDetail,
  AdminCustomerSegmentFilter,
  AdminCustomerSortOption,
  AdminCustomersResponse,
  AdminCustomerStatusFilter,
} from "../types/adminCustomers";

export function fetchAdminCustomers(params?: {
  page?: number;
  limit?: number;
  search?: string;
  status?: AdminCustomerStatusFilter;
  segment?: AdminCustomerSegmentFilter;
  sort?: AdminCustomerSortOption;
}): Promise<AdminCustomersResponse> {
  const qs = new URLSearchParams();
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  if (params?.search?.trim()) qs.set("search", params.search.trim());
  if (params?.status && params.status !== "ALL") qs.set("status", params.status);
  if (params?.segment && params.segment !== "ALL") qs.set("segment", params.segment);
  if (params?.sort) qs.set("sort", params.sort);
  const query = qs.toString();
  return api.get<AdminCustomersResponse>(`/admin/customers${query ? `?${query}` : ""}`);
}

export function fetchAdminCustomerDetail(id: string): Promise<{ customer: AdminCustomerDetail }> {
  return api.get<{ customer: AdminCustomerDetail }>(`/admin/customers/${encodeURIComponent(id)}`);
}

export function toggleAdminCustomerBlock(
  id: string,
  isBlocked: boolean
): Promise<{
  message: string;
  customer: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    isBlocked: boolean;
  };
}> {
  return api.patch(`/admin/customers/${encodeURIComponent(id)}/status`, { isBlocked });
}
