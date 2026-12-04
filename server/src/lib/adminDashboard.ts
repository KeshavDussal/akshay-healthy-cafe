import { DietType, OrderStatus, PaymentMethod, PaymentStatus, RoleCode } from "@prisma/client";
import { AppError } from "../middleware/errorHandler.js";
import { prisma } from "./prisma.js";

export const PENDING_ORDER_STATUSES: readonly OrderStatus[] = [
  OrderStatus.PLACED,
  OrderStatus.ACCEPTED,
  OrderStatus.PREPARING,
  OrderStatus.READY_FOR_DELIVERY,
  OrderStatus.OUT_FOR_DELIVERY,
];

export const NON_REVENUE_ORDER_STATUSES: readonly OrderStatus[] = [
  OrderStatus.CANCELLED,
  OrderStatus.REJECTED,
];

export const EXCLUDED_PAYMENT_STATUSES: readonly PaymentStatus[] = [
  PaymentStatus.FAILED,
  PaymentStatus.REFUNDED,
];

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_KEY_REGEX = /^\d{4}-\d{2}$/;
const MAX_CUSTOM_RANGE_DAYS = 90;

export function isRevenueEligibleOrder(status: OrderStatus, paymentStatus: PaymentStatus): boolean {
  return (
    !NON_REVENUE_ORDER_STATUSES.includes(status) &&
    !EXCLUDED_PAYMENT_STATUSES.includes(paymentStatus)
  );
}

export function getIstDateKey(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function getIstMonthKey(date: Date = new Date()): string {
  return getIstDateKey(date).slice(0, 7);
}

function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return utc.toISOString().slice(0, 10);
}

function enumerateDateKeys(startKey: string, endKey: string): string[] {
  const keys: string[] = [];
  let cursor = startKey;
  while (cursor <= endKey && keys.length <= MAX_CUSTOM_RANGE_DAYS) {
    keys.push(cursor);
    cursor = addDaysToDateKey(cursor, 1);
  }
  return keys;
}

function formatShortIstDate(dateKey: string): string {
  const dt = new Date(`${dateKey}T12:00:00.000+05:30`);
  return dt.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
  });
}

function formatMonthLabel(monthKey: string): string {
  const dt = new Date(`${monthKey}-01T12:00:00.000+05:30`);
  return dt.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    month: "long",
    year: "numeric",
  });
}

export function istDateRangeToUtc(
  startDateKey: string,
  endDateKey: string
): { startUtc: Date; endUtc: Date } {
  const startUtc = new Date(`${startDateKey}T00:00:00.000+05:30`);
  const endUtc = new Date(`${endDateKey}T23:59:59.999+05:30`);
  if (Number.isNaN(startUtc.getTime()) || Number.isNaN(endUtc.getTime())) {
    throw new AppError("Invalid date range supplied.", 400);
  }
  return { startUtc, endUtc };
}

export function resolveMonthWindow(
  monthParam?: string,
  now: Date = new Date()
): {
  monthKey: string;
  label: string;
  startDateKey: string;
  endDateKey: string;
  startUtc: Date;
  endUtc: Date;
} {
  const monthKey = monthParam ?? getIstMonthKey(now);
  if (!MONTH_KEY_REGEX.test(monthKey)) {
    throw new AppError("Month parameter must use YYYY-MM format.", 400);
  }
  const [y, m] = monthKey.split("-").map(Number);
  if (m < 1 || m > 12) {
    throw new AppError("Invalid month in YYYY-MM parameter.", 400);
  }
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const startDateKey = `${monthKey}-01`;
  const endDateKey = `${monthKey}-${String(lastDay).padStart(2, "0")}`;
  const { startUtc, endUtc } = istDateRangeToUtc(startDateKey, endDateKey);

  return {
    monthKey,
    label: formatMonthLabel(monthKey),
    startDateKey,
    endDateKey,
    startUtc,
    endUtc,
  };
}

export type DashboardPreset = "7d" | "30d" | "month" | "custom";

export interface DashboardFilterInput {
  preset?: DashboardPreset;
  startDate?: string;
  endDate?: string;
  month?: string;
}

