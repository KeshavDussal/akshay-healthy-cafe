import {
  ExpenseCategory,
  InventoryUnit,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  StockMovementType,
} from "@prisma/client";
import {
  getIstDateKey,
  isRevenueEligibleOrder,
  istDateRangeToUtc,
  PENDING_ORDER_STATUSES,
} from "./adminDashboard.js";
import { EXPENSE_CATEGORY_META, roundOneDecimal } from "./expenses.js";
import { AppError } from "../middleware/errorHandler.js";

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MAX_REPORT_RANGE_DAYS = 366;

export type ReportsRangePreset = "today" | "7d" | "30d" | "month" | "90d" | "custom";

export function addDaysKey(dateKey: string, delta: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

export function enumerateDateKeysRange(startKey: string, endKey: string): string[] {
  const out: string[] = [];
  let cursor = startKey;
  while (cursor <= endKey && out.length <= MAX_REPORT_RANGE_DAYS) {
    out.push(cursor);
    cursor = addDaysKey(cursor, 1);
  }
  return out;
}

export function getWeekStartMondayKey(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Sun..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diffToMon);
  return dt.toISOString().slice(0, 10);
}

export function resolveAnalyticsDateRange(
  params: {
    preset?: ReportsRangePreset;
    startDate?: string;
    endDate?: string;
  },
  now = new Date()
) {
  const todayKey = getIstDateKey(now);
  const preset: ReportsRangePreset = params.preset ?? "30d";

  let startDate: string;
  let endDate: string;

  if (preset === "custom" || (params.startDate && params.endDate)) {
    if (!params.startDate || !params.endDate) {
      throw new AppError("Custom date filter requires both startDate and endDate.", 400);
    }
    if (!DATE_KEY_REGEX.test(params.startDate) || !DATE_KEY_REGEX.test(params.endDate)) {
      throw new AppError("Dates must use YYYY-MM-DD format.", 400);
    }
    if (params.startDate > params.endDate) {
      throw new AppError("startDate cannot be later than endDate.", 400);
    }
    startDate = params.startDate;
    endDate = params.endDate;
  } else if (preset === "today") {
    startDate = todayKey;
    endDate = todayKey;
  } else if (preset === "7d") {
    startDate = addDaysKey(todayKey, -6);
    endDate = todayKey;
  } else if (preset === "month") {
    startDate = `${todayKey.slice(0, 8)}01`;
    endDate = todayKey;
  } else if (preset === "90d") {
    startDate = addDaysKey(todayKey, -89);
    endDate = todayKey;
  } else {
    startDate = addDaysKey(todayKey, -29);
    endDate = todayKey;
  }

  const startMs = new Date(`${startDate}T00:00:00Z`).getTime();
  const endMs = new Date(`${endDate}T00:00:00Z`).getTime();
  if (Math.floor((endMs - startMs) / 86400000) + 1 > MAX_REPORT_RANGE_DAYS) {
    throw new AppError(`Report range cannot exceed ${MAX_REPORT_RANGE_DAYS} days.`, 400);
  }

  const { startUtc, endUtc } = istDateRangeToUtc(startDate, endDate);
  return { preset, startDate, endDate, startUtc, endUtc };
}

export interface AnalyticsOrderInput {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  status: OrderStatus;
  fulfillmentType: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  originalSubtotal: number;
  discountSavings: number;
  couponCode: string | null;
  couponDiscount: number;
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  placedAt: Date;
  items: Array<{
    productId: string | null;
    productName: string;
    productSlug: string;
    quantity: number;
    unitOriginalPrice: number;
    unitPrice: number;
    lineTotal: number;
  }>;
}

export interface AnalyticsExpenseInput {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  expenseDate: string;
  vendorName: string | null;
}

export interface AnalyticsStockMovementInput {
  id: string;
  ingredientId: string;
  type: StockMovementType;
  quantityDelta: number;
  totalCost: number | null;
  createdAt: Date;
  ingredient: {
    id: string;
    name: string;
    category: string;
    unit: InventoryUnit;
    currentStock: number;
    minThreshold: number;
    costPerUnit: number | null;
  };
}

export interface AnalyticsSubscriptionPaymentInput {
  id: string;
  amount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paidAt: Date | null;
  createdAt: Date;
}

