import type { DeliveryConfig, DeliveryTimeSlotConfig } from "../types/storefront";

const IST_DAY_CODES = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"] as const;

export interface LiveBatchStatus {
  isKitchenOpen: boolean;
  headline: string;
  sublabel: string;
  countdownText: string | null;
  activeSlotLabel: string | null;
}

function getIstTimeParts(now: Date): {
  dayCode: string;
  minutesSinceMidnight: number;
  secondsIntoMinute: number;
} {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const weekday = get("weekday").slice(0, 3).toUpperCase();
  const dayCode = IST_DAY_CODES.includes(weekday as (typeof IST_DAY_CODES)[number])
    ? weekday
    : "MON";
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  const second = Number(get("second"));

  return {
    dayCode,
    minutesSinceMidnight: hour * 60 + minute,
    secondsIntoMinute: second,
  };
}

function parseTimeTokenToMinutes(token: string): number | null {
  const match = token.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] ?? "0");
  const period = match[3].toUpperCase();
  if (hour < 1 || hour > 12 || minute < 0 || minute > 59) return null;
  if (period === "AM") {
    if (hour === 12) hour = 0;
  } else {
    if (hour !== 12) hour += 12;
  }
  return hour * 60 + minute;
}

function parseTimeRangeMinutes(
  rawText: string
): { startMinutes: number; endMinutes: number } | null {
  const match = rawText.match(
    /(\d{1,2}(?::\d{2})?\s*(?:AM|PM))\s*[–\-to]+\s*(\d{1,2}(?::\d{2})?\s*(?:AM|PM))/i
  );
  if (!match) return null;
  const start = parseTimeTokenToMinutes(match[1]);
  const end = parseTimeTokenToMinutes(match[2]);
  if (start === null || end === null) return null;
  return { startMinutes: start, endMinutes: end };
}

function formatCountdownSeconds(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (hrs > 0) return `${hrs}h ${pad(mins)}m ${pad(secs)}s`;
  return `${mins}m ${pad(secs)}s`;
}

function formatMinutesAsClock(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(normalized / 60);
  const mins = normalized % 60;
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mins).padStart(2, "0")} ${period}`;
}

export function computeLiveBatchStatus(
  config: DeliveryConfig | null | undefined,
  now = new Date()
): LiveBatchStatus {
  if (!config) {
    return {
      isKitchenOpen: true,
      headline: "Accepting Fresh Batch Orders",
      sublabel: "Prepared fresh per order",
      countdownText: null,
      activeSlotLabel: null,
    };
  }

  if (!config.isAcceptingOrders) {
    return {
      isKitchenOpen: false,
      headline: "Kitchen Paused",
      sublabel: config.closureReason ?? "Temporarily closed for new orders",
      countdownText: null,
      activeSlotLabel: null,
    };
  }

  const ist = getIstTimeParts(now);
  const nowSec = ist.minutesSinceMidnight * 60 + ist.secondsIntoMinute;
  const openDays = config.operatingDays ?? [];
  const isOpenToday = openDays.length === 0 || openDays.includes(ist.dayCode);

  const operatingRange = parseTimeRangeMinutes(config.operatingHours ?? "");
  const isWithinHours =
    !operatingRange ||
    (ist.minutesSinceMidnight >= operatingRange.startMinutes &&
      ist.minutesSinceMidnight < operatingRange.endMinutes);

  const activeSlots = (config.deliverySlots ?? []).filter((s) => s.isActive);
  const timedSlots: Array<{
    slot: DeliveryTimeSlotConfig;
    startMinutes: number;
    endMinutes: number;
  }> = [];

  for (const slot of activeSlots) {
    const range = parseTimeRangeMinutes(slot.windowText);
    if (range) {
      timedSlots.push({ slot, ...range });
    }
  }
  timedSlots.sort((a, b) => a.startMinutes - b.startMinutes);

  if (!isOpenToday || !isWithinHours) {
    const firstSlot = timedSlots[0]?.slot ?? activeSlots[0] ?? null;
    if (isOpenToday && operatingRange && ist.minutesSinceMidnight < operatingRange.startMinutes) {
      const diffSec = operatingRange.startMinutes * 60 - nowSec;
      return {
        isKitchenOpen: false,
        headline: `Opens at ${formatMinutesAsClock(operatingRange.startMinutes)}`,
        sublabel: firstSlot
          ? `Pre-order now for ${firstSlot.label}`
          : `Kitchen hours: ${config.operatingHours}`,
        countdownText: formatCountdownSeconds(diffSec),
        activeSlotLabel: firstSlot?.label ?? null,
      };
    }

    return {
      isKitchenOpen: false,
      headline: `Pre-Orders Open · Hours ${config.operatingHours}`,
      sublabel: firstSlot
        ? `Schedule ahead for tomorrow's ${firstSlot.label}`
        : "Schedule ahead for tomorrow's fresh batch",
      countdownText: null,
      activeSlotLabel: firstSlot?.label ?? null,
    };
  }

  // Kitchen is currently open: find next upcoming batch slot today
  const upcomingSlot = timedSlots.find((s) => s.startMinutes > ist.minutesSinceMidnight);
  if (upcomingSlot) {
    const secondsUntilSlot = upcomingSlot.startMinutes * 60 - nowSec;
    return {
      isKitchenOpen: true,
      headline: `Next batch: ${upcomingSlot.slot.label}`,
      sublabel: upcomingSlot.slot.windowText,
      countdownText: formatCountdownSeconds(secondsUntilSlot),
      activeSlotLabel: upcomingSlot.slot.label,
    };
  }

  if (operatingRange) {
    const secondsUntilClose = operatingRange.endMinutes * 60 - nowSec;
    return {
      isKitchenOpen: true,
      headline: "Express Kitchen Open Now",
      sublabel: `Last orders until ${formatMinutesAsClock(operatingRange.endMinutes)}`,
      countdownText: formatCountdownSeconds(secondsUntilClose),
      activeSlotLabel: activeSlots[0]?.label ?? "Express Delivery",
    };
  }

  return {
    isKitchenOpen: true,
    headline: "Kitchen Open Now",
    sublabel: config.operatingHours,
    countdownText: null,
    activeSlotLabel: activeSlots[0]?.label ?? null,
  };
}
