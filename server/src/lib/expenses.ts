import { ExpenseCategory, OrderStatus, PaymentStatus } from "@prisma/client";
import { AppError } from "../middleware/errorHandler.js";

export const EXPENSE_CATEGORY_META: Record<
  ExpenseCategory,
  { label: string; description: string; isDirectCostCategory: boolean }
> = {
  INGREDIENTS: {
    label: "Ingredients",
    description: "Produce, grains, dairy, oils & raw kitchen pantry purchases",
    isDirectCostCategory: true,
  },
  PACKAGING: {
    label: "Packaging",
    description: "Pizza boxes, glass jars, tamper seals, bags & cutlery",
    isDirectCostCategory: true,
  },
  PREPARATION: {
    label: "Preparation",
    description: "Cooking gas, prep power, consumables & kitchen helpers",
    isDirectCostCategory: true,
  },
  DELIVERY: {
    label: "Delivery",
    description: "Rider payouts, fuel allowances & thermal delivery bags",
    isDirectCostCategory: true,
  },
  MARKETING: {
    label: "Marketing",
    description: "Local flyers, social promos & tasting campaigns",
    isDirectCostCategory: false,
  },
  UTILITIES_RENT: {
    label: "Utilities & Rent",
    description: "Kitchen rent, electricity, water & broadband",
    isDirectCostCategory: false,
  },
  OTHER: {
    label: "Other Expenses",
    description: "Licenses, maintenance & miscellaneous business expenses",
    isDirectCostCategory: false,
  },
};

export const ALL_EXPENSE_CATEGORIES = Object.keys(EXPENSE_CATEGORY_META) as ExpenseCategory[];

