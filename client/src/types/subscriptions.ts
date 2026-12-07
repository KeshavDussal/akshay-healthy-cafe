import type { CheckoutAddress, DeliverySlotOption } from "./checkout";
import type { PaymentMethod, PaymentStatus } from "./order";

export type SubscriptionType = "WEEKLY_SNACK" | "MONTHLY_SNACK" | "WEEKLY_BREAKFAST";
export type SubscriptionStatus = "ACTIVE" | "PAUSED" | "CANCELLED";
export type SubscriptionDeliveryStatus = "SCHEDULED" | "DELIVERED" | "SKIPPED" | "CANCELLED";
export type SubscriptionMandateStatus = "NONE" | "MANUAL_RENEWAL_ONLY" | "AUTHORIZED_FUTURE";

export interface SubscriptionPackageRecord {
  id: string;
  name: string;
  slug: string;
  type: SubscriptionType;
  badgeText: string | null;
  description: string;
  price: number;
  compareAtPrice: number | null;
  durationDays: number;
  deliveriesPerCycle: number;
  includedItems: string[];
  defaultDeliveryDays: string[];
  defaultDeliverySlot: string;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  _count?: { subscriptions: number };
}

export interface SubscriptionPaymentRecord {
  id: string;
  subscriptionId: string;
  userId: string;
  cycleNumber: number;
  amount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  billingMode: string;
  mandateAuthorized: boolean;
  billingPeriodStart: string;
  billingPeriodEnd: string;
  dueDate: string;
  paidAt: string | null;
  referenceNote: string | null;
  createdAt: string;
}

export interface SubscriptionDeliveryRecord {
  id: string;
  subscriptionId: string;
  scheduledDate: string;
  dayCode: string;
  slotId: string;
  slotLabel: string;
  status: SubscriptionDeliveryStatus;
  note: string | null;
  deliveredAt: string | null;
}

export interface SubscriptionReminderRecord {
  id: string;
  subscriptionId: string;
  userId: string;
  channel: string;
  message: string;
  renewalDateSnapshot: string;
  sentAt: string;
}

export interface CustomerSubscriptionRecord {
  id: string;
  subscriptionNumber: string;
  userId: string;
  packageId: string;
  status: SubscriptionStatus;
  fulfillmentType: "DELIVERY" | "PICKUP";
  addressId: string | null;
  addressSnapshot: {
    label: string;
    recipientName: string;
    contactPhone: string;
    addressLine1: string;
    city: string;
    pincode: string;
  } | null;
  pickupAddressSnapshot: string | null;
  deliveryDays: string[];
  deliverySlot: string;
  deliverySlotLabel: string;
  deliveryInstructions: string | null;
  pricePerCycle: number;
  durationDays: number;
  currentPeriodStart: string;
  nextRenewalDate: string;
  pausedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  autoRenew: boolean;
  mandateStatus: SubscriptionMandateStatus;
  mandateAuthorized: boolean;
  preferredPaymentMethod: PaymentMethod;
  lastReminderSentAt: string | null;
  notes: string | null;
  package: SubscriptionPackageRecord;
  payments: SubscriptionPaymentRecord[];
  deliveries: SubscriptionDeliveryRecord[];
  reminders: SubscriptionReminderRecord[];
  createdAt: string;
  updatedAt: string;
  user?: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    isBlocked?: boolean;
  };
}

export interface PublicPackagesResponse {
  packages: SubscriptionPackageRecord[];
  deliveryConfig: {
    operatingDays: string[];
    deliverySlots: DeliverySlotOption[];
    isDeliveryEnabled: boolean;
    isPickupEnabled: boolean;
    pickupAddress: string | null;
    servicePincodes: string[];
    serviceAreas: string[];
    isAcceptingOrders: boolean;
  };
  billingPolicy: {
    autoChargeEnabled: boolean;
    mandateRequiredForAutoRenew: boolean;
    supportedBillingMode: string;
    notice: string;
  };
}

export interface MySubscriptionsResponse {
  items: CustomerSubscriptionRecord[];
  addresses: CheckoutAddress[];
  deliveryConfig: {
    operatingDays: string[];
    deliverySlots: DeliverySlotOption[];
    isDeliveryEnabled: boolean;
    isPickupEnabled: boolean;
    pickupAddress: string | null;
  };
}

export interface AdminSubscriptionPaymentLedgerItem extends SubscriptionPaymentRecord {
  user: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
  };
  subscription: {
    id: string;
    subscriptionNumber: string;
    package: {
      name: string;
      type: SubscriptionType;
    };
  };
}

export interface AdminSubscriptionOverviewResponse {
  summary: {
    totalPackages: number;
    activePackages: number;
    totalSubscriptions: number;
    activeSubscriptions: number;
    pausedSubscriptions: number;
    cancelledSubscriptions: number;
    dueWithin7Days: number;
    pendingPaymentsCount: number;
    collectedRevenue: number;
  };
  packages: SubscriptionPackageRecord[];
  subscriptions: CustomerSubscriptionRecord[];
  payments: AdminSubscriptionPaymentLedgerItem[];
  deliveryConfig: {
    operatingDays: string[];
    deliverySlots: DeliverySlotOption[];
  };
}

export interface CreateSubscriptionPayload {
  packageId: string;
  fulfillmentType: "DELIVERY" | "PICKUP";
  addressId?: string | null;
  deliveryDays: string[];
  deliverySlot: string;
  startDate?: string;
  deliveryInstructions?: string | null;
  paymentMethod: PaymentMethod;
  autoRenew?: boolean;
}

export interface AdminPackagePayload {
  name: string;
  type: SubscriptionType;
  badgeText: string | null;
  description: string;
  price: number;
  compareAtPrice: number | null;
  durationDays: number;
  deliveriesPerCycle: number;
  includedItems: string[];
  defaultDeliveryDays: string[];
  defaultDeliverySlot: string;
  imageUrl?: string | null;
  sortOrder: number;
  isActive: boolean;
}
