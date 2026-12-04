import type { Prisma } from "@prisma/client";

export const VALID_DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"] as const;
export type OperatingDayCode = (typeof VALID_DAYS)[number];

export interface ConfiguredDeliverySlot {
  id: string;
  label: string;
  windowText: string;
  sameDayOnly: boolean;
  isActive: boolean;
}

export const DEFAULT_DELIVERY_SLOTS: ConfiguredDeliverySlot[] = [
  {
    id: "ASAP",
    label: "Express / ASAP Delivery",
    windowText: "30–40 mins from order confirmation",
    sameDayOnly: true,
    isActive: true,
  },
  {
    id: "MORNING_08_10",
    label: "Morning Breakfast Slot",
    windowText: "08:00 AM – 10:00 AM",
    sameDayOnly: false,
    isActive: true,
  },
  {
    id: "LUNCH_12_14",
    label: "Midday Lunch Slot",
    windowText: "12:00 PM – 02:00 PM",
    sameDayOnly: false,
    isActive: true,
  },
  {
    id: "EVENING_16_18",
    label: "Evening Refreshments Slot",
    windowText: "04:00 PM – 06:00 PM",
    sameDayOnly: false,
    isActive: true,
  },
  {
    id: "DINNER_19_21",
    label: "Dinner Batch Slot",
    windowText: "07:00 PM – 09:30 PM",
    sameDayOnly: false,
    isActive: true,
  },
];

export interface NormalizedDeliveryConfig {
  id: string;
  cafeName: string;
  tagline: string;
  isDeliveryEnabled: boolean;
  isPickupEnabled: boolean;
  pickupAddress: string | null;
  serviceAreas: string[];
  servicePincodes: string[];
  minOrderAmount: number;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  operatingDays: string[];
  operatingHours: string;
  deliverySlots: ConfiguredDeliverySlot[];
  estimatedDeliveryMins: string;
  whatsappNumber: string;
  isAcceptingOrders: boolean;
  closureReason: string | null;
  allowOrderCancellation: boolean;
  cancellableStatuses: string[];
}

export function parseConfiguredSlots(raw: Prisma.JsonValue | unknown): ConfiguredDeliverySlot[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_DELIVERY_SLOTS;
  }

  const parsed: ConfiguredDeliverySlot[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.id !== "string" || typeof obj.label !== "string") continue;
    parsed.push({
      id: obj.id,
      label: obj.label,
      windowText: typeof obj.windowText === "string" ? obj.windowText : "",
      sameDayOnly: Boolean(obj.sameDayOnly),
      isActive: obj.isActive === undefined ? true : Boolean(obj.isActive),
    });
  }

  return parsed.length > 0 ? parsed : DEFAULT_DELIVERY_SLOTS;
}

