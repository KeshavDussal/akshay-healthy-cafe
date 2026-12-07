import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  MapPin,
  Package,
  Receipt,
  ShoppingBag,
  Sparkles,
  Store,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import DietBadge from "../components/DietBadge";
import { Button, Container, ErrorState, Skeleton } from "../components/ui";
import { useToast } from "../hooks/useToast";
import { fetchOrderConfirmation } from "../lib/orderApi";
import type { OrderRecord, OrderStatus, PaymentMethod } from "../types/order";

const STATUS_BADGE: Record<OrderStatus, { label: string; className: string }> = {
  PLACED: { label: "Order Placed", className: "bg-emerald-100 text-emerald-900" },
  ACCEPTED: { label: "Accepted by Kitchen", className: "bg-teal-100 text-teal-900" },
  PREPARING: { label: "Preparing Fresh", className: "bg-amber-100 text-amber-900" },
  READY_FOR_DELIVERY: { label: "Ready for Dispatch", className: "bg-blue-100 text-blue-900" },
  OUT_FOR_DELIVERY: { label: "Out for Delivery", className: "bg-indigo-100 text-indigo-900" },
  DELIVERED: { label: "Delivered", className: "bg-forest text-oat" },
  CANCELLED: { label: "Cancelled", className: "bg-red-100 text-red-900" },
  REJECTED: { label: "Rejected", className: "bg-red-100 text-red-900" },
};

const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  CASH_ON_DELIVERY: "Cash on Delivery / Pickup",
  UPI_ON_DELIVERY: "UPI on Delivery / Pickup",
  ONLINE_RAZORPAY: "Online Payment (Razorpay)",
};

