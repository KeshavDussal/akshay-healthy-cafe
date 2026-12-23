import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Copy,
  CreditCard,
  History,
  MapPin,
  MessageCircle,
  Receipt,
  RefreshCw,
  RotateCcw,
  Store,
  Truck,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import DietBadge from "../components/DietBadge";
import OrderRatingWidget from "../components/OrderRatingWidget";
import OrderStatusStepper from "../components/OrderStatusStepper";
import { Button, Container, ErrorState, Modal, Skeleton, Textarea } from "../components/ui";
import { useCart } from "../hooks/useCart";
import { useToast } from "../hooks/useToast";
import {
  cancelMyOrder,
  fetchOrderDetails,
  reorderPastOrder,
  requestOrderCancellation,
} from "../lib/orderApi";
import {
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_META,
  formatOrderDateTime,
  isTerminalOrderStatus,
} from "../lib/orderDisplay";
import type { OrderStatus, OrderTrackingRecord } from "../types/order";

export default function OrderDetailPage() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { refreshCart } = useCart();

  const [order, setOrder] = useState<OrderTrackingRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [reordering, setReordering] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);

  const lastKnownStatusRef = useRef<OrderStatus | null>(null);

  const loadOrder = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!orderNumber) {
        setError("Order number is missing.");
        setLoading(false);
        return;
      }

      if (!opts?.silent) {
        setLoading(true);
      }
      setError(null);

      try {
        const res = await fetchOrderDetails(orderNumber);
        const prevStatus = lastKnownStatusRef.current;
        if (prevStatus && prevStatus !== res.order.status) {
          toast.info(
            `Order ${res.order.orderNumber} update: ${ORDER_STATUS_META[res.order.status].label}`
          );
        }
        lastKnownStatusRef.current = res.order.status;
        setOrder(res.order);
      } catch (err: unknown) {
        if (!opts?.silent) {
          setError(err instanceof Error ? err.message : "Could not load order details.");
        }
      } finally {
        if (!opts?.silent) {
          setLoading(false);
        }
      }
    },
    [orderNumber, toast]
  );

  useEffect(() => {
    void loadOrder();
  }, [loadOrder]);

  // Poll every 15s while order is active so status transitions appear live
  useEffect(() => {
    if (!order || isTerminalOrderStatus(order.status)) return;

    const timer = window.setInterval(() => {
      void loadOrder({ silent: true });
    }, 15000);

    return () => window.clearInterval(timer);
  }, [order, loadOrder]);

  const handleCopyOrderNo = () => {
    if (!order) return;
    navigator.clipboard?.writeText(order.orderNumber);
    setCopied(true);
    toast.success(`Copied order number ${order.orderNumber}`);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleReorder = async () => {
    if (!order) return;
    setReordering(true);
    try {
      const res = await reorderPastOrder(order.orderNumber);
      await refreshCart();
      if (res.skippedCount > 0) {
        toast.info(res.message);
      } else {
        toast.success(res.message);
      }
      navigate("/cart");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not add items to cart.");
    } finally {
      setReordering(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!order) return;
    if (!order.canCancel && cancelReason.trim().length < 4) {
      toast.error("Please share a short reason (at least 4 characters) for kitchen review.");
      return;
    }

    setCancelling(true);
    try {
      const res = order.canCancel
        ? await cancelMyOrder(order.orderNumber, cancelReason)
        : await requestOrderCancellation(order.orderNumber, cancelReason);
      lastKnownStatusRef.current = res.order.status;
      setOrder(res.order);
      toast.success(res.message);
      setCancelOpen(false);
      setCancelReason("");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not process cancellation.");
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <Container size="lg" className="py-12">
        <div className="space-y-4">
          <Skeleton className="h-40 w-full rounded-3xl" />
          <Skeleton className="h-56 w-full rounded-3xl" />
          <Skeleton className="h-64 w-full rounded-3xl" />
        </div>
      </Container>
    );
  }

  if (error || !order) {
    return (
      <Container size="md" className="py-12">
        <ErrorState
          title="Order tracking unavailable"
          message={error ?? "We could not find tracking details for this order."}
          onRetry={() => void loadOrder()}
        />
      </Container>
    );
  }

  const statusMeta = ORDER_STATUS_META[order.status];
  const payStatusMeta = PAYMENT_STATUS_META[order.paymentStatus];

  return (
    <div className="bg-oat py-10 sm:py-14">
      <Container size="lg">
        {/* Back Breadcrumb */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/orders"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-forest hover:text-terracotta"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to My Orders
          </Link>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => void loadOrder()}
          >
            Refresh Status
          </Button>
        </div>

        {/* Tracking Hero Header */}
        <div className="mt-4 rounded-3xl border border-forest/15 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono text-2xl font-bold text-ink">{order.orderNumber}</span>
                <button
                  type="button"
                  onClick={handleCopyOrderNo}
                  aria-label="Copy order number"
                  className="inline-flex items-center gap-1 rounded-full bg-oat px-2.5 py-1 text-xs font-semibold text-ink-muted transition hover:text-forest"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {copied ? "Copied" : "Copy"}
                </button>
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-bold ${statusMeta.badgeClass}`}
                >
                  {statusMeta.label}
                </span>
              </div>
              <p className="mt-2 text-sm text-ink-muted">
                Placed on {formatOrderDateTime(order.placedAt)} · {statusMeta.summary}
              </p>
              {order.estimatedDeliveryDisplay && (
                <div className="mt-3 inline-flex items-center gap-2 rounded-2xl bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-950">
                  <Clock className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                  <span>
                    Estimated {order.fulfillmentType === "PICKUP" ? "pickup readiness" : "delivery"}
                    : {order.estimatedDeliveryDisplay}
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={reordering}
                leftIcon={<RotateCcw className="h-4 w-4" />}
                onClick={() => void handleReorder()}
              >
                Reorder Items
              </Button>
              <a href={order.whatsappContactUrl} target="_blank" rel="noopener noreferrer">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  leftIcon={<MessageCircle className="h-4 w-4 text-emerald-700" />}
                >
                  Chat on WhatsApp
                </Button>
              </a>
              {order.canCancel ? (
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  leftIcon={<XCircle className="h-4 w-4" />}
                  onClick={() => setCancelOpen(true)}
                >
                  Cancel Order
                </Button>
              ) : (
                !isTerminalOrderStatus(order.status) &&
                order.cancellationRequestStatus !== "PENDING" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="border-red-300 text-red-700 hover:bg-red-50"
                    leftIcon={<XCircle className="h-4 w-4" />}
                    onClick={() => setCancelOpen(true)}
                  >
                    Request Cancellation
                  </Button>
                )
              )}
            </div>
          </div>

          {/* Progression Stepper */}
          <div className="mt-7 border-t border-forest/10 pt-6">
            <OrderStatusStepper
              currentStatus={order.status}
              fulfillmentType={order.fulfillmentType}
              progressionSteps={order.progressionSteps}
              statusHistory={order.statusHistory}
              cancellationReason={order.cancellationReason}
            />
          </div>

          {order.cancellationRequestStatus === "PENDING" && (
            <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
              <strong>Cancellation Request Pending:</strong> Your request (&ldquo;
              {order.cancellationRequestReason}&rdquo;) is awaiting kitchen owner approval.
            </p>
          )}

          {order.cancellationRequestStatus === "DECLINED" && order.cancellationResolvedNote && (
            <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900">
              <strong>Cancellation Request Declined:</strong> {order.cancellationResolvedNote}
            </p>
          )}

          {!order.canCancel && !isTerminalOrderStatus(order.status) && (
            <p className="mt-3 rounded-xl bg-amber-50/70 px-3.5 py-2 text-xs text-amber-950">
              {order.cancellationPolicyMessage} You may submit a cancellation request for kitchen
              review or reach us on WhatsApp above.
            </p>
          )}

          {order.status === "DELIVERED" && (
            <div className="mt-5">
              <OrderRatingWidget
                orderNumber={order.orderNumber}
                initialReview={order.review}
                onRated={(review) => setOrder((prev) => (prev ? { ...prev, review } : prev))}
              />
            </div>
          )}
        </div>

        {/* Details Grid */}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Ordered Items + Activity Timeline */}
          <div className="space-y-6 lg:col-span-7">
            <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2 border-b border-forest/10 pb-3">
                <Receipt className="h-5 w-5 text-terracotta" aria-hidden="true" />
                <h2 className="font-display text-xl font-semibold text-ink">Ordered Dishes</h2>
              </div>

              <ul className="divide-y divide-forest/10">
                {order.items.map((item) => (
                  <li key={item.id} className="flex items-start gap-4 py-4">
                    <img
                      src={item.imageUrl}
                      alt={item.productName}
                      className="h-16 w-16 shrink-0 rounded-2xl object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <DietBadge dietType={item.dietType} />
                        <p className="font-display text-base font-semibold text-ink">
                          {item.productName}
                        </p>
                      </div>
                      <p className="mt-1 text-xs text-ink-muted">
                        Qty: {item.quantity}
                        {item.variantLabel ? ` · Portion: ${item.variantLabel}` : ""}
                      </p>
                      {item.addonsSnapshot.length > 0 && (
                        <p className="mt-0.5 text-xs text-ink-muted">
                          Add-ons:{" "}
                          {item.addonsSnapshot.map((a) => `${a.name} (+₹${a.price})`).join(", ")}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-ink">₹{item.lineTotal}</p>
                      <p className="text-[11px] text-ink-muted">₹{item.unitPrice} each</p>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="mt-2 space-y-2 border-t border-forest/10 pt-4 text-sm">
                <div className="flex justify-between text-ink-muted">
                  <span>Items Subtotal</span>
                  <span>₹{order.subtotal}</span>
                </div>
                {Boolean(order.couponDiscount && order.couponDiscount > 0) && (
                  <div className="flex justify-between font-medium text-emerald-700">
                    <span>Promo Coupon ({order.couponCode ?? "APPLIED"})</span>
                    <span>-₹{order.couponDiscount}</span>
                  </div>
                )}
                {Boolean(order.loyaltyDiscount && order.loyaltyDiscount > 0) && (
                  <div className="flex justify-between font-medium text-emerald-700">
                    <span>Loyalty Points ({order.loyaltyPointsRedeemed ?? 0} pts)</span>
                    <span>-₹{order.loyaltyDiscount}</span>
                  </div>
                )}
                {Boolean(order.loyaltyPointsEarned && order.loyaltyPointsEarned > 0) && (
                  <div className="flex justify-between font-medium text-forest">
                    <span>Loyalty Points Earned</span>
                    <span>+{order.loyaltyPointsEarned} pts</span>
                  </div>
                )}
                <div className="flex justify-between text-ink-muted">
                  <span>Delivery Charge</span>
                  <span>{order.deliveryFee === 0 ? "FREE" : `₹${order.deliveryFee}`}</span>
                </div>
                {order.discountSavings > 0 && (
                  <div className="flex justify-between font-medium text-emerald-700">
                    <span>Discount Savings</span>
                    <span>-₹{order.discountSavings}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-forest/10 pt-3 font-display text-lg font-bold text-ink">
                  <span>Total Amount</span>
                  <span>₹{order.totalAmount}</span>
                </div>
              </div>
            </section>

            {/* Status Timeline */}
            <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2 border-b border-forest/10 pb-3">
                <History className="h-5 w-5 text-forest" aria-hidden="true" />
                <h2 className="font-display text-xl font-semibold text-ink">
                  Order Activity Timeline
                </h2>
              </div>

              {order.statusHistory.length === 0 ? (
                <p className="mt-4 text-sm text-ink-muted">
                  Order placed at {formatOrderDateTime(order.placedAt)}.
                </p>
              ) : (
                <ul className="mt-4 space-y-4">
                  {[...order.statusHistory].reverse().map((entry) => {
                    const meta = ORDER_STATUS_META[entry.status];
                    return (
                      <li key={entry.id} className="flex items-start gap-3">
                        <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-forest" />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-ink">{meta.label}</p>
                            <span className="text-xs text-ink-muted">
                              {formatOrderDateTime(entry.createdAt)}
                            </span>
                          </div>
                          {entry.note && (
                            <p className="mt-0.5 text-xs text-ink-muted">{entry.note}</p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          {/* Right: Fulfillment, Address & Payment */}
          <div className="space-y-6 lg:col-span-5">
            <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2">
                {order.fulfillmentType === "PICKUP" ? (
                  <Store className="h-5 w-5 text-terracotta" aria-hidden="true" />
                ) : (
                  <Truck className="h-5 w-5 text-terracotta" aria-hidden="true" />
                )}
                <h2 className="font-display text-xl font-semibold text-ink">
                  {order.fulfillmentType === "PICKUP" ? "Pickup Details" : "Delivery Details"}
                </h2>
              </div>

              <div className="mt-4 space-y-3 text-sm">
                <div className="rounded-2xl bg-oat/70 p-3.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    Scheduled Slot
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 font-semibold text-ink">
                    <Calendar className="h-4 w-4 text-forest" aria-hidden="true" />
                    {order.deliveryDate} · {order.deliverySlotLabel}
                  </p>
                </div>

                {order.fulfillmentType === "PICKUP" ? (
                  <div className="rounded-2xl bg-oat/70 p-3.5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                      Kitchen Pickup Address
                    </p>
                    <p className="mt-1 font-medium text-ink">
                      {order.pickupAddressSnapshot ?? "Akshav Healthy Cafe Cloud Kitchen"}
                    </p>
                  </div>
                ) : order.deliveryAddressSnapshot ? (
                  <div className="rounded-2xl bg-oat/70 p-3.5">
                    <p className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                      <MapPin className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                      {order.deliveryAddressSnapshot.label}
                    </p>
                    <p className="mt-1 font-semibold text-ink">
                      {order.deliveryAddressSnapshot.recipientName} (
                      {order.deliveryAddressSnapshot.contactPhone})
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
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
                ) : null}

                {order.deliveryInstructions && (
                  <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
                    <strong>Instructions:</strong> {order.deliveryInstructions}
                  </p>
                )}
              </div>
            </section>

            <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-terracotta" aria-hidden="true" />
                <h2 className="font-display text-xl font-semibold text-ink">Payment Summary</h2>
              </div>

              <div className="mt-4 flex items-center justify-between text-sm">
                <span className="text-ink-muted">Method</span>
                <span className="font-semibold text-ink">
                  {PAYMENT_METHOD_LABEL[order.paymentMethod] ?? order.paymentMethod}
                </span>
              </div>
              <div className="mt-2.5 flex items-center justify-between text-sm">
                <span className="text-ink-muted">Status</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${payStatusMeta.className}`}
                >
                  {payStatusMeta.label}
                </span>
              </div>
            </section>
          </div>
        </div>

        {/* Cancel Modal */}
        <Modal
          open={cancelOpen}
          onClose={() => !cancelling && setCancelOpen(false)}
          title={
            order.canCancel
              ? `Cancel Order ${order.orderNumber}?`
              : `Request Cancellation for ${order.orderNumber}`
          }
          description={
            order.canCancel
              ? "Confirm cancellation below. Once cancelled, the order cannot be resumed."
              : "Since your meal may already be queued or cooking, our kitchen owner will review this request."
          }
          size="sm"
          footer={
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={cancelling}
                onClick={() => setCancelOpen(false)}
              >
                Keep Order
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                loading={cancelling}
                onClick={() => void handleConfirmCancel()}
              >
                {order.canCancel ? "Confirm Cancellation" : "Send Cancellation Request"}
              </Button>
            </>
          }
        >
          <div>
            <label
              htmlFor="detail-cancel-reason"
              className="block text-xs font-semibold uppercase tracking-wide text-ink-muted"
            >
              Reason for cancelling {order.canCancel ? "(optional)" : "(required)"}
            </label>
            <Textarea
              id="detail-cancel-reason"
              rows={3}
              className="mt-1.5"
              placeholder="Tell our kitchen why you need to cancel..."
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
            />
          </div>
        </Modal>
      </Container>
    </div>
  );
}