export function buildComprehensiveAnalyticsReport(params: {
  startDate: string;
  endDate: string;
  preset: ReportsRangePreset;
  orders: AnalyticsOrderInput[];
  expenses: AnalyticsExpenseInput[];
  stockMovements: AnalyticsStockMovementInput[];
  subscriptionPayments: AnalyticsSubscriptionPaymentInput[];
  productCostMap: Map<string, number>;
}) {
  const {
    startDate,
    endDate,
    preset,
    orders,
    expenses,
    stockMovements,
    subscriptionPayments,
    productCostMap,
  } = params;

  const dateKeys = enumerateDateKeysRange(startDate, endDate);

  // Daily Sales Map
  const dailyMap = new Map<
    string,
    {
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
  >();

  for (const key of dateKeys) {
    dailyMap.set(key, {
      date: key,
      eligibleOrders: 0,
      excludedOrders: 0,
      completedOrders: 0,
      pendingOrders: 0,
      grossSales: 0,
      discountsAndCoupons: 0,
      deliveryFees: 0,
      netSales: 0,
      collectedPaidSales: 0,
      excludedAmount: 0,
      expenses: 0,
    });
  }

  // Weekly & Monthly Sales Maps
  const weeklyMap = new Map<
    string,
    {
      weekStart: string;
      weekEnd: string;
      eligibleOrders: number;
      excludedOrders: number;
      netSales: number;
      collectedPaidSales: number;
      expenses: number;
    }
  >();

  const monthlyMap = new Map<
    string,
    {
      month: string;
      label: string;
      eligibleOrders: number;
      excludedOrders: number;
      netSales: number;
      collectedPaidSales: number;
      expenses: number;
    }
  >();

  // Product, Customer, Payment aggregations
  const productMap = new Map<
    string,
    {
      key: string;
      productId: string | null;
      productName: string;
      productSlug: string;
      unitsSold: number;
      orderAppearances: number;
      grossAmount: number;
      netRevenue: number;
      estimatedUnitCost: number | null;
      estimatedCostTotal: number;
    }
  >();

  const customerMap = new Map<
    string,
    {
      userId: string;
      customerName: string;
      customerEmail: string;
      customerPhone: string | null;
      eligibleOrders: number;
      excludedOrders: number;
      totalSpent: number;
      settledPaidSpent: number;
      couponSavings: number;
      lastOrderAt: string;
    }
  >();

  const paymentMethodMap = new Map<
    PaymentMethod,
    {
      paymentMethod: PaymentMethod;
      totalOrders: number;
      eligibleOrders: number;
      eligibleAmount: number;
      paidAmount: number;
      pendingAmount: number;
      failedOrRefundedCount: number;
      failedOrRefundedAmount: number;
    }
  >();
  for (const m of [
    PaymentMethod.CASH_ON_DELIVERY,
    PaymentMethod.UPI_ON_DELIVERY,
    PaymentMethod.ONLINE_RAZORPAY,
  ]) {
    paymentMethodMap.set(m, {
      paymentMethod: m,
      totalOrders: 0,
      eligibleOrders: 0,
      eligibleAmount: 0,
      paidAmount: 0,
      pendingAmount: 0,
      failedOrRefundedCount: 0,
      failedOrRefundedAmount: 0,
    });
  }

  const paymentStatusMap = new Map<
    PaymentStatus,
    { paymentStatus: PaymentStatus; count: number; amount: number }
  >();
  for (const s of Object.values(PaymentStatus)) {
    paymentStatusMap.set(s, { paymentStatus: s, count: 0, amount: 0 });
  }

  let totalEligibleOrders = 0;
  let totalExcludedOrders = 0;
  let totalRecognizedOrderRevenue = 0;
  let totalCollectedPaidOrderRevenue = 0;
  let totalPendingCollectionOrderRevenue = 0;
  let totalExcludedOrderAmount = 0;
  let totalDiscountsAndCoupons = 0;
  let cancelledCount = 0;
  let rejectedCount = 0;
  let failedPaymentCount = 0;
  let refundedPaymentCount = 0;

  const orderWiseRevenue = orders.map((order) => {
    const dateKey = getIstDateKey(order.placedAt);
    const weekStart = getWeekStartMondayKey(dateKey);
    const weekEnd = addDaysKey(weekStart, 6);
    const monthKey = dateKey.slice(0, 7);

    const eligible = isRevenueEligibleOrder(order.status, order.paymentStatus);

    if (order.status === OrderStatus.CANCELLED) cancelledCount += 1;
    if (order.status === OrderStatus.REJECTED) rejectedCount += 1;
    if (order.paymentStatus === PaymentStatus.FAILED) failedPaymentCount += 1;
    if (order.paymentStatus === PaymentStatus.REFUNDED) refundedPaymentCount += 1;

    let excludedReason: string | null = null;
    if (!eligible) {
      const reasons: string[] = [];
      if (order.status === OrderStatus.CANCELLED || order.status === OrderStatus.REJECTED) {
        reasons.push(`Order ${order.status}`);
      }
      if (
        order.paymentStatus === PaymentStatus.FAILED ||
        order.paymentStatus === PaymentStatus.REFUNDED
      ) {
        reasons.push(`Payment ${order.paymentStatus}`);
      }
      excludedReason = reasons.join(" & ");
    }

    const dayRow = dailyMap.get(dateKey);
    if (!weeklyMap.has(weekStart)) {
      weeklyMap.set(weekStart, {
        weekStart,
        weekEnd,
        eligibleOrders: 0,
        excludedOrders: 0,
        netSales: 0,
        collectedPaidSales: 0,
        expenses: 0,
      });
    }
    const weekRow = weeklyMap.get(weekStart)!;

    if (!monthlyMap.has(monthKey)) {
      const label = new Date(`${monthKey}-01T12:00:00.000+05:30`).toLocaleDateString("en-IN", {
        timeZone: "Asia/Kolkata",
        month: "short",
        year: "numeric",
      });
      monthlyMap.set(monthKey, {
        month: monthKey,
        label,
        eligibleOrders: 0,
        excludedOrders: 0,
        netSales: 0,
        collectedPaidSales: 0,
        expenses: 0,
      });
    }
    const monthRow = monthlyMap.get(monthKey)!;

    // Payment stats (track ALL orders so failures/refunds are visible)
    const pmRow = paymentMethodMap.get(order.paymentMethod)!;
    pmRow.totalOrders += 1;
    const psRow = paymentStatusMap.get(order.paymentStatus)!;
    psRow.count += 1;
    psRow.amount += order.totalAmount;

    // Customer row
    const custRow = customerMap.get(order.userId) ?? {
      userId: order.userId,
      customerName: order.customerName,
      customerEmail: order.customerEmail,
      customerPhone: order.customerPhone,
      eligibleOrders: 0,
      excludedOrders: 0,
      totalSpent: 0,
      settledPaidSpent: 0,
      couponSavings: 0,
      lastOrderAt: order.placedAt.toISOString(),
    };
    if (order.placedAt.toISOString() > custRow.lastOrderAt) {
      custRow.lastOrderAt = order.placedAt.toISOString();
    }

    if (eligible) {
      totalEligibleOrders += 1;
      totalRecognizedOrderRevenue += order.totalAmount;
      const orderSavings = order.discountSavings + order.couponDiscount;
      totalDiscountsAndCoupons += orderSavings;

      if (order.paymentStatus === PaymentStatus.PAID) {
        totalCollectedPaidOrderRevenue += order.totalAmount;
        pmRow.paidAmount += order.totalAmount;
        custRow.settledPaidSpent += order.totalAmount;
      } else {
        totalPendingCollectionOrderRevenue += order.totalAmount;
        pmRow.pendingAmount += order.totalAmount;
      }

      pmRow.eligibleOrders += 1;
      pmRow.eligibleAmount += order.totalAmount;

      custRow.eligibleOrders += 1;
      custRow.totalSpent += order.totalAmount;
      custRow.couponSavings += order.couponDiscount;

      if (dayRow) {
        dayRow.eligibleOrders += 1;
        if (order.status === OrderStatus.DELIVERED) dayRow.completedOrders += 1;
        if (PENDING_ORDER_STATUSES.includes(order.status)) dayRow.pendingOrders += 1;
        dayRow.grossSales += order.originalSubtotal;
        dayRow.discountsAndCoupons += orderSavings;
        dayRow.deliveryFees += order.deliveryFee;
        dayRow.netSales += order.totalAmount;
        if (order.paymentStatus === PaymentStatus.PAID) {
          dayRow.collectedPaidSales += order.totalAmount;
        }
      }

      weekRow.eligibleOrders += 1;
      weekRow.netSales += order.totalAmount;
      if (order.paymentStatus === PaymentStatus.PAID) {
        weekRow.collectedPaidSales += order.totalAmount;
      }

      monthRow.eligibleOrders += 1;
      monthRow.netSales += order.totalAmount;
      if (order.paymentStatus === PaymentStatus.PAID) {
        monthRow.collectedPaidSales += order.totalAmount;
      }

      for (const item of order.items) {
        const pKey = item.productId ?? `name:${item.productSlug || item.productName}`;
        const unitCost =
          item.productId && productCostMap.has(item.productId)
            ? productCostMap.get(item.productId)!
            : null;
        const prev = productMap.get(pKey) ?? {
          key: pKey,
          productId: item.productId,
          productName: item.productName,
          productSlug: item.productSlug,
          unitsSold: 0,
          orderAppearances: 0,
          grossAmount: 0,
          netRevenue: 0,
          estimatedUnitCost: unitCost,
          estimatedCostTotal: 0,
        };
        prev.unitsSold += item.quantity;
        prev.orderAppearances += 1;
        prev.grossAmount += item.unitOriginalPrice * item.quantity;
        prev.netRevenue += item.lineTotal;
        if (unitCost !== null) {
          prev.estimatedCostTotal += unitCost * item.quantity;
        }
        productMap.set(pKey, prev);
      }
    } else {
      totalExcludedOrders += 1;
      totalExcludedOrderAmount += order.totalAmount;
      custRow.excludedOrders += 1;

      if (
        order.paymentStatus === PaymentStatus.FAILED ||
        order.paymentStatus === PaymentStatus.REFUNDED
      ) {
        pmRow.failedOrRefundedCount += 1;
        pmRow.failedOrRefundedAmount += order.totalAmount;
      }

      if (dayRow) {
        dayRow.excludedOrders += 1;
        dayRow.excludedAmount += order.totalAmount;
      }
      weekRow.excludedOrders += 1;
      monthRow.excludedOrders += 1;
    }

    customerMap.set(order.userId, custRow);

    return {
      id: order.id,
      orderNumber: order.orderNumber,
      placedAt: order.placedAt.toISOString(),
      dateKey,
      customerName: order.customerName,
      customerEmail: order.customerEmail,
      status: order.status,
      fulfillmentType: order.fulfillmentType,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      subtotal: order.subtotal,
      couponCode: order.couponCode,
      couponDiscount: order.couponDiscount,
      deliveryFee: order.deliveryFee,
      totalAmount: order.totalAmount,
      recognizedRevenue: eligible ? order.totalAmount : 0,
      eligibleForRevenue: eligible,
      excludedReason,
    };
  });

  // Expense aggregations
  const expenseCategoryMap = new Map<ExpenseCategory, { amount: number; count: number }>();
  for (const cat of Object.keys(EXPENSE_CATEGORY_META) as ExpenseCategory[]) {
    expenseCategoryMap.set(cat, { amount: 0, count: 0 });
  }

  let totalActualExpenses = 0;
  for (const exp of expenses) {
    totalActualExpenses += exp.amount;
    const catRow = expenseCategoryMap.get(exp.category)!;
    catRow.amount += exp.amount;
    catRow.count += 1;

    const dRow = dailyMap.get(exp.expenseDate);
    if (dRow) dRow.expenses += exp.amount;

    const wKey = getWeekStartMondayKey(exp.expenseDate);
    if (weeklyMap.has(wKey)) {
      weeklyMap.get(wKey)!.expenses += exp.amount;
    }

    const mKey = exp.expenseDate.slice(0, 7);
    if (monthlyMap.has(mKey)) {
      monthlyMap.get(mKey)!.expenses += exp.amount;
    }
  }

  // Subscription collected payments (excluding failed/refunded)
  const paidSubscriptionPayments = subscriptionPayments.filter(
    (p) => p.paymentStatus === PaymentStatus.PAID
  );
  const collectedSubscriptionRevenue = paidSubscriptionPayments.reduce(
    (sum, p) => sum + p.amount,
    0
  );

  // Final arrays sorted cleanly
  const dailySales = Array.from(dailyMap.values());
  const weeklySales = Array.from(weeklyMap.values()).sort((a, b) =>
    a.weekStart.localeCompare(b.weekStart)
  );
  const monthlySales = Array.from(monthlyMap.values()).sort((a, b) =>
    a.month.localeCompare(b.month)
  );

  const productSales = Array.from(productMap.values())
    .sort((a, b) => b.netRevenue - a.netRevenue)
    .map((p) => {
      const hasCost = p.estimatedUnitCost !== null;
      const estimatedProfit = hasCost ? p.netRevenue - p.estimatedCostTotal : null;
      const estimatedMarginPct =
        hasCost && p.netRevenue > 0
          ? roundOneDecimal(((p.netRevenue - p.estimatedCostTotal) / p.netRevenue) * 100)
          : null;
      return {
        ...p,
        revenueSharePct:
          totalRecognizedOrderRevenue > 0
            ? roundOneDecimal((p.netRevenue / totalRecognizedOrderRevenue) * 100)
            : 0,
        estimatedProfit,
        estimatedMarginPct,
      };
    });

  const customerPurchases = Array.from(customerMap.values())
    .sort((a, b) => b.totalSpent - a.totalSpent)
    .map((c) => ({
      ...c,
      avgOrderValue: c.eligibleOrders > 0 ? Math.round(c.totalSpent / c.eligibleOrders) : 0,
    }));

  const expenseCategories = (Object.keys(EXPENSE_CATEGORY_META) as ExpenseCategory[]).map((cat) => {
    const entry = expenseCategoryMap.get(cat)!;
    return {
      category: cat,
      label: EXPENSE_CATEGORY_META[cat].label,
      amount: entry.amount,
      count: entry.count,
      sharePct:
        totalActualExpenses > 0 ? roundOneDecimal((entry.amount / totalActualExpenses) * 100) : 0,
    };
  });

  // Inventory Consumption aggregation
  const inventoryMap = new Map<
    string,
    {
      ingredientId: string;
      name: string;
      category: string;
      unit: InventoryUnit;
      currentStock: number;
      minThreshold: number;
      consumedQty: number;
      wastageQty: number;
      addedQty: number;
      adjustmentQty: number;
      movementCount: number;
      estimatedConsumedValue: number;
      wastageCost: number;
    }
  >();

  let totalInventoryConsumedValue = 0;
  let totalInventoryWastageCost = 0;
  let totalInventoryPurchaseSpend = 0;

  for (const mv of stockMovements) {
    const ing = mv.ingredient;
    const row = inventoryMap.get(ing.id) ?? {
      ingredientId: ing.id,
      name: ing.name,
      category: ing.category,
      unit: ing.unit,
      currentStock: ing.currentStock,
      minThreshold: ing.minThreshold,
      consumedQty: 0,
      wastageQty: 0,
      addedQty: 0,
      adjustmentQty: 0,
      movementCount: 0,
      estimatedConsumedValue: 0,
      wastageCost: 0,
    };
    row.movementCount += 1;
    const unitCost = ing.costPerUnit ?? 0;

    if (mv.type === StockMovementType.CONSUMPTION) {
      const absQty = Math.abs(mv.quantityDelta);
      row.consumedQty += absQty;
      const val = mv.totalCost ?? Math.round(absQty * unitCost);
      row.estimatedConsumedValue += val;
      totalInventoryConsumedValue += val;
    } else if (mv.type === StockMovementType.WASTAGE) {
      const absQty = Math.abs(mv.quantityDelta);
      row.wastageQty += absQty;
      const val = mv.totalCost ?? Math.round(absQty * unitCost);
      row.wastageCost += val;
      totalInventoryWastageCost += val;
    } else if (mv.type === StockMovementType.ADDITION) {
      row.addedQty += mv.quantityDelta;
      totalInventoryPurchaseSpend += mv.totalCost ?? Math.round(mv.quantityDelta * unitCost);
    } else if (mv.type === StockMovementType.ADJUSTMENT) {
      row.adjustmentQty += mv.quantityDelta;
    }

    inventoryMap.set(ing.id, row);
  }

  const inventoryConsumption = Array.from(inventoryMap.values())
    .map((r) => ({
      ...r,
      consumedQty: roundOneDecimal(r.consumedQty),
      wastageQty: roundOneDecimal(r.wastageQty),
      addedQty: roundOneDecimal(r.addedQty),
      adjustmentQty: roundOneDecimal(r.adjustmentQty),
      isLowStock: r.currentStock <= r.minThreshold,
    }))
    .sort((a, b) => b.consumedQty + b.wastageQty - (a.consumedQty + a.wastageQty));

  const totalCombinedRevenue = totalRecognizedOrderRevenue + collectedSubscriptionRevenue;
  const estimatedNetProfit = totalCombinedRevenue - totalActualExpenses;
  const estimatedProfitMarginPct =
    totalCombinedRevenue > 0
      ? roundOneDecimal((estimatedNetProfit / totalCombinedRevenue) * 100)
      : 0;

  return {
    dateRange: { preset, startDate, endDate },
    summary: {
      recognizedOrderRevenue: totalRecognizedOrderRevenue,
      collectedSubscriptionRevenue,
      totalRecognizedRevenue: totalCombinedRevenue,
      collectedPaidOrderRevenue: totalCollectedPaidOrderRevenue,
      pendingCollectionOrderRevenue: totalPendingCollectionOrderRevenue,
      eligibleOrdersCount: totalEligibleOrders,
      excludedOrdersCount: totalExcludedOrders,
      excludedOrderAmount: totalExcludedOrderAmount,
      averageOrderValue:
        totalEligibleOrders > 0 ? Math.round(totalRecognizedOrderRevenue / totalEligibleOrders) : 0,
      totalDiscountsAndCoupons,
      actualBusinessExpenses: totalActualExpenses,
      expenseEntriesCount: expenses.length,
      estimatedNetProfit,
      estimatedProfitMarginPct,
      totalInventoryConsumedValue,
      totalInventoryWastageCost,
      totalInventoryPurchaseSpend,
      exclusionsBreakdown: {
        cancelledCount,
        rejectedCount,
        failedPaymentCount,
        refundedPaymentCount,
      },
      financialPolicyNote:
        "All sales and P&L figures strictly exclude CANCELLED, REJECTED, FAILED, and REFUNDED orders. Actual Business Expenses are never combined with per-product cost estimates.",
    },
    dailySales,
    weeklySales,
    monthlySales,
    productSales,
    orderWiseRevenue,
    customerPurchases,
    paymentReport: {
      byMethod: Array.from(paymentMethodMap.values()),
      byStatus: Array.from(paymentStatusMap.values()),
    },
    expenseReport: {
      totalActualExpenses,
      byCategory: expenseCategories,
      items: expenses,
    },
    profitAndLoss: {
      recognizedOrderRevenue: totalRecognizedOrderRevenue,
      collectedSubscriptionRevenue,
      totalRevenue: totalCombinedRevenue,
      actualExpensesByCategory: expenseCategories,
      totalActualExpenses,
      estimatedNetProfit,
      estimatedProfitMarginPct,
    },
    inventoryConsumption,
  };
}

function escapeCsvCell(val: string | number | boolean | null | undefined): string {
  if (val === null || val === undefined) return "";
  const str = String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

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

export function buildReportCsv(
  reportType: ExportableReportType,
  report: ReturnType<typeof buildComprehensiveAnalyticsReport>
): { filename: string; csv: string } {
  const { startDate, endDate } = report.dateRange;
  let rows: Array<Array<string | number | boolean | null | undefined>> = [];

  switch (reportType) {
    case "daily-sales":
      rows = [
        [
          "Date",
          "Eligible Orders",
          "Excluded Orders",
          "Net Sales (INR)",
          "Collected Paid (INR)",
          "Actual Expenses (INR)",
        ],
        ...report.dailySales.map((d) => [
          d.date,
          d.eligibleOrders,
          d.excludedOrders,
          d.netSales,
          d.collectedPaidSales,
          d.expenses,
        ]),
      ];
      break;
    case "weekly-sales":
      rows = [
        [
          "Week Start",
          "Week End",
          "Eligible Orders",
          "Excluded Orders",
          "Net Sales (INR)",
          "Collected Paid (INR)",
          "Expenses (INR)",
        ],
        ...report.weeklySales.map((w) => [
          w.weekStart,
          w.weekEnd,
          w.eligibleOrders,
          w.excludedOrders,
          w.netSales,
          w.collectedPaidSales,
          w.expenses,
        ]),
      ];
      break;
    case "monthly-sales":
      rows = [
        [
          "Month",
          "Label",
          "Eligible Orders",
          "Excluded Orders",
          "Net Sales (INR)",
          "Collected Paid (INR)",
          "Expenses (INR)",
        ],
        ...report.monthlySales.map((m) => [
          m.month,
          m.label,
          m.eligibleOrders,
          m.excludedOrders,
          m.netSales,
          m.collectedPaidSales,
          m.expenses,
        ]),
      ];
      break;
    case "product-sales":
      rows = [
        [
          "Product",
          "Units Sold",
          "Orders",
          "Gross (INR)",
          "Net Revenue (INR)",
          "Revenue Share (%)",
          "Est. Unit Cost (INR)",
          "Est. Profit (INR)",
        ],
        ...report.productSales.map((p) => [
          p.productName,
          p.unitsSold,
          p.orderAppearances,
          p.grossAmount,
          p.netRevenue,
          p.revenueSharePct,
          p.estimatedUnitCost ?? "",
          p.estimatedProfit ?? "",
        ]),
      ];
      break;
    case "order-revenue":
      rows = [
        [
          "Order #",
          "Date",
          "Customer",
          "Status",
          "Payment Method",
          "Payment Status",
          "Total Amount (INR)",
          "Recognized Revenue (INR)",
          "Excluded Reason",
        ],
        ...report.orderWiseRevenue.map((o) => [
          o.orderNumber,
          o.dateKey,
          o.customerName,
          o.status,
          o.paymentMethod,
          o.paymentStatus,
          o.totalAmount,
          o.recognizedRevenue,
          o.excludedReason ?? "",
        ]),
      ];
      break;
    case "customer-purchases":
      rows = [
        [
          "Customer Name",
          "Email",
          "Phone",
          "Eligible Orders",
          "Excluded Orders",
          "Total Spent (INR)",
          "Settled Paid (INR)",
          "AOV (INR)",
          "Coupon Savings (INR)",
        ],
        ...report.customerPurchases.map((c) => [
          c.customerName,
          c.customerEmail,
          c.customerPhone ?? "",
          c.eligibleOrders,
          c.excludedOrders,
          c.totalSpent,
          c.settledPaidSpent,
          c.avgOrderValue,
          c.couponSavings,
        ]),
      ];
      break;
    case "payments":
      rows = [
        [
          "Payment Method",
          "Total Orders",
          "Eligible Orders",
          "Eligible Amount (INR)",
          "Paid Amount (INR)",
          "Pending Amount (INR)",
          "Failed/Refunded Count",
          "Failed/Refunded Amount (INR)",
        ],
        ...report.paymentReport.byMethod.map((p) => [
          p.paymentMethod,
          p.totalOrders,
          p.eligibleOrders,
          p.eligibleAmount,
          p.paidAmount,
          p.pendingAmount,
          p.failedOrRefundedCount,
          p.failedOrRefundedAmount,
        ]),
      ];
      break;
    case "expenses":
      rows = [
        ["Date", "Title", "Category", "Vendor", "Amount (INR)"],
        ...report.expenseReport.items.map((e) => [
          e.expenseDate,
          e.title,
          e.category,
          e.vendorName ?? "",
          e.amount,
        ]),
      ];
      break;
    case "pnl":
      rows = [
        ["Line Item", "Amount (INR)"],
        ["Recognized Order Revenue", report.profitAndLoss.recognizedOrderRevenue],
        ["Collected Subscription Revenue", report.profitAndLoss.collectedSubscriptionRevenue],
        ["Total Recognized Revenue", report.profitAndLoss.totalRevenue],
        ...report.profitAndLoss.actualExpensesByCategory.map((c) => [
          `Expense: ${c.label}`,
          -c.amount,
        ]),
        ["Total Actual Business Expenses", -report.profitAndLoss.totalActualExpenses],
        ["Estimated Net Operating Profit", report.profitAndLoss.estimatedNetProfit],
        ["Operating Margin (%)", report.profitAndLoss.estimatedProfitMarginPct],
      ];
      break;
    case "inventory-consumption":
      rows = [
        [
          "Ingredient",
          "Category",
          "Unit",
          "Consumed Qty",
          "Wastage Qty",
          "Restocked Qty",
          "Current Stock",
          "Min Threshold",
          "Est. Consumed Value (INR)",
          "Wastage Cost (INR)",
        ],
        ...report.inventoryConsumption.map((i) => [
          i.name,
          i.category,
          i.unit,
          i.consumedQty,
          i.wastageQty,
          i.addedQty,
          i.currentStock,
          i.minThreshold,
          i.estimatedConsumedValue,
          i.wastageCost,
        ]),
      ];
      break;
  }

  const csv = rows.map((row) => row.map(escapeCsvCell).join(",")).join("\r\n");
  return {
    filename: `akshav-${reportType}-${startDate}-to-${endDate}.csv`,
    csv,
  };
}
