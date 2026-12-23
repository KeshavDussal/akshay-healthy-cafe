import type { DietType } from "./storefront";
import type { CartSummary } from "./cart";

export type OrderStatus =
  | "PLACED"
  | "ACCEPTED"
  | "PREPARING"
  | "READY_FOR_DELIVERY"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED"
  | "REJECTED";

export type PaymentMethod = "CASH_ON_DELIVERY" | "UPI_ON_DELIVERY" | "ONLINE_RAZORPAY";

export type PaymentStatus = "PENDING" | "AUTHORIZED" | "PAID" | "FAILED" | "REFUNDED";

export type OrderHistoryFilter = "ALL" | "ACTIVE" | "DELIVERED" | "CANCELLED";

export interface PaymentOption {
  method: PaymentMethod;
  label: string;
  description: string;
  enabled: boolean;
}

export interface OrderAddonSnapshot {
  id: string;
  name: string;
  price: number;
  dietType: DietType;
}

export interface OrderItemSnapshot {
  id: string;
  orderId: string;
  productId: string | null;
  productName: string;
  productSlug: string;
  imageUrl: string;
  dietType: DietType;
  variantId: string | null;
  variantLabel: string | null;
  addonsSnapshot: OrderAddonSnapshot[];
  quantity: number;
  unitOriginalPrice: number;
  unitPrice: number;
  lineTotal: number;
}

export interface DeliveryAddressSnapshot {
  id: string;
  label: string;
  recipientName: string;
  contactPhone: string;
  addressLine1: string;
  addressLine2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  pincode: string;
}

export interface OrderStatusHistoryEntry {
  id: string;
  orderId?: string;
  status: OrderStatus;
  note: string | null;
  createdAt: string;
}

export interface OrderStatusStep {
  status: OrderStatus;
  label: string;
  description: string;
}

export interface CustomerOrderNotification {
  id: string;
  userId: string;
  orderId: string;
  orderNumber: string;
  status: OrderStatus;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface OrderReviewRecord {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  userId: string;
  status: OrderStatus;
  fulfillmentType: "DELIVERY" | "PICKUP";
  deliveryDate: string;
  deliverySlot: string;
  deliverySlotLabel: string;
  deliveryInstructions: string | null;
  estimatedDeliveryText?: string | null;
  estimatedDeliveryDisplay?: string | null;
  rejectionReason?: string | null;
  cancellationReason?: string | null;
  cancelledAt?: string | null;
  cancellationRequestStatus?: "PENDING" | "APPROVED" | "DECLINED" | null;
  cancellationRequestReason?: string | null;
  cancellationRequestedAt?: string | null;
  cancellationResolvedNote?: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  deliveryAddressSnapshot: DeliveryAddressSnapshot | null;
  pickupAddressSnapshot: string | null;
  originalSubtotal: number;
  discountSavings: number;
  subtotal: number;
  couponCode?: string | null;
  couponDiscount?: number;
  loyaltyPointsRedeemed?: number;
  loyaltyDiscount?: number;
  loyaltyPointsEarned?: number;
  deliveryFee: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentProvider: string;
  gatewayOrderId: string | null;
  items: OrderItemSnapshot[];
  review?: OrderReviewRecord | null;
  statusHistory?: OrderStatusHistoryEntry[];
  canCancel?: boolean;
  cancellationPolicyMessage?: string;
  whatsappContactUrl?: string;
  progressionSteps?: OrderStatusStep[];
  placedAt: string;
  updatedAt: string;
}

export interface OrderTrackingRecord extends OrderRecord {
  statusHistory: OrderStatusHistoryEntry[];
  canCancel: boolean;
  cancellationPolicyMessage: string;
  estimatedDeliveryDisplay: string | null;
  whatsappContactUrl: string;
  progressionSteps: OrderStatusStep[];
}

export interface PaginatedOrdersResponse {
  items: OrderTrackingRecord[];
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
  unreadNotifications: number;
  policy: {
    allowOrderCancellation: boolean;
    cancellableStatuses: string[];
    whatsappNumber: string;
  };
}

export interface OrderNotificationsResponse {
  notifications: CustomerOrderNotification[];
  unreadCount: number;
}

export interface CancelOrderResponse {
  message: string;
  order: OrderTrackingRecord;
}

export interface ReorderResponse {
  message: string;
  addedCount: number;
  skippedCount: number;
  skippedItems: Array<{ productName: string; reason: string }>;
  cart: CartSummary;
}

export interface PlaceOrderPayload {
  fulfillmentType: "DELIVERY" | "PICKUP";
  addressId?: string | null;
  deliveryDate: string;
  deliverySlot: string;
  deliveryInstructions: string | null;
  couponCode?: string | null;
  redeemPoints?: number;
  paymentMethod: PaymentMethod;
  idempotencyKey: string;
}

export interface PlaceOrderResponse {
  message: string;
  duplicatePrevented?: boolean;
  paymentInstructions?: string;
  order: OrderTrackingRecord;
}

export interface RateOrderResponse {
  message: string;
  review: OrderReviewRecord;
}