export function resolveDashboardDateWindow(input: DashboardFilterInput, now: Date = new Date()) {
  const todayKey = getIstDateKey(now);
  const preset: DashboardPreset = input.preset ?? "7d";
  const monthWindow = resolveMonthWindow(input.month, now);

  let startDateKey: string;
  let endDateKey: string;

  if (preset === "custom") {
    if (!input.startDate || !input.endDate) {
      throw new AppError("Custom date filter requires both startDate and endDate.", 400);
    }
    if (!DATE_KEY_REGEX.test(input.startDate) || !DATE_KEY_REGEX.test(input.endDate)) {
      throw new AppError("Dates must use YYYY-MM-DD format.", 400);
    }
    startDateKey = input.startDate;
    endDateKey = input.endDate;
  } else if (preset === "30d") {
    startDateKey = addDaysToDateKey(todayKey, -29);
    endDateKey = todayKey;
  } else if (preset === "month") {
    startDateKey = monthWindow.startDateKey;
    endDateKey =
      monthWindow.endDateKey > todayKey && monthWindow.monthKey === getIstMonthKey(now)
        ? todayKey
        : monthWindow.endDateKey;
  } else {
    startDateKey = addDaysToDateKey(todayKey, -6);
    endDateKey = todayKey;
  }

  if (startDateKey > endDateKey) {
    throw new AppError("Start date cannot be later than end date.", 400);
  }

  const dayKeys = enumerateDateKeys(startDateKey, endDateKey);
  if (dayKeys.length > MAX_CUSTOM_RANGE_DAYS) {
    throw new AppError(`Date range cannot exceed ${MAX_CUSTOM_RANGE_DAYS} days.`, 400);
  }

  const { startUtc, endUtc } = istDateRangeToUtc(startDateKey, endDateKey);

  return {
    preset,
    todayKey,
    startDateKey,
    endDateKey,
    startUtc,
    endUtc,
    dayKeys,
    monthWindow,
  };
}

export interface DashboardOrderRow {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  totalAmount: number;
  customerName: string;
  customerEmail: string;
  placedAt: Date;
  items: Array<{
    productId: string | null;
    productName: string;
    productSlug: string;
    imageUrl: string;
    dietType: DietType;
    quantity: number;
    lineTotal: number;
  }>;
}

export function aggregateRangeAnalytics(orders: DashboardOrderRow[], dayKeys: string[]) {
  const dailyMap = new Map<
    string,
    {
      date: string;
      label: string;
      revenue: number;
      collectedRevenue: number;
      orderCount: number;
      cancelledCount: number;
    }
  >();

  for (const key of dayKeys) {
    dailyMap.set(key, {
      date: key,
      label: formatShortIstDate(key),
      revenue: 0,
      collectedRevenue: 0,
      orderCount: 0,
      cancelledCount: 0,
    });
  }

  const productMap = new Map<
    string,
    {
      productId: string | null;
      productName: string;
      productSlug: string;
      imageUrl: string;
      dietType: DietType;
      quantitySold: number;
      revenue: number;
      orderIds: Set<string>;
    }
  >();

  let rangeOrders = 0;
  let rangeRevenue = 0;
  let rangeCollectedRevenue = 0;
  let rangeExcludedRevenue = 0;
  let completedInRange = 0;
  let pendingInRange = 0;
  let cancelledInRange = 0;
  let paidCount = 0;
  let pendingPaymentCount = 0;
  let failedOrRefundedCount = 0;

  for (const order of orders) {
    const dayKey = getIstDateKey(order.placedAt);
    const bucket = dailyMap.get(dayKey);
    const isCancelledOrRejected = NON_REVENUE_ORDER_STATUSES.includes(order.status);
    const eligible = isRevenueEligibleOrder(order.status, order.paymentStatus);

    if (isCancelledOrRejected) {
      cancelledInRange += 1;
    }

    if (
      order.paymentStatus === PaymentStatus.FAILED ||
      order.paymentStatus === PaymentStatus.REFUNDED
    ) {
      failedOrRefundedCount += 1;
    } else if (order.paymentStatus === PaymentStatus.PAID) {
      paidCount += 1;
    } else if (!isCancelledOrRejected) {
      pendingPaymentCount += 1;
    }

    if (eligible) {
      rangeOrders += 1;
      if (order.status === OrderStatus.DELIVERED) {
        completedInRange += 1;
      } else {
        pendingInRange += 1;
      }
      rangeRevenue += order.totalAmount;
      if (order.paymentStatus === PaymentStatus.PAID) {
        rangeCollectedRevenue += order.totalAmount;
      }
      if (bucket) {
        bucket.orderCount += 1;
        bucket.revenue += order.totalAmount;
        if (order.paymentStatus === PaymentStatus.PAID) {
          bucket.collectedRevenue += order.totalAmount;
        }
      }

      for (const item of order.items) {
        const key = item.productId ?? item.productSlug;
        const existing = productMap.get(key);
        if (existing) {
          existing.quantitySold += item.quantity;
          existing.revenue += item.lineTotal;
          existing.orderIds.add(order.id);
        } else {
          productMap.set(key, {
            productId: item.productId,
            productName: item.productName,
            productSlug: item.productSlug,
            imageUrl: item.imageUrl,
            dietType: item.dietType,
            quantitySold: item.quantity,
            revenue: item.lineTotal,
            orderIds: new Set([order.id]),
          });
        }
      }
    } else {
      rangeExcludedRevenue += order.totalAmount;
      if (bucket && isCancelledOrRejected) {
        bucket.cancelledCount += 1;
      }
    }
  }

  const bestsellers = Array.from(productMap.values())
    .map((p) => ({
      productId: p.productId,
      productName: p.productName,
      productSlug: p.productSlug,
      imageUrl: p.imageUrl,
      dietType: p.dietType,
      quantitySold: p.quantitySold,
      revenue: p.revenue,
      orderCount: p.orderIds.size,
    }))
    .sort((a, b) => b.quantitySold - a.quantitySold || b.revenue - a.revenue)
    .slice(0, 6);

  return {
    dailySales: Array.from(dailyMap.values()),
    bestsellers,
    rangeSummary: {
      ordersCount: rangeOrders,
      completedCount: completedInRange,
      pendingCount: pendingInRange,
      cancelledOrRejectedCount: cancelledInRange,
      revenue: rangeRevenue,
      collectedRevenue: rangeCollectedRevenue,
      excludedAmount: rangeExcludedRevenue,
      paidOrdersCount: paidCount,
      pendingPaymentOrdersCount: pendingPaymentCount,
      failedOrRefundedOrdersCount: failedOrRefundedCount,
    },
  };
}

