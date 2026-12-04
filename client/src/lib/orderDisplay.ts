import type { OrderStatus, PaymentMethod, PaymentStatus } from "../types/order";

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; badgeClass: string; summary: string }
> = {
  PLACED: {
    label: "Order Placed",
    badgeClass: "bg-emerald-100 text-emerald-900 border-emerald-200",
    summary: "Received by Akshav Healthy Cafe.",
  },
  ACCEPTED: {
    label: "Accepted",
    badgeClass: "bg-teal-100 text-teal-900 border-teal-200",
    summary: "Kitchen has accepted your order.",
  },
  PREPARING: {
    label: "Preparing Fresh",
    badgeClass: "bg-amber-100 text-amber-900 border-amber-200",
    summary: "Being freshly prepared in our home kitchen.",
  },
  READY_FOR_DELIVERY: {
    label: "Ready for Dispatch",
    badgeClass: "bg-blue-100 text-blue-900 border-blue-200",
    summary: "Packed safely and ready for dispatch / pickup.",
  },
  OUT_FOR_DELIVERY: {
    label: "Out for Delivery",
    badgeClass: "bg-indigo-100 text-indigo-900 border-indigo-200",
    summary: "On the way to your doorstep.",
  },
  DELIVERED: {
    label: "Delivered",
    badgeClass: "bg-forest text-oat border-forest",
    summary: "Delivered. Enjoy your healthy meal!",
  },
  CANCELLED: {
    label: "Cancelled",
    badgeClass: "bg-red-100 text-red-900 border-red-200",
    summary: "This order was cancelled.",
  },
  REJECTED: {
    label: "Rejected",
    badgeClass: "bg-red-100 text-red-900 border-red-200",
    summary: "Kitchen could not fulfill this order.",
  },
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  CASH_ON_DELIVERY: "Cash on Delivery / Pickup",
  UPI_ON_DELIVERY: "UPI on Delivery / Pickup",
  ONLINE_RAZORPAY: "Online Payment (Razorpay)",
};

export const PAYMENT_STATUS_META: Record<PaymentStatus, { label: string; className: string }> = {
  PENDING: { label: "Payment Pending", className: "bg-amber-100 text-amber-900" },
  AUTHORIZED: { label: "Authorized", className: "bg-blue-100 text-blue-900" },
  PAID: { label: "Paid", className: "bg-emerald-100 text-emerald-900" },
  FAILED: { label: "Failed", className: "bg-red-100 text-red-900" },
  REFUNDED: { label: "Refunded", className: "bg-slate-100 text-slate-800" },
};

export function formatOrderDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function isTerminalOrderStatus(status: OrderStatus): boolean {
  return status === "DELIVERED" || status === "CANCELLED" || status === "REJECTED";
}
