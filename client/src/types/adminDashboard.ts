import type { OrderStatus, PaymentStatus } from "./order";
import type { DietType } from "./storefront";

export type DashboardPreset = "7d" | "30d" | "month" | "custom";

export interface DashboardQueryParams {
  preset?: DashboardPreset;
  startDate?: string;
  endDate?: string;
  month?: string;
}

export interface DailySalesPoint {
  date: string;
  label: string;
  revenue: number;
  collectedRevenue: number;
  orderCount: number;
  cancelledCount: number;
}

export interface BestsellingProductRow {
  productId: string | null;
  productName: string;
  productSlug: string;
  imageUrl: string;
  dietType: DietType;
  quantitySold: number;
  revenue: number;
  orderCount: number;
}

export interface CustomerActivityItem {
  id: string;
  type: "ORDER_PLACED" | "ORDER_DELIVERED" | "ORDER_CANCELLED" | "CUSTOMER_REGISTERED";
  customerName: string;
  customerEmail: string;
  orderNumber: string | null;
  orderStatus: OrderStatus | null;
  paymentStatus: PaymentStatus | null;
  amount: number | null;
  itemCount: number | null;
  timestamp: string;
}

export interface AdminDashboardResponse {
  filters: {
    preset: DashboardPreset;
    startDate: string;
    endDate: string;
    month: string;
    monthLabel: string;
    todayDate: string;
    timezone: string;
  };
  metrics: {
    todaysOrders: number;
    todaysCancelledOrders: number;
    todaysSales: number;
    todaysCollectedSales: number;
    pendingOrders: number;
    completedOrders: number;
    completedOrdersInRange: number;
    monthlyRevenue: number;
    monthlyCollectedRevenue: number;
    monthlyOrders: number;
    monthlyExcludedOrders: number;
    totalCustomers: number;
    activeCustomers: number;
    newCustomersInRange: number;
  };
  revenuePolicyNote: string;
  rangeSummary: {
    ordersCount: number;
    completedCount: number;
    pendingCount: number;
    cancelledOrRejectedCount: number;
    revenue: number;
    collectedRevenue: number;
    excludedAmount: number;
    paidOrdersCount: number;
    pendingPaymentOrdersCount: number;
    failedOrRefundedOrdersCount: number;
  };
  dailySales: DailySalesPoint[];
  bestsellers: BestsellingProductRow[];
  recentActivity: CustomerActivityItem[];
}
