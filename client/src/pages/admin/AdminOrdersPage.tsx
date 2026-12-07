import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  CreditCard,
  Download,
  FileText,
  History,
  Mail,
  MapPin,
  PackageCheck,
  Phone,
  Printer,
  RefreshCw,
  Search,
  Store,
  Truck,
  User,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import AdminHeader from "../../components/AdminHeader";
import DietBadge from "../../components/DietBadge";
import {
  Button,
  Container,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Pagination,
  Select,
  Skeleton,
  Textarea,
} from "../../components/ui";
import { useToast } from "../../hooks/useToast";
import { downloadOrderSummaryText, printOrderSheet } from "../../lib/adminOrderExport";
import {
  fetchAdminOrders,
  resolveAdminCancellationRequest,
  saveAdminOrderNotes,
  updateAdminOrderPaymentStatus,
  updateAdminOrderStatus,
} from "../../lib/adminOrdersApi";
import {
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_META,
  formatOrderDateTime,
} from "../../lib/orderDisplay";
import type {
  AdminOrderCounts,
  AdminOrderRecord,
  AdminOrderStatusFilter,
  AdminPaymentStatusFilter,
} from "../../types/adminOrders";
import type { OrderStatus, PaymentStatus } from "../../types/order";

interface FilterChip {
  key: AdminOrderStatusFilter;
  label: string;
  countKey: keyof AdminOrderCounts;
}

const FILTER_CHIPS: FilterChip[] = [
  { key: "ALL", label: "All Orders", countKey: "all" },
  { key: "ACTIVE", label: "Active Queue", countKey: "active" },
  { key: "PLACED", label: "New (Placed)", countKey: "placed" },
  { key: "ACCEPTED", label: "Accepted", countKey: "accepted" },
  { key: "PREPARING", label: "Preparing", countKey: "preparing" },
  { key: "READY_FOR_DELIVERY", label: "Ready", countKey: "readyForDelivery" },
  { key: "OUT_FOR_DELIVERY", label: "Out for Delivery", countKey: "outForDelivery" },
  { key: "DELIVERED", label: "Delivered", countKey: "delivered" },
  { key: "CANCELLATION_REQUESTED", label: "Cancel Requests", countKey: "cancellationRequests" },
  { key: "CANCELLED", label: "Cancelled", countKey: "cancelled" },
  { key: "REJECTED", label: "Rejected", countKey: "rejected" },
];

const PAYMENT_OPTIONS: Array<{ value: PaymentStatus; label: string }> = [
  { value: "PENDING", label: "Payment Pending" },
  { value: "AUTHORIZED", label: "Authorized" },
  { value: "PAID", label: "Paid (Settled)" },
  { value: "FAILED", label: "Failed" },
  { value: "REFUNDED", label: "Refunded" },
];

