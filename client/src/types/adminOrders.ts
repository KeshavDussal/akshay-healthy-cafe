import type { OrderRecord, OrderStatus, OrderStatusHistoryEntry, PaymentStatus } from "./order";

export type AdminOrderStatusFilter =
  | "ALL"
  | "ACTIVE"
  | "PLACED"
  | "ACCEPTED"
  | "PREPARING"
  | "READY_FOR_DELIVERY"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED"
  | "REJECTED"
  | "CANCELLATION_REQUESTED";

export type AdminPaymentStatusFilter = "ALL" | PaymentStatus;

export interface AdminCustomerAccountSummary {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  isBlocked: boolean;
  createdAt: string;
  totalOrdersCount: number;
}

export interface AdminOrderRecord extends OrderRecord {
  internalNotes: string | null;
  rejectionReason: string | null;
  cancellationRequestStatus: "PENDING" | "APPROVED" | "DECLINED" | null;
  cancellationRequestReason: string | null;
  cancellationRequestedAt: string | null;
  cancellationResolvedNote: string | null;
  statusHistory: OrderStatusHistoryEntry[];
  customerAccount: AdminCustomerAccountSummary | null;
  allowedNextStatuses: OrderStatus[];
}

export interface AdminOrderCounts {
  all: number;
  active: number;
  placed: number;
  accepted: number;
  preparing: number;
  readyForDelivery: number;
  outForDelivery: number;
  delivered: number;
  cancelled: number;
  rejected: number;
  cancellationRequests: number;
}

export interface AdminOrdersResponse {
  items: AdminOrderRecord[];
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
  counts: AdminOrderCounts;
}
