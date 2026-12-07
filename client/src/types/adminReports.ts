import type { ExpenseCategory } from "./adminExpenses";
import type { OrderStatus, PaymentMethod, PaymentStatus } from "./order";

export type ReportsRangePreset = "today" | "7d" | "30d" | "month" | "90d" | "custom";

export type ExportableReportType =
  | "daily-sales"
  | "weekly-sales"
  | "monthly-sales"
  | "product-sales"
  | "order-revenue"
  | "customer-purchases"
  | "payments"
  | "expenses"
  | "pnl"
  | "inventory-consumption";

export interface DailySalesReportRow {
  date: string;
  eligibleOrders: number;
  excludedOrders: number;
  completedOrders: number;
  pendingOrders: number;
  grossSales: number;
  discountsAndCoupons: number;
  deliveryFees: number;
  netSales: number;
  collectedPaidSales: number;
  excludedAmount: number;
  expenses: number;
}

export interface WeeklySalesReportRow {
  weekStart: string;
  weekEnd: string;
  eligibleOrders: number;
  excludedOrders: number;
  netSales: number;
  collectedPaidSales: number;
  expenses: number;
}

export interface MonthlySalesReportRow {
  month: string;
  label: string;
  eligibleOrders: number;
  excludedOrders: number;
  netSales: number;
  collectedPaidSales: number;
  expenses: number;
}

export interface ProductSalesReportRow {
  key: string;
  productId: string | null;
  productName: string;
  productSlug: string;
  unitsSold: number;
  orderAppearances: number;
  grossAmount: number;
  netRevenue: number;
  revenueSharePct: number;
  estimatedUnitCost: number | null;
  estimatedCostTotal: number;
  estimatedProfit: number | null;
  estimatedMarginPct: number | null;
}

export interface OrderRevenueReportRow {
  id: string;
  orderNumber: string;
  placedAt: string;
  dateKey: string;
  customerName: string;
  customerEmail: string;
  status: OrderStatus;
  fulfillmentType: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  subtotal: number;
  couponCode: string | null;
  couponDiscount: number;
  deliveryFee: number;
  totalAmount: number;
  recognizedRevenue: number;
  eligibleForRevenue: boolean;
  excludedReason: string | null;
}

export interface CustomerPurchaseReportRow {
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  eligibleOrders: number;
  excludedOrders: number;
  totalSpent: number;
  settledPaidSpent: number;
  couponSavings: number;
  avgOrderValue: number;
  lastOrderAt: string;
}

export interface PaymentMethodReportRow {
  paymentMethod: PaymentMethod;
  totalOrders: number;
  eligibleOrders: number;
  eligibleAmount: number;
  paidAmount: number;
  pendingAmount: number;
  failedOrRefundedCount: number;
  failedOrRefundedAmount: number;
}

export interface PaymentStatusReportRow {
  paymentStatus: PaymentStatus;
  count: number;
  amount: number;
}

export interface ExpenseCategoryReportRow {
  category: ExpenseCategory;
  label: string;
  amount: number;
  count: number;
  sharePct: number;
}

export interface InventoryConsumptionReportRow {
  ingredientId: string;
  name: string;
  category: string;
  unit: string;
  currentStock: number;
  minThreshold: number;
  consumedQty: number;
  wastageQty: number;
  addedQty: number;
  adjustmentQty: number;
  movementCount: number;
  estimatedConsumedValue: number;
  wastageCost: number;
  isLowStock: boolean;
}

export interface AdminReportsResponse {
  dateRange: {
    preset: ReportsRangePreset;
    startDate: string;
    endDate: string;
  };
  summary: {
    recognizedOrderRevenue: number;
    collectedSubscriptionRevenue: number;
    totalRecognizedRevenue: number;
    collectedPaidOrderRevenue: number;
    pendingCollectionOrderRevenue: number;
    eligibleOrdersCount: number;
    excludedOrdersCount: number;
    excludedOrderAmount: number;
    averageOrderValue: number;
    totalDiscountsAndCoupons: number;
    actualBusinessExpenses: number;
    expenseEntriesCount: number;
    estimatedNetProfit: number;
    estimatedProfitMarginPct: number;
    totalInventoryConsumedValue: number;
    totalInventoryWastageCost: number;
    totalInventoryPurchaseSpend: number;
    exclusionsBreakdown: {
      cancelledCount: number;
      rejectedCount: number;
      failedPaymentCount: number;
      refundedPaymentCount: number;
    };
    financialPolicyNote: string;
  };
  dailySales: DailySalesReportRow[];
  weeklySales: WeeklySalesReportRow[];
  monthlySales: MonthlySalesReportRow[];
  productSales: ProductSalesReportRow[];
  orderWiseRevenue: OrderRevenueReportRow[];
  customerPurchases: CustomerPurchaseReportRow[];
  paymentReport: {
    byMethod: PaymentMethodReportRow[];
    byStatus: PaymentStatusReportRow[];
  };
  expenseReport: {
    totalActualExpenses: number;
    byCategory: ExpenseCategoryReportRow[];
    items: Array<{
      id: string;
      title: string;
      category: ExpenseCategory;
      amount: number;
      expenseDate: string;
      vendorName: string | null;
    }>;
  };
  profitAndLoss: {
    recognizedOrderRevenue: number;
    collectedSubscriptionRevenue: number;
    totalRevenue: number;
    actualExpensesByCategory: ExpenseCategoryReportRow[];
    totalActualExpenses: number;
    estimatedNetProfit: number;
    estimatedProfitMarginPct: number;
  };
  inventoryConsumption: InventoryConsumptionReportRow[];
}