export function normalizeDeliveryConfig(
  record: {
    id: string;
    cafeName: string;
    tagline: string;
    isDeliveryEnabled?: boolean;
    isPickupEnabled?: boolean;
    pickupAddress?: string | null;
    serviceAreas: string[];
    servicePincodes?: string[];
    minOrderAmount: number;
    deliveryFee: number;
    freeDeliveryThreshold: number;
    operatingDays?: string[];
    operatingHours: string;
    deliverySlots?: Prisma.JsonValue | unknown;
    estimatedDeliveryMins: string;
    whatsappNumber: string;
    isAcceptingOrders: boolean;
    closureReason?: string | null;
    allowOrderCancellation?: boolean;
    cancellableStatuses?: string[];
  } | null
): NormalizedDeliveryConfig {
  if (!record) {
    return {
      id: "default",
      cafeName: "Akshav Healthy Cafe",
      tagline: "Home-based cloud kitchen crafting zero-maida, zero-refined-sugar nourishment.",
      isDeliveryEnabled: true,
      isPickupEnabled: true,
      pickupAddress:
        "Akshav Home Kitchen, 12th Main Road, HAL 2nd Stage, Indiranagar, Bengaluru 560038",
      serviceAreas: ["Indiranagar", "Koramangala", "HSR Layout", "Jayanagar", "MG Road"],
      servicePincodes: ["560038", "560034", "560102", "560041", "560001"],
      minOrderAmount: 199,
      deliveryFee: 35,
      freeDeliveryThreshold: 499,
      operatingDays: ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"],
      operatingHours: "7:30 AM – 10:30 PM Daily",
      deliverySlots: DEFAULT_DELIVERY_SLOTS,
      estimatedDeliveryMins: "30–40 mins",
      whatsappNumber: "+91 79724 13759",
      isAcceptingOrders: true,
      closureReason: null,
      allowOrderCancellation: true,
      cancellableStatuses: ["PLACED", "ACCEPTED"],
    };
  }

  return {
    id: record.id,
    cafeName: record.cafeName,
    tagline: record.tagline,
    isDeliveryEnabled: record.isDeliveryEnabled ?? true,
    isPickupEnabled: record.isPickupEnabled ?? true,
    pickupAddress: record.pickupAddress ?? null,
    serviceAreas: record.serviceAreas ?? [],
    servicePincodes: record.servicePincodes ?? [],
    minOrderAmount: record.minOrderAmount,
    deliveryFee: record.deliveryFee,
    freeDeliveryThreshold: record.freeDeliveryThreshold,
    operatingDays:
      record.operatingDays && record.operatingDays.length > 0
        ? record.operatingDays
        : ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"],
    operatingHours: record.operatingHours,
    deliverySlots: parseConfiguredSlots(record.deliverySlots),
    estimatedDeliveryMins: record.estimatedDeliveryMins,
    whatsappNumber: record.whatsappNumber,
    isAcceptingOrders: record.isAcceptingOrders,
    closureReason: record.closureReason ?? null,
    allowOrderCancellation: record.allowOrderCancellation ?? true,
    cancellableStatuses:
      record.cancellableStatuses && record.cancellableStatuses.length > 0
        ? record.cancellableStatuses
        : ["PLACED", "ACCEPTED"],
  };
}

export interface DeliveryDateOption {
  date: string;
  dayCode: OperatingDayCode;
  label: string;
  isToday: boolean;
  isOpen: boolean;
}

export function getAllowedDeliveryDates(
  now = new Date(),
  operatingDays: readonly string[] = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]
): DeliveryDateOption[] {
  const openSet = new Set(operatingDays.map((d) => d.toUpperCase()));
  const dateFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const weekdayFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
  });
  const displayFormatter = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
  });

  const dates: DeliveryDateOption[] = [];
  for (let offset = 0; offset < 5; offset += 1) {
    const target = new Date(now.getTime() + offset * 24 * 60 * 60 * 1000);
    const isoDate = dateFormatter.format(target);
    const dayCode = weekdayFormatter.format(target).toUpperCase().slice(0, 3) as OperatingDayCode;
    const readable = displayFormatter.format(target);
    const prefix = offset === 0 ? "Today" : offset === 1 ? "Tomorrow" : readable;
    dates.push({
      date: isoDate,
      dayCode,
      label: offset < 2 ? `${prefix} (${readable})` : readable,
      isToday: offset === 0,
      isOpen: openSet.has(dayCode),
    });
  }

  return dates;
}

export function isAddressEligibleForDelivery(
  address: { pincode: string; city?: string },
  config: NormalizedDeliveryConfig
): { eligible: boolean; reason: string | null } {
  if (!config.isDeliveryEnabled) {
    return {
      eligible: false,
      reason: "Home delivery is currently disabled by the kitchen.",
    };
  }

  const trimmedPincode = address.pincode.trim();
  if (config.servicePincodes.length > 0 && !config.servicePincodes.includes(trimmedPincode)) {
    return {
      eligible: false,
      reason: `Delivery is not available for pincode ${trimmedPincode}. Serviceable pincodes: ${config.servicePincodes.join(", ")}.`,
    };
  }

  return { eligible: true, reason: null };
}
