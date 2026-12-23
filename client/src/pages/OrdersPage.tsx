import {
  ArrowRight,
  Bell,
  Calendar,
  CheckCheck,
  Clock,
  MessageCircle,
  Package,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Store,
  Truck,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import CustomerAccountHeader from "../components/CustomerAccountHeader";
import DietBadge from "../components/DietBadge";
import OrderRatingWidget from "../components/OrderRatingWidget";
import OrderStatusStepper from "../components/OrderStatusStepper";
import {
  Button,
  Container,
  EmptyState,
  ErrorState,
  Modal,
  Pagination,
  Skeleton,
  Textarea,
} from "../components/ui";
import { useCart } from "../hooks/useCart";
import { useToast } from "../hooks/useToast";
import {
  cancelMyOrder,
  fetchMyOrders,
  fetchOrderNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  reorderPastOrder,
} from "../lib/orderApi";
import {
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_META,
  formatOrderDateTime,
  isTerminalOrderStatus,
} from "../lib/orderDisplay";
import type {
  CustomerOrderNotification,
  OrderHistoryFilter,
  OrderTrackingRecord,
} from "../types/order";

const FILTER_OPTIONS: Array<{ value: OrderHistoryFilter; label: string }> = [
  { value: "ALL", label: "All Orders" },
  { value: "ACTIVE", label: "Active" },
  { value: "DELIVERED", label: "Delivered" },
  { value: "CANCELLED", label: "Cancelled / Rejected" },
];

export default function OrdersPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { refreshCart } = useCart();

  const [filter, setFilter] = useState<OrderHistoryFilter>("ALL");
  const [page, setPage] = useState(1);
  const [orders, setOrders] = useState<OrderTrackingRecord[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [notifications, setNotifications] = useState<CustomerOrderNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);

  const [reorderingOrderNo, setReorderingOrderNo] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<OrderTrackingRecord | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);

  const loadOrders = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!opts?.silent) setLoading(true);
      setError(null);
      try {
        const [ordersRes, notifRes] = await Promise.all([
          fetchMyOrders({ page, limit: 8, filter }),
          fetchOrderNotifications(),
        ]);
        setOrders(ordersRes.items);
        setTotalItems(ordersRes.pagination.totalItems);
        setTotalPages(ordersRes.pagination.totalPages);
        setNotifications(notifRes.notifications);
        setUnreadCount(notifRes.unreadCount);
      } catch (err: unknown) {
        if (!opts?.silent) {
          setError(err instanceof Error ? err.message : "Could not load your orders.");
        }
      } finally {
        if (!opts?.silent) setLoading(false);
      }
    },
    [filter, page]
  );

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  // Poll silently every 20 seconds when there is at least one active order
  useEffect(() => {
    const hasActive = orders.some((o) => !isTerminalOrderStatus(o.status));
    if (!hasActive) return;

    const timer = window.setInterval(() => {
      void loadOrders({ silent: true });
    }, 20000);

    return () => window.clearInterval(timer);
  }, [orders, loadOrders]);

  const handleFilterChange = (nextFilter: OrderHistoryFilter) => {
    setFilter(nextFilter);
    setPage(1);
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update notifications.");
    }
  };

  const handleNotificationClick = async (notif: CustomerOrderNotification) => {
    if (!notif.isRead) {
      try {
        await markNotificationRead(notif.id);
        setNotifications((prev) =>
          prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n))
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      } catch {
        // Non-blocking
      }
    }
    navigate(`/orders/${encodeURIComponent(notif.orderNumber)}`);
  };

  const handleReorder = async (orderNumber: string) => {
    setReorderingOrderNo(orderNumber);
    try {
      const res = await reorderPastOrder(orderNumber);
      await refreshCart();
      if (res.skippedCount > 0) {
        toast.info(res.message);
      } else {
        toast.success(res.message);
      }
      navigate("/cart");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not reorder items from this order.");
    } finally {
      setReorderingOrderNo(null);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      const res = await cancelMyOrder(cancelTarget.orderNumber, cancelReason);
      setOrders((prev) =>
        prev.map((o) => (o.orderNumber === cancelTarget.orderNumber ? res.order : o))
      );
      toast.success(res.message);
      setCancelTarget(null);
      setCancelReason("");
      void loadOrders({ silent: true });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not cancel this order.");
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="bg-oat py-10 sm:py-14">
      <Container size="lg">
        <CustomerAccountHeader />

        {/* Notification & Filter Bar */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter orders by status">
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleFilterChange(opt.value)}
                  className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                    active
                      ? "bg-forest text-oat shadow-sm"
                      : "border border-forest/15 bg-white text-ink-muted hover:border-forest hover:text-forest"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<Bell className="h-4 w-4 text-terracotta" />}
              onClick={() => setShowNotifications((prev) => !prev)}
            >
              Order Alerts
              {unreadCount > 0 && (
                <span className="ml-1.5 rounded-full bg-terracotta px-2 py-0.5 text-[11px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void loadOrders()}
            >
              Refresh
            </Button>
          </div>
        </div>

        {/* Notifications Drawer */}
        {showNotifications && (
          <section
            aria-label="Order status notifications"
            className="mt-5 rounded-3xl border border-forest/15 bg-white p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-forest/10 pb-3">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-terracotta" aria-hidden="true" />
                <h2 className="font-display text-lg font-semibold text-ink">
                  Order Status Notifications
                </h2>
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-forest hover:text-terracotta"
                >
                  <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Mark all as read
                </button>
              )}
            </div>

            {notifications.length === 0 ? (
              <p className="py-5 text-center text-sm text-ink-muted">
                No order notifications yet. Updates appear here as your order progresses.
              </p>
            ) : (
              <ul className="mt-3 max-h-72 divide-y divide-forest/10 overflow-y-auto">
                {notifications.map((notif) => (
                  <li key={notif.id}>
                    <button
                      type="button"
                      onClick={() => void handleNotificationClick(notif)}
                      className={`flex w-full items-start justify-between gap-4 rounded-xl px-3 py-3 text-left transition hover:bg-oat/70 ${
                        !notif.isRead ? "bg-emerald-50/60" : ""
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          {!notif.isRead && (
                            <span
                              className="h-2 w-2 shrink-0 rounded-full bg-terracotta"
                              aria-label="Unread notification"
                            />
                          )}
                          <p className="text-sm font-semibold text-ink">{notif.title}</p>
                        </div>
                        <p className="mt-0.5 text-xs text-ink-muted">{notif.message}</p>
                      </div>
                      <span className="shrink-0 text-[11px] font-medium text-ink-muted">
                        {formatOrderDateTime(notif.createdAt)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* Orders List */}
        <div className="mt-6 space-y-5">
          {loading ? (
            <div className="space-y-4">
              <Skeleton className="h-48 w-full rounded-3xl" />
              <Skeleton className="h-48 w-full rounded-3xl" />
            </div>
          ) : error ? (
            <ErrorState
              title="Could not load orders"
              message={error}
              onRetry={() => void loadOrders()}
            />
          ) : orders.length === 0 ? (
            <EmptyState
              icon={<Package className="h-6 w-6" />}
              title={filter === "ALL" ? "You haven't placed any orders yet" : "No matching orders"}
              description={
                filter === "ALL"
                  ? "Explore our millet bowls, cold-pressed smoothies, and freshly steamed healthy meals."
                  : "Try switching the filter tab above to see your other orders."
              }
              action={
                <Link to="/menu">
                  <Button variant="primary" leftIcon={<ShoppingBag className="h-4 w-4" />}>
                    Browse Healthy Menu
                  </Button>
                </Link>
              }
            />
          ) : (
            orders.map((order) => {
              const statusMeta = ORDER_STATUS_META[order.status];
              const payStatusMeta = PAYMENT_STATUS_META[order.paymentStatus];
              const isReordering = reorderingOrderNo === order.orderNumber;

              return (
                <article
                  key={order.id}
                  className="rounded-3xl border border-forest/15 bg-white p-5 shadow-sm sm:p-6"
                >
                  {/* Top Summary Header */}
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-forest/10 pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <Link
                          to={`/orders/${encodeURIComponent(order.orderNumber)}`}
                          className="font-mono text-base font-bold text-ink hover:text-forest"
                        >
                          {order.orderNumber}
                        </Link>
                        <span
                          className={`rounded-full border px-3 py-0.5 text-xs font-bold ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-oat px-2.5 py-0.5 text-xs font-semibold text-ink-muted">
                          {order.fulfillmentType === "PICKUP" ? (
                            <>
                              <Store className="h-3 w-3 text-forest" aria-hidden="true" />
                              Pickup
                            </>
                          ) : (
                            <>
                              <Truck className="h-3 w-3 text-forest" aria-hidden="true" />
                              Delivery
                            </>
                          )}
                        </span>
                      </div>
                      <p className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-ink-muted">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                          Placed {formatOrderDateTime(order.placedAt)}
                        </span>
                        {order.estimatedDeliveryDisplay && (
                          <span className="inline-flex items-center gap-1 font-semibold text-forest">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            Est. {order.estimatedDeliveryDisplay}
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="text-left sm:text-right">
                      <p className="font-display text-2xl font-bold text-ink">
                        ₹{order.totalAmount}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 sm:justify-end">
                        <span className="text-xs text-ink-muted">
                          {PAYMENT_METHOD_LABEL[order.paymentMethod] ?? order.paymentMethod}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${payStatusMeta.className}`}
                        >
                          {payStatusMeta.label}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Compact Order Progression */}
                  <div className="mt-4">
                    <OrderStatusStepper
                      compact
                      currentStatus={order.status}
                      fulfillmentType={order.fulfillmentType}
                      progressionSteps={order.progressionSteps}
                      statusHistory={order.statusHistory}
                      cancellationReason={order.cancellationReason}
                    />
                  </div>

                  {/* Ordered Products & Quantities */}
                  <ul className="mt-4 divide-y divide-forest/10 rounded-2xl bg-oat/50 px-4 py-1">
                    {order.items.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 py-2.5 text-sm"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <DietBadge dietType={item.dietType} />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-ink">
                              {item.quantity} × {item.productName}
                              {item.variantLabel ? (
                                <span className="font-normal text-ink-muted">
                                  {" "}
                                  ({item.variantLabel})
                                </span>
                              ) : null}
                            </p>
                            {item.addonsSnapshot.length > 0 && (
                              <p className="truncate text-xs text-ink-muted">
                                Add-ons: {item.addonsSnapshot.map((a) => a.name).join(", ")}
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="shrink-0 font-semibold text-ink">₹{item.lineTotal}</span>
                      </li>
                    ))}
                  </ul>

                  {order.status === "DELIVERED" && (
                    <div className="mt-3">
                      <OrderRatingWidget
                        compact
                        orderNumber={order.orderNumber}
                        initialReview={order.review}
                        onRated={(review) =>
                          setOrders((prev) =>
                            prev.map((o) => (o.id === order.id ? { ...o, review } : o))
                          )
                        }
                      />
                    </div>
                  )}

                  {/* Actions */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/orders/${encodeURIComponent(order.orderNumber)}`}>
                        <Button
                          variant="primary"
                          size="sm"
                          rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                        >
                          Track Order
                        </Button>
                      </Link>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        loading={isReordering}
                        leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                        onClick={() => void handleReorder(order.orderNumber)}
                      >
                        Reorder
                      </Button>

                      <a href={order.whatsappContactUrl} target="_blank" rel="noopener noreferrer">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          leftIcon={<MessageCircle className="h-3.5 w-3.5 text-emerald-700" />}
                        >
                          WhatsApp Support
                        </Button>
                      </a>
                    </div>

                    {order.canCancel ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-red-700 hover:bg-red-50 hover:text-red-800"
                        leftIcon={<XCircle className="h-3.5 w-3.5" />}
                        onClick={() => {
                          setCancelTarget(order);
                          setCancelReason("");
                        }}
                      >
                        Cancel Order
                      </Button>
                    ) : !isTerminalOrderStatus(order.status) ? (
                      <span className="text-xs text-ink-muted">
                        {order.cancellationPolicyMessage}
                      </span>
                    ) : null}
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Pagination */}
        {!loading && !error && totalPages > 1 && (
          <Pagination
            className="mt-8"
            currentPage={page}
            totalPages={totalPages}
            totalItems={totalItems}
            pageSize={8}
            onPageChange={setPage}
          />
        )}

        {/* Cancel Order Policy Modal */}
        <Modal
          open={Boolean(cancelTarget)}
          onClose={() => !cancelling && setCancelTarget(null)}
          title={cancelTarget ? `Cancel Order ${cancelTarget.orderNumber}?` : "Cancel Order"}
          description="Once cancelled, your kitchen preparation ticket will be closed immediately."
          size="sm"
          footer={
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={cancelling}
                onClick={() => setCancelTarget(null)}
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
                Confirm Cancellation
              </Button>
            </>
          }
        >
          <div>
            <label
              htmlFor="cancel-order-reason"
              className="block text-xs font-semibold uppercase tracking-wide text-ink-muted"
            >
              Reason for cancelling (optional)
            </label>
            <Textarea
              id="cancel-order-reason"
              rows={3}
              className="mt-1.5"
              placeholder="e.g., Changed delivery address or need to update dishes"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
            />
          </div>
        </Modal>
      </Container>
    </div>
  );
}