export default function AdminOrdersPage() {
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const initialSearch = (searchParams.get("search") ?? "").trim();

  const [statusFilter, setStatusFilter] = useState<AdminOrderStatusFilter>("ALL");
  const [paymentFilter, setPaymentFilter] = useState<AdminPaymentStatusFilter>("ALL");
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [appliedSearch, setAppliedSearch] = useState(initialSearch);
  const [page, setPage] = useState(1);

  useEffect(() => {
    const paramSearch = (searchParams.get("search") ?? "").trim();
    if (paramSearch && paramSearch !== appliedSearch) {
      setSearchInput(paramSearch);
      setAppliedSearch(paramSearch);
      setPage(1);
    }
  }, [searchParams, appliedSearch]);

  const [orders, setOrders] = useState<AdminOrderRecord[]>([]);
  const [counts, setCounts] = useState<AdminOrderCounts | null>(null);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedOrderNumber, setSelectedOrderNumber] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Detail inspector form states synced to selected order
  const [internalNotesDraft, setInternalNotesDraft] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);
  const [etaDraft, setEtaDraft] = useState("");
  const [paymentDraft, setPaymentDraft] = useState<PaymentStatus>("PENDING");
  const [savingPayment, setSavingPayment] = useState(false);
  const [mutatingStatus, setMutatingStatus] = useState(false);

  // Reject / Cancel modal state
  const [modalAction, setModalAction] = useState<"REJECT" | "CANCEL" | "DELIVER" | null>(null);
  const [modalReason, setModalReason] = useState("");
  const [markPaidOnDeliver, setMarkPaidOnDeliver] = useState(true);

  // Cancellation request resolution state
  const [cancelResolutionNote, setCancelResolutionNote] = useState("");
  const [refundOnApprove, setRefundOnApprove] = useState(false);
  const [resolvingCancelReq, setResolvingCancelReq] = useState(false);

  const selectedOrder =
    orders.find((o) => o.orderNumber === selectedOrderNumber) ?? orders[0] ?? null;

  useEffect(() => {
    if (!selectedOrder) return;
    setInternalNotesDraft(selectedOrder.internalNotes ?? "");
    setEtaDraft(selectedOrder.estimatedDeliveryText ?? "");
    setPaymentDraft(selectedOrder.paymentStatus);
    setMarkPaidOnDeliver(selectedOrder.paymentStatus !== "PAID");
    setCancelResolutionNote("");
    setRefundOnApprove(selectedOrder.paymentStatus === "PAID");
  }, [selectedOrder]);

  const loadOrders = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (opts?.silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const res = await fetchAdminOrders({
          page,
          limit: 15,
          status: statusFilter,
          paymentStatus: paymentFilter,
          search: appliedSearch,
        });
        setOrders(res.items);
        setCounts(res.counts);
        setTotalItems(res.pagination.totalItems);
        setTotalPages(res.pagination.totalPages);
        setSelectedOrderNumber((prev) => {
          if (prev && res.items.some((o) => o.orderNumber === prev)) {
            return prev;
          }
          return res.items[0]?.orderNumber ?? null;
        });
      } catch (err: unknown) {
        if (!opts?.silent) {
          setError(err instanceof Error ? err.message : "Could not load orders.");
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [appliedSearch, page, paymentFilter, statusFilter]
  );

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  // Keep kitchen queue fresh every 20 seconds
  useEffect(() => {
    const timer = window.setInterval(() => {
      void loadOrders({ silent: true });
    }, 20000);
    return () => window.clearInterval(timer);
  }, [loadOrders]);

  const handleSearchSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
  };

  const replaceOrderInState = (updated: AdminOrderRecord) => {
    setOrders((prev) => prev.map((o) => (o.orderNumber === updated.orderNumber ? updated : o)));
    void loadOrders({ silent: true });
  };

  const handleStatusTransition = async (
    targetStatus: OrderStatus,
    extra?: { rejectionReason?: string; cancellationReason?: string; markAsPaid?: boolean }
  ) => {
    if (!selectedOrder) return;
    setMutatingStatus(true);
    try {
      const res = await updateAdminOrderStatus(selectedOrder.orderNumber, {
        status: targetStatus,
        estimatedDeliveryText: etaDraft.trim() || undefined,
        rejectionReason: extra?.rejectionReason,
        cancellationReason: extra?.cancellationReason,
        markAsPaid: extra?.markAsPaid,
      });
      replaceOrderInState(res.order);
      toast.success(res.message);
      setModalAction(null);
      setModalReason("");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update order status.");
    } finally {
      setMutatingStatus(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!selectedOrder) return;
    setSavingNotes(true);
    try {
      const res = await saveAdminOrderNotes(selectedOrder.orderNumber, internalNotesDraft);
      replaceOrderInState(res.order);
      toast.success(res.message);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not save preparation notes.");
    } finally {
      setSavingNotes(false);
    }
  };

  const handleSavePaymentStatus = async () => {
    if (!selectedOrder) return;
    setSavingPayment(true);
    try {
      const res = await updateAdminOrderPaymentStatus(selectedOrder.orderNumber, {
        paymentStatus: paymentDraft,
      });
      replaceOrderInState(res.order);
      toast.success(res.message);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not update payment status.");
    } finally {
      setSavingPayment(false);
    }
  };

  const handleResolveCancellationRequest = async (action: "APPROVE" | "DECLINE") => {
    if (!selectedOrder) return;
    setResolvingCancelReq(true);
    try {
      const res = await resolveAdminCancellationRequest(selectedOrder.orderNumber, {
        action,
        resolutionNote: cancelResolutionNote.trim() || undefined,
        markRefunded: action === "APPROVE" ? refundOnApprove : false,
      });
      replaceOrderInState(res.order);
      toast.success(res.message);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not process cancellation request.");
    } finally {
      setResolvingCancelReq(false);
    }
  };

  return (
    <div className="bg-oat py-10 sm:py-14">
      <Container size="xl">
        <AdminHeader />

        {/* Title + Search & Filter Toolbar */}
        <div className="mt-8 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-terracotta">
                Kitchen Dispatch &amp; Fulfillment
              </span>
              <h2 className="mt-1 font-display text-2xl font-bold text-ink">
                Customer Order Management
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
                <div className="w-64 sm:w-72">
                  <Input
                    aria-label="Search orders by order number or customer"
                    placeholder="Order #, customer name, phone..."
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    leftAddon={<Search className="h-4 w-4" aria-hidden="true" />}
                  />
                </div>
                <Button type="submit" variant="primary" size="sm">
                  Search
                </Button>
                {appliedSearch && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSearchInput("");
                      setAppliedSearch("");
                      setPage(1);
                    }}
                  >
                    Clear
                  </Button>
                )}
              </form>

              <div className="w-44">
                <Select
                  aria-label="Filter by payment status"
                  value={paymentFilter}
                  options={[{ value: "ALL", label: "All Payments" }, ...PAYMENT_OPTIONS]}
                  onChange={(e) => {
                    setPaymentFilter(e.target.value as AdminPaymentStatusFilter);
                    setPage(1);
                  }}
                />
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={refreshing}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => void loadOrders({ silent: true })}
              >
                Refresh
              </Button>
            </div>
          </div>

          {/* Status Filter Chips */}
          <div
            className="flex flex-wrap gap-2 rounded-2xl border border-forest/10 bg-white p-3"
            role="tablist"
            aria-label="Filter orders by status"
          >
            {FILTER_CHIPS.map((chip) => {
              const active = statusFilter === chip.key;
              const badgeCount = counts ? counts[chip.countKey] : undefined;
              const highlightRequests =
                chip.key === "CANCELLATION_REQUESTED" && (badgeCount ?? 0) > 0 && !active;

              return (
                <button
                  key={chip.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setStatusFilter(chip.key);
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? "bg-forest text-oat shadow-sm"
                      : highlightRequests
                        ? "border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                        : "border border-forest/15 bg-oat/50 text-ink-muted hover:border-forest hover:text-forest"
                  }`}
                >
                  <span>{chip.label}</span>
                  {typeof badgeCount === "number" && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                        active ? "bg-oat/20 text-oat" : "bg-white text-ink"
                      }`}
                    >
                      {badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Master-Detail Content */}
        {loading ? (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              <Skeleton className="h-28 w-full rounded-2xl" />
              <Skeleton className="h-28 w-full rounded-2xl" />
              <Skeleton className="h-28 w-full rounded-2xl" />
            </div>
            <div className="lg:col-span-7">
              <Skeleton className="h-96 w-full rounded-3xl" />
            </div>
          </div>
        ) : error ? (
          <div className="mt-6">
            <ErrorState
              title="Could not load orders"
              message={error}
              onRetry={() => void loadOrders()}
            />
          </div>
        ) : orders.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              title="No matching customer orders"
              description={
                appliedSearch || statusFilter !== "ALL" || paymentFilter !== "ALL"
                  ? "No orders matched your current search or filter criteria."
                  : "Customer orders placed on Akshav Healthy Cafe will appear here."
              }
            />
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left List: Order Queue */}
            <div className="space-y-3 lg:col-span-5">
              {orders.map((order) => {
                const isSelected = selectedOrder?.orderNumber === order.orderNumber;
                const statusMeta = ORDER_STATUS_META[order.status];
                const payMeta = PAYMENT_STATUS_META[order.paymentStatus];
                const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);

                return (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => setSelectedOrderNumber(order.orderNumber)}
                    className={`w-full rounded-2xl border p-4 text-left transition ${
                      isSelected
                        ? "border-forest bg-white shadow-md ring-2 ring-forest/20"
                        : "border-forest/15 bg-white hover:border-forest/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-sm font-bold text-ink">
                          {order.orderNumber}
                        </span>
                        <p className="mt-0.5 text-sm font-semibold text-ink">
                          {order.customerName}
                        </p>
                      </div>
                      <span className="font-display text-lg font-bold text-forest">
                        ₹{order.totalAmount}
                      </span>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${payMeta.className}`}
                      >
                        {payMeta.label}
                      </span>
                      {order.cancellationRequestStatus === "PENDING" && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                          Cancel Request
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5 flex items-center justify-between text-xs text-ink-muted">
                      <span>
                        {itemCount} item(s) ·{" "}
                        {order.fulfillmentType === "PICKUP" ? "Pickup" : "Delivery"}
                      </span>
                      <span>{formatOrderDateTime(order.placedAt)}</span>
                    </div>
                  </button>
                );
              })}

              {totalPages > 1 && (
                <Pagination
                  className="pt-2"
                  currentPage={page}
                  totalPages={totalPages}
                  totalItems={totalItems}
                  pageSize={15}
                  onPageChange={setPage}
                />
              )}
            </div>

            {/* Right Pane: Full Order Details & Kitchen Controls */}
            {selectedOrder && (
              <div className="space-y-6 lg:col-span-7">
                {/* Summary, Workflow Transitions, Print & Download */}
                <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-forest/10 pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="font-mono text-xl font-bold text-ink">
                          {selectedOrder.orderNumber}
                        </h3>
                        <span
                          className={`rounded-full border px-3 py-0.5 text-xs font-bold ${ORDER_STATUS_META[selectedOrder.status].badgeClass}`}
                        >
                          {ORDER_STATUS_META[selectedOrder.status].label}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-ink-muted">
                        Placed {formatOrderDateTime(selectedOrder.placedAt)} · Slot:{" "}
                        <strong className="text-ink">
                          {selectedOrder.deliveryDate} ({selectedOrder.deliverySlotLabel})
                        </strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        leftIcon={<Printer className="h-4 w-4" />}
                        onClick={() => printOrderSheet(selectedOrder)}
                      >
                        Print Order
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        leftIcon={<Download className="h-4 w-4" />}
                        onClick={() => downloadOrderSummaryText(selectedOrder)}
                      >
                        Download
                      </Button>
                    </div>
                  </div>

                  {/* Pending Customer Cancellation Request Management */}
                  {selectedOrder.cancellationRequestStatus === "PENDING" && (
                    <div className="mt-5 rounded-2xl border border-amber-300 bg-amber-50 p-4">
                      <div className="flex items-start gap-3">
                        <AlertTriangle
                          className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1 space-y-3">
                          <div>
                            <p className="text-sm font-bold text-amber-950">
                              Customer Cancellation Request Pending Review
                            </p>
                            <p className="mt-0.5 text-xs text-amber-900">
                              Reason: &ldquo;{selectedOrder.cancellationRequestReason}&rdquo;
                            </p>
                          </div>

                          <Input
                            label="Resolution note to customer (optional)"
                            placeholder="e.g., Approved before cooking started / Already packed"
                            value={cancelResolutionNote}
                            onChange={(e) => setCancelResolutionNote(e.target.value)}
                          />

                          {selectedOrder.paymentStatus === "PAID" && (
                            <label className="flex items-center gap-2 text-xs font-semibold text-amber-950">
                              <input
                                type="checkbox"
                                checked={refundOnApprove}
                                onChange={(e) => setRefundOnApprove(e.target.checked)}
                                className="h-4 w-4 rounded border-amber-400 text-forest"
                              />
                              Mark payment as REFUNDED if cancellation is approved
                            </label>
                          )}

                          <div className="flex flex-wrap gap-2">
                            <Button
                              type="button"
                              variant="danger"
                              size="sm"
                              loading={resolvingCancelReq}
                              onClick={() => void handleResolveCancellationRequest("APPROVE")}
                            >
                              Approve Cancellation
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              loading={resolvingCancelReq}
                              onClick={() => void handleResolveCancellationRequest("DECLINE")}
                            >
                              Decline Request
                            </Button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Allowed Kitchen Transitions */}
                  {selectedOrder.allowedNextStatuses.length > 0 ? (
                    <div className="mt-5 space-y-3 rounded-2xl bg-oat/60 p-4">
                      <div className="flex flex-wrap items-end justify-between gap-3">
                        <div className="min-w-[200px] flex-1">
                          <Input
                            label="Estimated Delivery / Readiness Update (optional)"
                            placeholder="e.g., 25-30 mins"
                            value={etaDraft}
                            onChange={(e) => setEtaDraft(e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 pt-1">
                        {selectedOrder.allowedNextStatuses.includes("ACCEPTED") && (
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            loading={mutatingStatus}
                            leftIcon={<Check className="h-4 w-4" />}
                            onClick={() => void handleStatusTransition("ACCEPTED")}
                          >
                            Accept Order
                          </Button>
                        )}
                        {selectedOrder.allowedNextStatuses.includes("PREPARING") && (
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            loading={mutatingStatus}
                            leftIcon={<ChefHat className="h-4 w-4" />}
                            onClick={() => void handleStatusTransition("PREPARING")}
                          >
                            Start Preparing
                          </Button>
                        )}
                        {selectedOrder.allowedNextStatuses.includes("READY_FOR_DELIVERY") && (
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            loading={mutatingStatus}
                            leftIcon={<PackageCheck className="h-4 w-4" />}
                            onClick={() => void handleStatusTransition("READY_FOR_DELIVERY")}
                          >
                            {selectedOrder.fulfillmentType === "PICKUP"
                              ? "Mark Ready for Pickup"
                              : "Mark Ready for Delivery"}
                          </Button>
                        )}
                        {selectedOrder.allowedNextStatuses.includes("OUT_FOR_DELIVERY") && (
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            loading={mutatingStatus}
                            leftIcon={<Truck className="h-4 w-4" />}
                            onClick={() => void handleStatusTransition("OUT_FOR_DELIVERY")}
                          >
                            Mark Out for Delivery
                          </Button>
                        )}
                        {selectedOrder.allowedNextStatuses.includes("DELIVERED") && (
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            loading={mutatingStatus}
                            leftIcon={<CheckCircle2 className="h-4 w-4" />}
                            onClick={() => {
                              setModalAction("DELIVER");
                              setModalReason("");
                            }}
                          >
                            {selectedOrder.fulfillmentType === "PICKUP"
                              ? "Mark Picked Up"
                              : "Mark Delivered"}
                          </Button>
                        )}
                        {selectedOrder.allowedNextStatuses.includes("REJECTED") && (
                          <Button
                            type="button"
                            variant="danger"
                            size="sm"
                            leftIcon={<XCircle className="h-4 w-4" />}
                            onClick={() => {
                              setModalAction("REJECT");
                              setModalReason("");
                            }}
                          >
                            Reject Order
                          </Button>
                        )}
                        {selectedOrder.allowedNextStatuses.includes("CANCELLED") && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="border-red-300 text-red-700 hover:bg-red-50"
                            onClick={() => {
                              setModalAction("CANCEL");
                              setModalReason("");
                            }}
                          >
                            Cancel Order
                          </Button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 rounded-2xl bg-oat/60 px-4 py-3 text-xs text-ink-muted">
                      Order is in terminal state (
                      <strong className="text-ink">{selectedOrder.status}</strong>).
                      {selectedOrder.rejectionReason
                        ? ` Rejection reason: ${selectedOrder.rejectionReason}`
                        : selectedOrder.cancellationReason
                          ? ` Cancellation reason: ${selectedOrder.cancellationReason}`
                          : ""}
                    </div>
                  )}
                </section>

                {/* Customer Details & Delivery Snapshot */}
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                  <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                    <div className="flex items-center gap-2 border-b border-forest/10 pb-3">
                      <User className="h-5 w-5 text-forest" aria-hidden="true" />
                      <h3 className="font-display text-lg font-semibold text-ink">
                        Customer Details
                      </h3>
                    </div>
                    <div className="mt-3 space-y-2 text-sm">
                      <p className="font-bold text-ink">{selectedOrder.customerName}</p>
                      <p className="flex items-center gap-2 text-xs text-ink-muted">
                        <Mail className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                        {selectedOrder.customerEmail}
                      </p>
                      <p className="flex items-center gap-2 text-xs text-ink-muted">
                        <Phone className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                        {selectedOrder.customerPhone ?? "No mobile saved"}
                      </p>
                      {selectedOrder.customerAccount && (
                        <p className="pt-1 text-xs font-semibold text-forest">
                          Account history: {selectedOrder.customerAccount.totalOrdersCount} order(s)
                        </p>
                      )}
                    </div>
                  </section>

                  <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                    <div className="flex items-center gap-2 border-b border-forest/10 pb-3">
                      {selectedOrder.fulfillmentType === "PICKUP" ? (
                        <Store className="h-5 w-5 text-terracotta" aria-hidden="true" />
                      ) : (
                        <MapPin className="h-5 w-5 text-terracotta" aria-hidden="true" />
                      )}
                      <h3 className="font-display text-lg font-semibold text-ink">
                        {selectedOrder.fulfillmentType === "PICKUP"
                          ? "Pickup Details"
                          : "Delivery Address"}
                      </h3>
                    </div>
                    <div className="mt-3 space-y-2 text-xs text-ink-muted">
                      <p className="flex items-center gap-1.5 font-semibold text-ink">
                        <Calendar className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                        {selectedOrder.deliveryDate} · {selectedOrder.deliverySlotLabel}
                      </p>
                      {selectedOrder.fulfillmentType === "PICKUP" ? (
                        <p>{selectedOrder.pickupAddressSnapshot ?? "Cloud Kitchen Counter"}</p>
                      ) : selectedOrder.deliveryAddressSnapshot ? (
                        <p className="leading-relaxed">
                          <strong className="text-ink">
                            {selectedOrder.deliveryAddressSnapshot.label} —{" "}
                            {selectedOrder.deliveryAddressSnapshot.recipientName} (
                            {selectedOrder.deliveryAddressSnapshot.contactPhone})
                          </strong>
                          <br />
                          {selectedOrder.deliveryAddressSnapshot.addressLine1}
                          {selectedOrder.deliveryAddressSnapshot.addressLine2
                            ? `, ${selectedOrder.deliveryAddressSnapshot.addressLine2}`
                            : ""}
                          {selectedOrder.deliveryAddressSnapshot.landmark
                            ? ` (Near ${selectedOrder.deliveryAddressSnapshot.landmark})`
                            : ""}
                          <br />
                          {selectedOrder.deliveryAddressSnapshot.city},{" "}
                          {selectedOrder.deliveryAddressSnapshot.state} –{" "}
                          {selectedOrder.deliveryAddressSnapshot.pincode}
                        </p>
                      ) : null}
                      {selectedOrder.deliveryInstructions && (
                        <p className="rounded-xl bg-amber-50 px-3 py-2 text-amber-950">
                          <strong>Delivery Note:</strong> {selectedOrder.deliveryInstructions}
                        </p>
                      )}
                    </div>
                  </section>
                </div>

                {/* Ordered Dishes & Payment Control */}
                <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                  <h3 className="font-display text-lg font-semibold text-ink">
                    Order Items &amp; Payment Status
                  </h3>

                  <ul className="mt-3 divide-y divide-forest/10">
                    {selectedOrder.items.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-start justify-between gap-3 py-3 text-sm"
                      >
                        <div className="flex min-w-0 items-start gap-2.5">
                          <DietBadge dietType={item.dietType} />
                          <div>
                            <p className="font-semibold text-ink">
                              {item.quantity} × {item.productName}
                              {item.variantLabel ? (
                                <span className="font-normal text-ink-muted">
                                  {" "}
                                  ({item.variantLabel})
                                </span>
                              ) : null}
                            </p>
                            {item.addonsSnapshot.length > 0 && (
                              <p className="text-xs text-ink-muted">
                                Add-ons:{" "}
                                {item.addonsSnapshot
                                  .map((a) => `${a.name} (+₹${a.price})`)
                                  .join(", ")}
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="shrink-0 font-bold text-ink">₹{item.lineTotal}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-3 space-y-1.5 border-t border-forest/10 pt-3 text-sm">
                    <div className="flex justify-between text-ink-muted">
                      <span>Subtotal</span>
                      <span>₹{selectedOrder.subtotal}</span>
                    </div>
                    {Boolean(selectedOrder.couponDiscount && selectedOrder.couponDiscount > 0) && (
                      <div className="flex justify-between font-medium text-emerald-700">
                        <span>Coupon ({selectedOrder.couponCode ?? "PROMO"})</span>
                        <span>-₹{selectedOrder.couponDiscount}</span>
                      </div>
                    )}
                    {Boolean(
                      selectedOrder.loyaltyDiscount && selectedOrder.loyaltyDiscount > 0
                    ) && (
                      <div className="flex justify-between font-medium text-emerald-700">
                        <span>Loyalty Points ({selectedOrder.loyaltyPointsRedeemed ?? 0} pts)</span>
                        <span>-₹{selectedOrder.loyaltyDiscount}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-ink-muted">
                      <span>Delivery Fee</span>
                      <span>₹{selectedOrder.deliveryFee}</span>
                    </div>
                    <div className="flex justify-between font-display text-lg font-bold text-ink">
                      <span>Total Payable</span>
                      <span>₹{selectedOrder.totalAmount}</span>
                    </div>
                  </div>

                  {/* Payment Status Update */}
                  <div className="mt-5 flex flex-wrap items-end justify-between gap-3 rounded-2xl bg-oat/60 p-4">
                    <div className="space-y-1 text-xs">
                      <p className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-ink-muted">
                        <CreditCard className="h-3.5 w-3.5 text-terracotta" aria-hidden="true" />
                        Payment Method
                      </p>
                      <p className="text-sm font-semibold text-ink">
                        {PAYMENT_METHOD_LABEL[selectedOrder.paymentMethod] ??
                          selectedOrder.paymentMethod}
                      </p>
                    </div>

                    <div className="flex items-end gap-2">
                      <div className="w-44">
                        <Select
                          label="Payment Status"
                          value={paymentDraft}
                          options={PAYMENT_OPTIONS}
                          onChange={(e) => setPaymentDraft(e.target.value as PaymentStatus)}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        loading={savingPayment}
                        disabled={paymentDraft === selectedOrder.paymentStatus}
                        onClick={() => void handleSavePaymentStatus()}
                      >
                        Update Payment
                      </Button>
                    </div>
                  </div>
                </section>

                {/* Internal Kitchen Preparation Notes */}
                <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FileText className="h-5 w-5 text-forest" aria-hidden="true" />
                      <h3 className="font-display text-lg font-semibold text-ink">
                        Internal Preparation Notes
                      </h3>
                    </div>
                    <span className="rounded-full bg-oat px-2.5 py-0.5 text-[11px] font-semibold text-ink-muted">
                      Kitchen / Owner Only
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-ink-muted">
                    Add prep reminders, packaging notes, or rider dispatch handoff notes (hidden
                    from customers).
                  </p>
                  <Textarea
                    aria-label="Internal kitchen preparation notes"
                    rows={3}
                    className="mt-3"
                    placeholder="e.g., Pack avocado salsa in separate leak-proof tub; confirm gate code with rider."
                    value={internalNotesDraft}
                    onChange={(e) => setInternalNotesDraft(e.target.value)}
                  />
                  <div className="mt-3 flex justify-end">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      loading={savingNotes}
                      onClick={() => void handleSaveNotes()}
                    >
                      Save Preparation Notes
                    </Button>
                  </div>
                </section>

                {/* Status Audit History */}
                <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                  <div className="flex items-center gap-2 border-b border-forest/10 pb-3">
                    <History className="h-5 w-5 text-forest" aria-hidden="true" />
                    <h3 className="font-display text-lg font-semibold text-ink">Status History</h3>
                  </div>
                  <ul className="mt-3 space-y-3">
                    {[...selectedOrder.statusHistory].reverse().map((entry) => (
                      <li key={entry.id} className="flex items-start gap-2.5 text-xs">
                        <Clock
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest"
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-ink">
                              {ORDER_STATUS_META[entry.status]?.label ?? entry.status}
                            </span>
                            <span className="text-ink-muted">
                              {formatOrderDateTime(entry.createdAt)}
                            </span>
                          </div>
                          {entry.note && <p className="mt-0.5 text-ink-muted">{entry.note}</p>}
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            )}
          </div>
        )}

        {/* Reject / Cancel / Deliver Confirmation Modal */}
        <Modal
          open={Boolean(modalAction && selectedOrder)}
          onClose={() => !mutatingStatus && setModalAction(null)}
          title={
            modalAction === "REJECT"
              ? `Reject Order ${selectedOrder?.orderNumber}?`
              : modalAction === "CANCEL"
                ? `Cancel Order ${selectedOrder?.orderNumber}?`
                : `Complete Order ${selectedOrder?.orderNumber}`
          }
          description={
            modalAction === "REJECT"
              ? "Please provide a clear reason why the kitchen cannot accept this order. The customer will be notified immediately."
              : modalAction === "CANCEL"
                ? "Confirm cancellation and record a reason for the audit trail."
                : "Confirm delivery/pickup completion."
          }
          size="sm"
          footer={
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={mutatingStatus}
                onClick={() => setModalAction(null)}
              >
                Back
              </Button>
              <Button
                type="button"
                variant={modalAction === "DELIVER" ? "primary" : "danger"}
                size="sm"
                loading={mutatingStatus}
                onClick={() => {
                  if (modalAction === "REJECT") {
                    if (modalReason.trim().length < 3) {
                      toast.error("Provide a rejection reason (at least 3 characters).");
                      return;
                    }
                    void handleStatusTransition("REJECTED", {
                      rejectionReason: modalReason.trim(),
                    });
                  } else if (modalAction === "CANCEL") {
                    void handleStatusTransition("CANCELLED", {
                      cancellationReason: modalReason.trim() || "Cancelled by kitchen admin.",
                    });
                  } else if (modalAction === "DELIVER") {
                    void handleStatusTransition("DELIVERED", {
                      markAsPaid: markPaidOnDeliver,
                    });
                  }
                }}
              >
                {modalAction === "REJECT"
                  ? "Confirm Reject"
                  : modalAction === "CANCEL"
                    ? "Confirm Cancel"
                    : "Confirm Completed"}
              </Button>
            </>
          }
        >
          {modalAction === "DELIVER" ? (
            <div className="space-y-3">
              {selectedOrder && selectedOrder.paymentStatus !== "PAID" ? (
                <label className="flex items-start gap-2.5 rounded-xl bg-oat p-3 text-xs font-semibold text-ink">
                  <input
                    type="checkbox"
                    checked={markPaidOnDeliver}
                    onChange={(e) => setMarkPaidOnDeliver(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-forest/30 text-forest"
                  />
                  <span>
                    Mark {PAYMENT_METHOD_LABEL[selectedOrder.paymentMethod]} payment (₹
                    {selectedOrder.totalAmount}) as <strong>PAID</strong>
                  </span>
                </label>
              ) : (
                <p className="text-xs text-ink-muted">
                  Payment is already marked as PAID. Ready to complete order.
                </p>
              )}
            </div>
          ) : (
            <div>
              <label
                htmlFor="admin-action-reason"
                className="block text-xs font-semibold uppercase tracking-wide text-ink-muted"
              >
                {modalAction === "REJECT" ? "Rejection Reason (Required)" : "Cancellation Reason"}
              </label>
              <Textarea
                id="admin-action-reason"
                rows={3}
                className="mt-1.5"
                placeholder={
                  modalAction === "REJECT"
                    ? "e.g., Fresh sourdough sold out for evening slot"
                    : "e.g., Customer called kitchen to cancel"
                }
                value={modalReason}
                onChange={(e) => setModalReason(e.target.value)}
              />
            </div>
          )}
        </Modal>
      </Container>
    </div>
  );
}
