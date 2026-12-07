import crypto from "node:crypto";
import {
  PaymentMethod,
  SubscriptionDeliveryStatus,
  SubscriptionMandateStatus,
  SubscriptionType,
} from "@prisma/client";
import { VALID_DAYS, type OperatingDayCode } from "./deliverySettings.js";
import { AppError } from "../middleware/errorHandler.js";

export const SUBSCRIPTION_TYPE_META: Record<
  SubscriptionType,
  { label: string; shortCadence: string; defaultDurationDays: number }
> = {
  WEEKLY_SNACK: {
    label: "Weekly Snack Subscription",
    shortCadence: "Weekly",
    defaultDurationDays: 7,
  },
  MONTHLY_SNACK: {
    label: "Monthly Healthy Snack Package",
    shortCadence: "Monthly",
    defaultDurationDays: 30,
  },
  WEEKLY_BREAKFAST: {
    label: "Weekly Breakfast Package",
    shortCadence: "Weekly",
    defaultDurationDays: 7,
  },
};

const ORDERED_WEEKDAYS: readonly OperatingDayCode[] = [
  "MON",
  "TUE",
  "WED",
  "THU",
  "FRI",
  "SAT",
  "SUN",
];

export function slugifyPackageName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function generateSubscriptionNumber(now = new Date()): string {
  const datePart = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(now)
    .replace(/-/g, "");
  const suffix = crypto.randomInt(100000, 999999);
  return `SUB-${datePart}-${suffix}`;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

export function getIstDateKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function getIstDayCode(date: Date): OperatingDayCode {
  const code = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
  })
    .format(date)
    .toUpperCase()
    .slice(0, 3);
  return (VALID_DAYS as readonly string[]).includes(code) ? (code as OperatingDayCode) : "MON";
}

export function normalizeAndValidateDeliveryDays(
  requestedDays: string[],
  operatingDays: readonly string[]
): OperatingDayCode[] {
  const validSet = new Set<string>(VALID_DAYS);
  const operatingSet = new Set(operatingDays.map((d) => d.toUpperCase()));

  const cleaned = Array.from(
    new Set(requestedDays.map((d) => d.trim().toUpperCase()).filter((d) => validSet.has(d)))
  ) as OperatingDayCode[];

  if (cleaned.length === 0) {
    throw new AppError("Select at least one recurring delivery day.", 400);
  }

  const closedSelections = cleaned.filter((d) => !operatingSet.has(d));
  if (closedSelections.length > 0) {
    throw new AppError(
      `Kitchen is closed on ${closedSelections.join(", ")}. Choose from open days: ${operatingDays.join(", ")}.`,
      400
    );
  }

  return cleaned.sort((a, b) => ORDERED_WEEKDAYS.indexOf(a) - ORDERED_WEEKDAYS.indexOf(b));
}

/**
 * Generates scheduled delivery entries for a subscription cycle, aligned with the
 * customer's selected recurring weekdays inside [startDate, endDate).
 */
export function buildCycleDeliverySchedule(params: {
  startDate: Date;
  durationDays: number;
  maxDeliveries: number;
  deliveryDays: readonly string[];
  slotId: string;
  slotLabel: string;
}): Array<{
  scheduledDate: Date;
  dayCode: string;
  slotId: string;
  slotLabel: string;
  status: SubscriptionDeliveryStatus;
}> {
  const { startDate, durationDays, maxDeliveries, deliveryDays, slotId, slotLabel } = params;
  const daySet = new Set(deliveryDays.map((d) => d.toUpperCase()));
  const totalSearchDays = Math.max(durationDays, 1);

  const items: Array<{
    scheduledDate: Date;
    dayCode: string;
    slotId: string;
    slotLabel: string;
    status: SubscriptionDeliveryStatus;
  }> = [];

  for (let offset = 0; offset < totalSearchDays && items.length < maxDeliveries; offset += 1) {
    const candidate = addDays(startDate, offset);
    const dayCode = getIstDayCode(candidate);
    if (daySet.has(dayCode)) {
      items.push({
        scheduledDate: candidate,
        dayCode,
        slotId,
        slotLabel,
        status: SubscriptionDeliveryStatus.SCHEDULED,
      });
    }
  }

  // Fallback so a newly subscribed user always gets at least one scheduled drop if week pattern is tight
  if (items.length === 0) {
    items.push({
      scheduledDate: startDate,
      dayCode: getIstDayCode(startDate),
      slotId,
      slotLabel,
      status: SubscriptionDeliveryStatus.SCHEDULED,
    });
  }

  return items;
}

/**
 * Billing safety guard: prevents automatic recurring payment capture unless a real
 * verified mandate has been explicitly authorized. Currently only MANUAL_RENEWAL_ONLY
 * with CASH_ON_DELIVERY or UPI_ON_DELIVERY is supported.
 */
export function assertManualRenewalBillingPolicy(params: {
  paymentMethod: PaymentMethod;
  autoRenewRequested?: boolean;
  mandateAuthorized?: boolean;
}) {
  const { paymentMethod, autoRenewRequested = false, mandateAuthorized = false } = params;

  if (autoRenewRequested && !mandateAuthorized) {
    throw new AppError(
      "Automatic recurring charges require an authorized payment mandate, which is not enabled. Use manual renewal confirmation instead.",
      400
    );
  }

  if (paymentMethod === PaymentMethod.ONLINE_RAZORPAY) {
    throw new AppError(
      "Online recurring mandates are not live yet. Please choose Cash on Delivery or UPI on Delivery (manual renewal confirmation).",
      400
    );
  }

  return {
    autoRenew: false,
    mandateStatus: SubscriptionMandateStatus.MANUAL_RENEWAL_ONLY,
    mandateAuthorized: false,
    billingMode: "MANUAL_RENEWAL" as const,
  };
}

export function buildRenewalReminderCopy(params: {
  subscriptionNumber: string;
  packageName: string;
  nextRenewalDate: Date;
  amount: number;
}): { title: string; message: string } {
  const formattedDate = params.nextRenewalDate.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return {
    title: `Renewal Reminder: ${params.packageName}`,
    message: `Your subscription ${params.subscriptionNumber} is due for manual renewal on ${formattedDate} (₹${params.amount}). No automatic charge will be made — review or renew anytime from My Subscriptions.`,
  };
}