export default function OrderConfirmationPage() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const location = useLocation();
  const { toast } = useToast();

  const routerState = location.state as {
    order?: OrderRecord;
    paymentInstructions?: string;
  } | null;

  const [order, setOrder] = useState<OrderRecord | null>(routerState?.order ?? null);
  const [loading, setLoading] = useState<boolean>(!routerState?.order);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadOrder = useCallback(() => {
    if (!orderNumber) {
      setError("Order number is missing.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    fetchOrderConfirmation(orderNumber)
      .then((res) => setOrder(res.order))
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Could not load order confirmation.");
      })
      .finally(() => setLoading(false));
  }, [orderNumber]);

  useEffect(() => {
    if (!order || order.orderNumber !== orderNumber) {
      loadOrder();
    }
  }, [order, orderNumber, loadOrder]);

  const handleCopyOrderNumber = async () => {
    if (!order) return;
    try {
      await navigator.clipboard.writeText(order.orderNumber);
    } catch {
      // ignore clipboard errors in restricted browsers
    }
    setCopied(true);
    toast.success(`Order number ${order.orderNumber} copied!`);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="bg-oat py-12">
        <Container size="md">
          <Skeleton className="h-44 rounded-3xl" />
          <Skeleton className="mt-6 h-72 rounded-3xl" />
        </Container>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="bg-oat py-12">
        <Container size="md">
          <ErrorState
            title="Order Confirmation Not Found"
            message={error ?? "Unable to locate this order."}
            onRetry={loadOrder}
          />
          <div className="mt-6 flex justify-center">
            <Link to="/menu">
              <Button variant="primary">Return to Menu</Button>
            </Link>
          </div>
        </Container>
      </div>
    );
  }

  const statusMeta = STATUS_BADGE[order.status] ?? STATUS_BADGE.PLACED;

  return (
    <div className="bg-oat py-10 sm:py-14">
      <Container size="lg">
        {/* Confirmation Hero Banner */}
        <div className="rounded-3xl border border-emerald-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800">
                <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
              </span>
              <div>
                <span
                  className={`inline-block rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${statusMeta.className}`}
                >
                  {statusMeta.label}
                </span>
                <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-ink">
                  Thank You, {order.customerName.split(" ")[0]}! Your Order Is Confirmed
                </h1>
                <p className="mt-1 text-sm text-ink-muted">
                  Our home cloud kitchen has received your order and will prepare every dish fresh
                  before dispatch.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-forest/15 bg-oat/70 p-4 text-left sm:text-right">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                Order Number
              </span>
              <div className="mt-1 flex items-center gap-2 sm:justify-end">
                <code className="font-mono text-base font-bold text-forest">
                  {order.orderNumber}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyOrderNumber()}
                  aria-label="Copy order number"
                  className="rounded-lg border border-forest/20 bg-white p-1.5 text-forest hover:bg-forest hover:text-oat"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
              <p className="mt-1 text-[11px] text-ink-muted">
                Placed{" "}
                {new Date(order.placedAt).toLocaleString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </p>
            </div>
          </div>
        </div>

        {/* Order Details Grid */}
        <div className="mt-8 grid gap-8 lg:grid-cols-12 lg:items-start">
          {/* Left: Ordered Items Snapshot */}
          <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm sm:p-8 lg:col-span-7">
            <div className="flex items-center gap-2.5 border-b border-forest/10 pb-4">
              <Receipt className="h-5 w-5 text-terracotta" aria-hidden="true" />
              <h2 className="font-display text-2xl font-semibold text-ink">
                Ordered Items ({order.items.reduce((sum, i) => sum + i.quantity, 0)} qty)
              </h2>
            </div>

            <div className="mt-5 divide-y divide-forest/10">
              {order.items.map((item) => (
                <div key={item.id} className="flex items-start gap-4 py-4 first:pt-0 last:pb-0">
                  <img
                    src={item.imageUrl}
                    alt={item.productName}
                    className="h-20 w-20 shrink-0 rounded-xl bg-oat-warm object-cover"
                  />
                  <div className="flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <DietBadge dietType={item.dietType} />
                          <h3 className="font-semibold text-ink">{item.productName}</h3>
                        </div>
                        {item.variantLabel && (
                          <p className="mt-0.5 text-xs text-ink-muted">
                            Portion: <strong className="text-ink">{item.variantLabel}</strong>
                          </p>
                        )}
                        {Array.isArray(item.addonsSnapshot) && item.addonsSnapshot.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {item.addonsSnapshot.map((addon) => (
                              <span
                                key={addon.id}
                                className="rounded-md bg-oat px-2 py-0.5 text-[11px] font-medium text-ink"
                              >
                                + {addon.name} (₹{addon.price})
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="text-right">
                        <p className="text-base font-bold text-forest">₹{item.lineTotal}</p>
                        <p className="text-xs text-ink-muted">
                          {item.quantity} × ₹{item.unitPrice}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Totals Breakdown */}
            <div className="mt-6 space-y-2 border-t border-forest/10 pt-5 text-sm">
              <div className="flex items-center justify-between text-ink-muted">
                <span>Items Original Value</span>
                <span className="font-medium text-ink">₹{order.originalSubtotal}</span>
              </div>
              {order.discountSavings > 0 && (
                <div className="flex items-center justify-between text-emerald-700">
                  <span className="inline-flex items-center gap-1">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Kitchen Discount Savings
                  </span>
                  <span className="font-semibold">-₹{order.discountSavings}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-ink-muted">
                <span>Subtotal</span>
                <span className="font-semibold text-ink">₹{order.subtotal}</span>
              </div>
              {Boolean(order.couponDiscount && order.couponDiscount > 0) && (
                <div className="flex items-center justify-between text-emerald-700">
                  <span>Promo Coupon ({order.couponCode ?? "APPLIED"})</span>
                  <span className="font-semibold">-₹{order.couponDiscount}</span>
                </div>
              )}
              {Boolean(order.loyaltyDiscount && order.loyaltyDiscount > 0) && (
                <div className="flex items-center justify-between text-emerald-700">
                  <span>Loyalty Points ({order.loyaltyPointsRedeemed ?? 0} pts)</span>
                  <span className="font-semibold">-₹{order.loyaltyDiscount}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-ink-muted">
                <span>
                  {order.fulfillmentType === "PICKUP" ? "Self-Pickup" : "Delivery Charge"}
                </span>
                {order.deliveryFee === 0 ? (
                  <span className="font-bold text-emerald-700">FREE</span>
                ) : (
                  <span className="font-semibold text-ink">₹{order.deliveryFee}</span>
                )}
              </div>
              <div className="flex items-center justify-between border-t border-forest/10 pt-3 text-lg font-bold text-ink">
                <span>Total Amount</span>
                <span className="text-2xl text-forest">₹{order.totalAmount}</span>
              </div>
            </div>
          </section>

          {/* Right: Customer, Fulfillment & Payment Snapshots */}
          <div className="space-y-6 lg:col-span-5">
            {/* Delivery / Pickup Schedule & Location */}
            <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2">
                {order.fulfillmentType === "PICKUP" ? (
                  <Store className="h-5 w-5 text-forest" aria-hidden="true" />
                ) : (
                  <MapPin className="h-5 w-5 text-terracotta" aria-hidden="true" />
                )}
                <h2 className="font-display text-xl font-semibold text-ink">
                  {order.fulfillmentType === "PICKUP"
                    ? "Self-Pickup Details"
                    : "Delivery Address & Schedule"}
                </h2>
              </div>

              <div className="mt-4 space-y-3 text-sm">
                <div className="rounded-2xl bg-oat/70 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-forest">Customer</p>
                  <p className="mt-1 font-semibold text-ink">{order.customerName}</p>
                  <p className="text-xs text-ink-muted">
                    {order.customerEmail}
                    {order.customerPhone ? ` · ${order.customerPhone}` : ""}
                  </p>
                </div>

                {order.deliveryAddressSnapshot ? (
                  <div className="rounded-2xl bg-oat/70 p-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-forest">
                      Delivering To ({order.deliveryAddressSnapshot.label})
                    </p>
                    <p className="mt-1 font-semibold text-ink">
                      {order.deliveryAddressSnapshot.recipientName} ·{" "}
                      {order.deliveryAddressSnapshot.contactPhone}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                      {order.deliveryAddressSnapshot.addressLine1}
                      {order.deliveryAddressSnapshot.addressLine2
                        ? `, ${order.deliveryAddressSnapshot.addressLine2}`
                        : ""}
                      {order.deliveryAddressSnapshot.landmark
                        ? ` (Near ${order.deliveryAddressSnapshot.landmark})`
                        : ""}
                      <br />
                      {order.deliveryAddressSnapshot.city}, {order.deliveryAddressSnapshot.state} –{" "}
                      {order.deliveryAddressSnapshot.pincode}
                    </p>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-oat/70 p-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-forest">
                      Kitchen Pickup Location
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-ink">
                      {order.pickupAddressSnapshot ?? "Akshav Home Kitchen, Indiranagar, Bengaluru"}
                    </p>
                  </div>
                )}

                <div className="flex items-start gap-2.5 rounded-2xl border border-forest/15 p-3.5 text-xs">
                  <Calendar
                    className="mt-0.5 h-4 w-4 shrink-0 text-terracotta"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-bold text-ink">{order.deliveryDate}</p>
                    <p className="text-ink-muted">{order.deliverySlotLabel}</p>
                  </div>
                </div>

                {order.deliveryInstructions && (
                  <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
                    <strong>Special Instructions:</strong> {order.deliveryInstructions}
                  </p>
                )}
              </div>
            </section>

            {/* Payment Card */}
            <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-terracotta" aria-hidden="true" />
                <h2 className="font-display text-xl font-semibold text-ink">Payment Information</h2>
              </div>

              <div className="mt-4 flex items-center justify-between text-sm">
                <span className="text-ink-muted">Method</span>
                <span className="font-semibold text-ink">
                  {PAYMENT_LABEL[order.paymentMethod] ?? order.paymentMethod}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between text-sm">
                <span className="text-ink-muted">Status</span>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                  {order.paymentStatus}
                </span>
              </div>
              {routerState?.paymentInstructions && (
                <p className="mt-3 rounded-xl bg-oat p-3 text-xs text-ink-muted">
                  {routerState.paymentInstructions}
                </p>
              )}
            </section>

            <div className="flex flex-col gap-3">
              <Link to={`/orders/${encodeURIComponent(order.orderNumber)}`}>
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  leftIcon={<Package className="h-4 w-4" />}
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Track Live Order Status
                </Button>
              </Link>
              <Link to="/orders">
                <Button variant="outline" fullWidth>
                  View All My Orders
                </Button>
              </Link>
              <Link to="/menu">
                <Button variant="ghost" fullWidth leftIcon={<ShoppingBag className="h-4 w-4" />}>
                  Order More Healthy Food
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </Container>
    </div>
  );
}
