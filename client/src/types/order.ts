import type { DietType } from "./storefront";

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
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  deliveryAddressSnapshot: DeliveryAddressSnapshot | null;
  pickupAddressSnapshot: string | null;
  originalSubtotal: number;
  discountSavings: number;
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentProvider: string;
  gatewayOrderId: string | null;
  items: OrderItemSnapshot[];
  placedAt: string;
  updatedAt: string;
}

export interface PlaceOrderPayload {
  fulfillmentType: "DELIVERY" | "PICKUP";
  addressId?: string | null;
  deliveryDate: string;
  deliverySlot: string;
  deliveryInstructions: string | null;
  paymentMethod: PaymentMethod;
  idempotencyKey: string;
}

export interface PlaceOrderResponse {
  message: string;
  duplicatePrevented?: boolean;
  paymentInstructions?: string;
  order: OrderRecord;
}
