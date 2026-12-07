export type ExpenseCategory =
  | "INGREDIENTS"
  | "PACKAGING"
  | "PREPARATION"
  | "DELIVERY"
  | "MARKETING"
  | "UTILITIES_RENT"
  | "OTHER";

export type ExpenseDatePreset = "7d" | "30d" | "month" | "all" | "custom";

export interface BusinessExpenseRecord {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  expenseDate: string;
  description: string | null;
  vendorName: string | null;
  paymentMethod: string | null;
  receiptUrl: string | null;
  receiptReference: string | null;
  recordedById: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProductProfitabilityRow {
  productId: string;
  productName: string;
  productSlug: string;
  categoryName: string;
  dietType: string;
  isActive: boolean;
  sellingPrice: number;
  basePrice: number;
  discountedPrice: number | null;
  hasCostProfile: boolean;
  ingredientCost: number;
  packagingCost: number;
  preparationCost: number;
  deliveryAllocation: number;
  otherCost: number;
  totalEstimatedCost: number;
  estimatedContribution: number;
  profitMarginPct: number;
  notes: string | null;
  updatedAt: string | null;
}

export interface ExpenseCategoryBreakdownItem {
  category: ExpenseCategory;
  label: string;
  amount: number;
  count: number;
  sharePct: number;
}

export interface DailyExpenseReportPoint {
  date: string;
  expenses: number;
  revenue: number;
  netOperatingProfit: number;
}

export interface AdminExpensesDashboardResponse {
  dateRange: {
    startDate: string;
    endDate: string;
    preset: ExpenseDatePreset;
  };
  expenses: BusinessExpenseRecord[];
  report: {
    actualLedger: {
      totalActualExpenses: number;
      expenseCount: number;
      recognizedRevenue: number;
      validOrdersCount: number;
      netOperatingProfit: number;
      operatingMarginPct: number;
      categoryBreakdown: ExpenseCategoryBreakdownItem[];
      dailySeries: DailyExpenseReportPoint[];
    };
    estimatedProductUnitBenchmark: {
      includedInActualExpenses: false;
      doubleCountingPrevented: true;
      unitsSoldWithCostProfile: number;
      revenueCoveredByCostProfiles: number;
      estimatedTotalProductCosts: number;
      estimatedTotalContribution: number;
      estimatedAverageMarginPct: number;
      note: string;
    };
  };
  productProfitability: ProductProfitabilityRow[];
  categoryMeta: Record<
    ExpenseCategory,
    { label: string; description: string; isDirectCostCategory: boolean }
  >;
}

export interface ExpenseFormPayload {
  title: string;
  category: ExpenseCategory;
  amount: number;
  expenseDate: string;
  description: string | null;
  vendorName: string | null;
  paymentMethod: string | null;
  receiptUrl: string | null;
  receiptReference: string | null;
}

export interface ProductCostProfilePayload {
  ingredientCost: number;
  packagingCost: number;
  preparationCost: number;
  deliveryAllocation: number;
  otherCost: number;
  notes: string | null;
}