export async function fetchAdminDashboardData(input: DashboardFilterInput, now: Date = new Date()) {
  const window = resolveDashboardDateWindow(input, now);
  const { startUtc: todayStartUtc, endUtc: todayEndUtc } = istDateRangeToUtc(
    window.todayKey,
    window.todayKey
  );

  const [
    todaysOrderRows,
    pendingOrdersCount,
    totalCompletedOrdersCount,
    monthOrderRows,
    totalCustomersCount,
    activeCustomersCount,
    newCustomersInRangeCount,
    rangeOrderRows,
    recentCustomerRows,
  ] = await Promise.all([
    prisma.order.findMany({
      where: {
        placedAt: { gte: todayStartUtc, lte: todayEndUtc },
      },
      select: {
        status: true,
        paymentStatus: true,
        totalAmount: true,
      },
    }),
    prisma.order.count({
      where: {
        status: { in: [...PENDING_ORDER_STATUSES] },
        paymentStatus: { notIn: [...EXCLUDED_PAYMENT_STATUSES] },
      },
    }),
    prisma.order.count({
      where: {
        status: OrderStatus.DELIVERED,
        paymentStatus: { notIn: [...EXCLUDED_PAYMENT_STATUSES] },
      },
    }),
    prisma.order.findMany({
      where: {
        placedAt: {
          gte: window.monthWindow.startUtc,
          lte: window.monthWindow.endUtc,
        },
      },
      select: {
        status: true,
        paymentStatus: true,
        totalAmount: true,
      },
    }),
    prisma.user.count({
      where: {
        role: { code: RoleCode.CUSTOMER },
      },
    }),
    prisma.user.count({
      where: {
        role: { code: RoleCode.CUSTOMER },
        isBlocked: false,
      },
    }),
    prisma.user.count({
      where: {
        role: { code: RoleCode.CUSTOMER },
        createdAt: { gte: window.startUtc, lte: window.endUtc },
      },
    }),
    prisma.order.findMany({
      where: {
        placedAt: { gte: window.startUtc, lte: window.endUtc },
      },
      orderBy: { placedAt: "desc" },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        paymentMethod: true,
        paymentStatus: true,
        totalAmount: true,
        customerName: true,
        customerEmail: true,
        placedAt: true,
        items: {
          select: {
            productId: true,
            productName: true,
            productSlug: true,
            imageUrl: true,
            dietType: true,
            quantity: true,
            lineTotal: true,
          },
        },
      },
    }),
    prisma.user.findMany({
      where: {
        role: { code: RoleCode.CUSTOMER },
        createdAt: { gte: window.startUtc, lte: window.endUtc },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        fullName: true,
        email: true,
        createdAt: true,
      },
    }),
  ]);

  let todaysOrders = 0;
  let todaysCancelledOrders = 0;
  let todaysSales = 0;
  let todaysCollectedSales = 0;

  for (const row of todaysOrderRows) {
    if (NON_REVENUE_ORDER_STATUSES.includes(row.status)) {
      todaysCancelledOrders += 1;
    }
    if (isRevenueEligibleOrder(row.status, row.paymentStatus)) {
      todaysOrders += 1;
      todaysSales += row.totalAmount;
      if (row.paymentStatus === PaymentStatus.PAID) {
        todaysCollectedSales += row.totalAmount;
      }
    }
  }

  let monthlyRevenue = 0;
  let monthlyCollectedRevenue = 0;
  let monthlyOrders = 0;
  let monthlyExcludedOrders = 0;

  for (const row of monthOrderRows) {
    if (isRevenueEligibleOrder(row.status, row.paymentStatus)) {
      monthlyOrders += 1;
      monthlyRevenue += row.totalAmount;
      if (row.paymentStatus === PaymentStatus.PAID) {
        monthlyCollectedRevenue += row.totalAmount;
      }
    } else {
      monthlyExcludedOrders += 1;
    }
  }

  const rangeAnalytics = aggregateRangeAnalytics(rangeOrderRows, window.dayKeys);

  const orderActivities = rangeOrderRows.slice(0, 8).map((order) => {
    const type =
      order.status === OrderStatus.DELIVERED
        ? ("ORDER_DELIVERED" as const)
        : order.status === OrderStatus.CANCELLED || order.status === OrderStatus.REJECTED
          ? ("ORDER_CANCELLED" as const)
          : ("ORDER_PLACED" as const);

    return {
      id: `order:${order.id}`,
      type,
      customerName: order.customerName,
      customerEmail: order.customerEmail,
      orderNumber: order.orderNumber,
      orderStatus: order.status,
      paymentStatus: order.paymentStatus,
      amount: order.totalAmount,
      itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
      timestamp: order.placedAt.toISOString(),
    };
  });

  const signupActivities = recentCustomerRows.map((customer) => ({
    id: `customer:${customer.id}`,
    type: "CUSTOMER_REGISTERED" as const,
    customerName: customer.fullName,
    customerEmail: customer.email,
    orderNumber: null,
    orderStatus: null,
    paymentStatus: null,
    amount: null,
    itemCount: null,
    timestamp: customer.createdAt.toISOString(),
  }));

  const recentActivity = [...orderActivities, ...signupActivities]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 10);

  return {
    filters: {
      preset: window.preset,
      startDate: window.startDateKey,
      endDate: window.endDateKey,
      month: window.monthWindow.monthKey,
      monthLabel: window.monthWindow.label,
      todayDate: window.todayKey,
      timezone: "Asia/Kolkata",
    },
    metrics: {
      todaysOrders,
      todaysCancelledOrders,
      todaysSales,
      todaysCollectedSales,
      pendingOrders: pendingOrdersCount,
      completedOrders: totalCompletedOrdersCount,
      completedOrdersInRange: rangeAnalytics.rangeSummary.completedCount,
      monthlyRevenue,
      monthlyCollectedRevenue,
      monthlyOrders,
      monthlyExcludedOrders,
      totalCustomers: totalCustomersCount,
      activeCustomers: activeCustomersCount,
      newCustomersInRange: newCustomersInRangeCount,
    },
    revenuePolicyNote:
      "Revenue excludes CANCELLED and REJECTED orders as well as FAILED and REFUNDED payments.",
    rangeSummary: rangeAnalytics.rangeSummary,
    dailySales: rangeAnalytics.dailySales,
    bestsellers: rangeAnalytics.bestsellers,
    recentActivity,
  };
}
