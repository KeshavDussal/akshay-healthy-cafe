import type { CustomerAddress } from "./auth";
import type { OrderRecord, OrderStatusHistoryEntry } from "./order";
import type { CustomerReview, DietType } from "./storefront";

export type AdminCustomerStatusFilter = "ALL" | "ACTIVE" | "BLOCKED";
export type AdminCustomerSegmentFilter = "ALL" | "REPEAT" | "ONE_TIME" | "NO_ORDERS";
export type AdminCustomerSortOption = "newest" | "spent_desc" | "orders_desc" | "name_asc";

export interface AdminCustomerProfileInfo {
  dietPreference: DietType | null;
  deliveryInstructions: string | null;
  whatsappOptIn: boolean;
  updatedAt?: string;
}

export interface AdminCustomerListItem {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  isBlocked: boolean;
  createdAt: string;
  updatedAt: string;
  profile: AdminCustomerProfileInfo | null;
  addressCount: number;
  totalOrdersCount: number;
  eligibleOrdersCount: number;
  cancelledOrdersCount: number;
  totalSpent: number;
  settledSpent: number;
  averageOrderValue: number;
  isRepeatCustomer: boolean;
  lastOrderAt: string | null;
}

export interface AdminCustomersResponse {
  items: AdminCustomerListItem[];
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
  counts: {
    total: number;
    active: number;
    blocked: number;
    repeat: number;
  };
}

export interface AdminCustomerOrder extends OrderRecord {
  statusHistory: OrderStatusHistoryEntry[];
}

export interface AdminCustomerDetail {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  isBlocked: boolean;
  createdAt: string;
  updatedAt: string;
  profile: AdminCustomerProfileInfo | null;
  addresses: CustomerAddress[];
  orders: AdminCustomerOrder[];
  feedbackReviews: Array<CustomerReview & { isFeatured: boolean; createdAt: string }>;
  orderFeedbackNotes: Array<{
    orderNumber: string;
    placedAt: string;
    deliveryInstructions: string | null;
    cancellationRequestReason: string | null;
  }>;
  totalOrdersCount: number;
  eligibleOrdersCount: number;
  cancelledOrdersCount: number;
  totalSpent: number;
  settledSpent: number;
  averageOrderValue: number;
  isRepeatCustomer: boolean;
  lastOrderAt: string | null;
}