export function getIstDateKey(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function resolveExpenseDateRange(params: {
  preset?: "7d" | "30d" | "month" | "all" | "custom";
  startDate?: string;
  endDate?: string;
  now?: Date;
}): { startDate: string; endDate: string; preset: string } {
  const now = params.now ?? new Date();
  const todayStr = getIstDateKey(now);

  if (params.startDate && params.endDate) {
    if (params.startDate > params.endDate) {
      throw new AppError("Start date cannot be later than end date.", 400);
    }
    return {
      startDate: params.startDate,
      endDate: params.endDate,
      preset: "custom",
    };
  }

  const preset = params.preset ?? "30d";
  if (preset === "7d") {
    return {
      startDate: getIstDateKey(new Date(now.getTime() - 6 * 86400000)),
      endDate: todayStr,
      preset,
    };
  }

  if (preset === "month") {
    return {
      startDate: `${todayStr.slice(0, 8)}01`,
      endDate: todayStr,
      preset,
    };
  }

  if (preset === "all") {
    return {
      startDate: "2020-01-01",
      endDate: todayStr,
      preset,
    };
  }

  return {
    startDate: getIstDateKey(new Date(now.getTime() - 29 * 86400000)),
    endDate: todayStr,
    preset: "30d",
  };
}

export function roundOneDecimal(val: number): number {
  return Math.round(val * 10) / 10;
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
  updatedAt: Date | null;
}

export function computeProductProfitabilityRow(product: {
  id: string;
  name: string;
  slug: string;
  dietType: string;
  isActive: boolean;
  basePrice: number;
  discountedPrice: number | null;
  category: { name: string };
  variants: Array<{ price: number; discountedPrice: number | null; isDefault: boolean }>;
  costProfile: {
    ingredientCost: number;
    packagingCost: number;
    preparationCost: number;
    deliveryAllocation: number;
    otherCost: number;
    notes: string | null;
    updatedAt: Date;
  } | null;
}): ProductProfitabilityRow {
  const defaultVariant = product.variants.find((v) => v.isDefault) ?? product.variants[0] ?? null;

  const sellingPrice = defaultVariant
    ? (defaultVariant.discountedPrice ?? defaultVariant.price)
    : (product.discountedPrice ?? product.basePrice);

  const cp = product.costProfile;
  const ingredientCost = cp?.ingredientCost ?? 0;
  const packagingCost = cp?.packagingCost ?? 0;
  const preparationCost = cp?.preparationCost ?? 0;
  const deliveryAllocation = cp?.deliveryAllocation ?? 0;
  const otherCost = cp?.otherCost ?? 0;

  const totalEstimatedCost =
    ingredientCost + packagingCost + preparationCost + deliveryAllocation + otherCost;

  // Formula: Selling price - ingredients - packaging - preparation - delivery allocation - other applicable costs
  const estimatedContribution = sellingPrice - totalEstimatedCost;
  const profitMarginPct =
    sellingPrice > 0 ? roundOneDecimal((estimatedContribution / sellingPrice) * 100) : 0;

  return {
    productId: product.id,
    productName: product.name,
    productSlug: product.slug,
    categoryName: product.category.name,
    dietType: product.dietType,
    isActive: product.isActive,
    sellingPrice,
    basePrice: defaultVariant ? defaultVariant.price : product.basePrice,
    discountedPrice: defaultVariant ? defaultVariant.discountedPrice : product.discountedPrice,
    hasCostProfile: Boolean(cp),
    ingredientCost,
    packagingCost,
    preparationCost,
    deliveryAllocation,
    otherCost,
    totalEstimatedCost,
    estimatedContribution,
    profitMarginPct,
    notes: cp?.notes ?? null,
    updatedAt: cp?.updatedAt ?? null,
  };
}

export function buildDateBasedExpenseReport(params: {
  expenses: Array<{
    id: string;
    category: ExpenseCategory;
    amount: number;
    expenseDate: string;
  }>;
  orders: Array<{
    placedAt: Date;
    status: OrderStatus;
    paymentStatus: PaymentStatus;
    totalAmount: number;
    items: Array<{
      productId: string | null;
      quantity: number;
      lineTotal: number;
    }>;
  }>;
  profitabilityRows: ProductProfitabilityRow[];
}) {
  const { expenses, orders, profitabilityRows } = params;

  const categoryTotals = new Map<ExpenseCategory, { amount: number; count: number }>();
  for (const cat of ALL_EXPENSE_CATEGORIES) {
    categoryTotals.set(cat, { amount: 0, count: 0 });
  }

  const dailyMap = new Map<
    string,
    { date: string; expenses: number; revenue: number; netOperatingProfit: number }
  >();

  let totalActualExpenses = 0;
  for (const exp of expenses) {
    totalActualExpenses += exp.amount;
    const bucket = categoryTotals.get(exp.category)!;
    bucket.amount += exp.amount;
    bucket.count += 1;

    const dayRow = dailyMap.get(exp.expenseDate) ?? {
      date: exp.expenseDate,
      expenses: 0,
      revenue: 0,
      netOperatingProfit: 0,
    };
    dayRow.expenses += exp.amount;
    dailyMap.set(exp.expenseDate, dayRow);
  }

  const validOrders = orders.filter(
    (o) =>
      o.status !== OrderStatus.CANCELLED &&
      o.status !== OrderStatus.REJECTED &&
      o.paymentStatus !== PaymentStatus.FAILED
  );

  const profMap = new Map(profitabilityRows.map((p) => [p.productId, p]));
  let totalRecognizedRevenue = 0;
  let unitsSoldWithCostProfile = 0;
  let estimatedUnitCostBenchmark = 0;
  let estimatedContributionBenchmark = 0;
  let revenueCoveredByCostProfiles = 0;

  for (const order of validOrders) {
    totalRecognizedRevenue += order.totalAmount;
    const dayKey = getIstDateKey(order.placedAt);
    const dayRow = dailyMap.get(dayKey) ?? {
      date: dayKey,
      expenses: 0,
      revenue: 0,
      netOperatingProfit: 0,
    };
    dayRow.revenue += order.totalAmount;
    dailyMap.set(dayKey, dayRow);

    for (const item of order.items) {
      if (!item.productId) continue;
      const prof = profMap.get(item.productId);
      if (prof && prof.hasCostProfile) {
        unitsSoldWithCostProfile += item.quantity;
        estimatedUnitCostBenchmark += prof.totalEstimatedCost * item.quantity;
        estimatedContributionBenchmark += item.lineTotal - prof.totalEstimatedCost * item.quantity;
        revenueCoveredByCostProfiles += item.lineTotal;
      }
    }
  }

  const categoryBreakdown = ALL_EXPENSE_CATEGORIES.map((cat) => {
    const entry = categoryTotals.get(cat)!;
    return {
      category: cat,
      label: EXPENSE_CATEGORY_META[cat].label,
      amount: entry.amount,
      count: entry.count,
      sharePct:
        totalActualExpenses > 0 ? roundOneDecimal((entry.amount / totalActualExpenses) * 100) : 0,
    };
  });

  const dailySeries = Array.from(dailyMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({
      ...d,
      netOperatingProfit: d.revenue - d.expenses,
    }));

  // IMPORTANT: Actual P&L ONLY subtracts recorded BusinessExpense records from revenue,
  // keeping actual expenses strictly separate from per-product estimated costs to prevent double counting.
  const actualNetOperatingProfit = totalRecognizedRevenue - totalActualExpenses;
  const actualOperatingMarginPct =
    totalRecognizedRevenue > 0
      ? roundOneDecimal((actualNetOperatingProfit / totalRecognizedRevenue) * 100)
      : 0;

  return {
    actualLedger: {
      totalActualExpenses,
      expenseCount: expenses.length,
      recognizedRevenue: totalRecognizedRevenue,
      validOrdersCount: validOrders.length,
      netOperatingProfit: actualNetOperatingProfit,
      operatingMarginPct: actualOperatingMarginPct,
      categoryBreakdown,
      dailySeries,
    },
    estimatedProductUnitBenchmark: {
      includedInActualExpenses: false as const,
      doubleCountingPrevented: true as const,
      unitsSoldWithCostProfile,
      revenueCoveredByCostProfiles,
      estimatedTotalProductCosts: estimatedUnitCostBenchmark,
      estimatedTotalContribution: estimatedContributionBenchmark,
      estimatedAverageMarginPct:
        revenueCoveredByCostProfiles > 0
          ? roundOneDecimal((estimatedContributionBenchmark / revenueCoveredByCostProfiles) * 100)
          : 0,
      note: "Estimated per-product unit costs are kept separate from recorded Business Expenses so kitchen outlays are never double-counted in actual net profit.",
    },
  };
}
