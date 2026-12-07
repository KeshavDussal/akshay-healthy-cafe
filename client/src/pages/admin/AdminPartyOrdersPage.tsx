import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  IndianRupee,
  MapPin,
  PartyPopper,
  Search,
  ShoppingBag,
  Users,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import AdminHeader from "../../components/AdminHeader";
import DietBadge from "../../components/DietBadge";
import {
  Button,
  Container,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Skeleton,
  Textarea,
} from "../../components/ui";
import { useToast } from "../../hooks/useToast";
import {
  adminApprovePartyOrder,
  adminConvertPartyOrder,
  adminQuotePartyOrder,
  adminRejectPartyOrder,
  fetchAdminPartyOrders,
} from "../../lib/partyOrdersApi";
import type { PaymentMethod } from "../../types/order";
import type {
  AdminPartyOrdersResponse,
  PartyOrderRequestRecord,
  PartyOrderStatus,
} from "../../types/partyOrders";

const STATUS_BADGE: Record<PartyOrderStatus, { label: string; className: string }> = {
  PENDING_REVIEW: { label: "Pending Review", className: "bg-amber-100 text-amber-900" },
  QUOTED: { label: "Quoted", className: "bg-blue-100 text-blue-900" },
  APPROVED: { label: "Approved", className: "bg-emerald-100 text-emerald-900" },
  CONVERTED: { label: "Converted to Order", className: "bg-forest text-oat" },
  REJECTED: { label: "Rejected", className: "bg-red-100 text-red-900" },
  CANCELLED: { label: "Cancelled", className: "bg-gray-200 text-gray-700" },
};

export default function AdminPartyOrdersPage() {
  const { toast } = useToast();

  const [data, setData] = useState<AdminPartyOrdersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | PartyOrderStatus>("ALL");

  // Quote / Approve Modal
  const [quoteModalMode, setQuoteModalMode] = useState<"QUOTE" | "APPROVE">("QUOTE");
  const [quoteReq, setQuoteReq] = useState<PartyOrderRequestRecord | null>(null);
  const [customAmount, setCustomAmount] = useState("");
  const [customDeliveryFee, setCustomDeliveryFee] = useState("0");
  const [pricingNotes, setPricingNotes] = useState("");
  const [adminNotes, setAdminNotes] = useState("");
  const [savingQuote, setSavingQuote] = useState(false);

  // Reject Modal
  const [rejectReq, setRejectReq] = useState<PartyOrderRequestRecord | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [savingReject, setSavingReject] = useState(false);

  // Convert Modal
  const [convertReq, setConvertReq] = useState<PartyOrderRequestRecord | null>(null);
  const [convertMethod, setConvertMethod] = useState<PaymentMethod>("UPI_ON_DELIVERY");
  const [savingConvert, setSavingConvert] = useState(false);

  const loadRequests = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchAdminPartyOrders({ search, status: statusFilter })
      .then((res) => setData(res))
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to load party order requests.");
      })
      .finally(() => setLoading(false));
  }, [search, statusFilter]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const openQuoteModal = (req: PartyOrderRequestRecord, mode: "QUOTE" | "APPROVE") => {
    setQuoteModalMode(mode);
    setQuoteReq(req);
    setCustomAmount(String(req.customQuotedAmount ?? req.indicativeSubtotal));
    setCustomDeliveryFee(String(req.customDeliveryFee ?? 0));
    setPricingNotes(req.pricingNotes ?? "");
    setAdminNotes(req.adminNotes ?? "");
  };

  const handleSaveQuoteOrApprove = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!quoteReq) return;

    const amt = Number(customAmount);
    const fee = Number(customDeliveryFee) || 0;
    if (!Number.isInteger(amt) || amt < 1) {
      toast.error("Enter a valid custom quoted food amount.");
      return;
    }

    setSavingQuote(true);
    try {
      if (quoteModalMode === "QUOTE") {
        const res = await adminQuotePartyOrder(quoteReq.id, {
          customQuotedAmount: amt,
          customDeliveryFee: fee,
          pricingNotes: pricingNotes.trim() || undefined,
          adminNotes: adminNotes.trim() || undefined,
        });
        toast.success(res.message);
      } else {
        const res = await adminApprovePartyOrder(quoteReq.id, {
          customQuotedAmount: amt,
          customDeliveryFee: fee,
          pricingNotes: pricingNotes.trim() || undefined,
          adminNotes: adminNotes.trim() || undefined,
        });
        toast.success(res.message);
      }
      setQuoteReq(null);
      loadRequests();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save quote/approval.");
    } finally {
      setSavingQuote(false);
    }
  };

  const handleReject = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!rejectReq) return;
    if (rejectReason.trim().length < 5) {
      toast.error("Enter a rejection reason (min 5 characters).");
      return;
    }

    setSavingReject(true);
    try {
      const res = await adminRejectPartyOrder(rejectReq.id, rejectReason.trim());
      toast.success(res.message);
      setRejectReq(null);
      setRejectReason("");
      loadRequests();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not decline request.");
    } finally {
      setSavingReject(false);
    }
  };

  const handleConvert = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!convertReq) return;
    setSavingConvert(true);
    try {
      const res = await adminConvertPartyOrder(convertReq.id, {
        paymentMethod: convertMethod,
      });
      toast.success(res.message);
      setConvertReq(null);
      loadRequests();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not convert request to order.");
    } finally {
      setSavingConvert(false);
    }
  };

  return (
    <div className="bg-oat py-8 sm:py-10">
      <Container size="lg">
        <AdminHeader />

        <div className="mt-7 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-ink">
              Party &amp; Bulk Order Inquiries
            </h2>
            <p className="mt-0.5 text-sm text-ink-muted">
              Review 10–50 guest catering inquiries, provide custom bulk pricing quotes, confirm
              approvals manually, and convert approved inquiries into kitchen orders.
            </p>
          </div>
        </div>

        {/* KPI Cards */}
        {data && (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-forest/15 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-ink-muted">
                <span>Pending Owner Review</span>
                <PartyPopper className="h-4 w-4 text-amber-600" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-3xl font-bold text-ink">
                {data.summary.pendingReview}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {data.summary.quoted} quoted · awaiting confirmation
              </p>
            </div>

            <div className="rounded-2xl border border-forest/15 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-ink-muted">
                <span>Approved &amp; Ready</span>
                <ClipboardCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-3xl font-bold text-ink">
                {data.summary.approved}
              </p>
              <p className="mt-1 text-xs text-ink-muted">Ready to convert to regular order</p>
            </div>

            <div className="rounded-2xl border border-forest/15 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-ink-muted">
                <span>Converted to Orders</span>
                <ShoppingBag className="h-4 w-4 text-forest" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-3xl font-bold text-forest">
                {data.summary.converted}
              </p>
              <p className="mt-1 text-xs text-ink-muted">Active in kitchen order queue</p>
            </div>

            <div className="rounded-2xl border border-forest/15 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-ink-muted">
                <span>Total Guests Planned</span>
                <Users className="h-4 w-4 text-terracotta" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-3xl font-bold text-ink">
                {data.summary.totalGuestsActive}
              </p>
              <p className="mt-1 text-xs text-ink-muted">Across active &amp; booked events</p>
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-forest/15 bg-white p-4 shadow-sm">
          <div className="relative min-w-[220px] flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search request #, customer name, phone, event..."
              className="w-full rounded-xl border border-forest/20 bg-oat/40 py-2 pl-9 pr-3 text-sm text-ink focus:border-forest focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter party requests by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "ALL" | PartyOrderStatus)}
            className="rounded-xl border border-forest/20 bg-white px-3 py-2 text-sm font-medium text-ink focus:border-forest focus:outline-none"
          >
            <option value="ALL">All Statuses</option>
            <option value="PENDING_REVIEW">Pending Review</option>
            <option value="QUOTED">Custom Quoted</option>
            <option value="APPROVED">Approved</option>
            <option value="CONVERTED">Converted to Order</option>
            <option value="REJECTED">Rejected</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>

        {/* List */}
        {loading ? (
          <div className="mt-6 space-y-4">
            <Skeleton className="h-40 rounded-3xl" />
            <Skeleton className="h-40 rounded-3xl" />
          </div>
        ) : error ? (
          <div className="mt-6">
            <ErrorState
              title="Could not load party requests"
              message={error}
              onRetry={loadRequests}
            />
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              icon={<PartyPopper className="h-7 w-7" aria-hidden="true" />}
              title="No party order inquiries found"
              description="Bulk catering inquiries submitted by customers for 10–50 guests will appear here for owner review."
            />
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {data.items.map((req) => {
              const statusMeta = STATUS_BADGE[req.status];
              const canEditQuote =
                req.status === "PENDING_REVIEW" ||
                req.status === "QUOTED" ||
                req.status === "APPROVED";
              const canApprove = req.status === "PENDING_REVIEW" || req.status === "QUOTED";
              const canReject =
                req.status === "PENDING_REVIEW" ||
                req.status === "QUOTED" ||
                req.status === "APPROVED";
              const canConvert = req.status === "APPROVED" && !req.convertedOrderId;

              return (
                <article
                  key={req.id}
                  className="rounded-3xl border border-forest/15 bg-white p-5 shadow-sm sm:p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-forest">
                          {req.requestNumber}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${statusMeta.className}`}
                        >
                          {statusMeta.label}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-terracotta/15 px-2.5 py-0.5 text-xs font-bold text-terracotta">
                          <Users className="h-3 w-3" aria-hidden="true" />
                          {req.guestCount} Guests
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-oat px-2.5 py-0.5 text-xs font-semibold text-ink">
                          <Calendar className="h-3 w-3" aria-hidden="true" />
                          {req.eventDate}
                          {req.eventTimeSlot ? ` · ${req.eventTimeSlot}` : ""}
                        </span>
                      </div>

                      <h3 className="mt-2 font-display text-xl font-bold text-ink">
                        {req.eventType ?? "Party / Bulk Order"} — {req.customerName}
                      </h3>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        Contact: <strong>{req.customerPhone}</strong> · {req.customerEmail}
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-muted">
                        <MapPin className="h-3.5 w-3.5 text-terracotta" aria-hidden="true" />
                        {req.fulfillmentType === "PICKUP"
                          ? `Self-Pickup · ${req.pickupAddressSnapshot ?? "Indiranagar Kitchen"}`
                          : req.deliveryAddressJson
                            ? `${req.deliveryAddressJson.addressLine1}, ${req.deliveryAddressJson.city} - ${req.deliveryAddressJson.pincode}`
                            : "Delivery address"}
                      </p>
                    </div>

                    <div className="text-right text-xs">
                      <p className="text-ink-muted">
                        Indicative Menu Total: <strong>₹{req.indicativeTotal}</strong>
                      </p>
                      {req.finalQuotedTotal !== null && (
                        <p className="mt-1 font-display text-2xl font-bold text-forest">
                          Quote: ₹{req.finalQuotedTotal}
                        </p>
                      )}
                      {req.convertedOrderNumber && (
                        <Link
                          to="/admin/orders"
                          className="mt-1 inline-flex items-center gap-1 font-bold text-forest underline"
                        >
                          Order {req.convertedOrderNumber}{" "}
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                  </div>

                  {/* Items Requested */}
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-forest/10 pt-3 text-xs">
                    {req.items.map((item) => (
                      <span
                        key={item.id}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-forest/15 bg-oat/50 px-2.5 py-1 font-medium text-ink"
                      >
                        <DietBadge dietType={item.dietType} />
                        <strong>{item.quantity}×</strong> {item.productName}
                        {item.variantLabel ? ` (${item.variantLabel})` : ""} · ₹
                        {item.indicativeLineTotal}
                      </span>
                    ))}
                  </div>

                  {req.specialRequirements && (
                    <p className="mt-3 rounded-xl bg-oat/70 px-3.5 py-2 text-xs text-ink">
                      <strong>Special Requirements:</strong> {req.specialRequirements}
                    </p>
                  )}

                  {req.pricingNotes && (
                    <p className="mt-2 rounded-xl bg-emerald-50 px-3.5 py-2 text-xs text-emerald-900">
                      <strong>Custom Quote Note:</strong> {req.pricingNotes}
                    </p>
                  )}

                  {req.rejectionReason && (
                    <p className="mt-2 rounded-xl bg-red-50 px-3.5 py-2 text-xs text-red-800">
                      <strong>Rejection Reason:</strong> {req.rejectionReason}
                    </p>
                  )}

                  {/* Actions */}
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-forest/10 pt-3">
                    {canEditQuote && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        leftIcon={<IndianRupee className="h-3.5 w-3.5" />}
                        onClick={() => openQuoteModal(req, "QUOTE")}
                      >
                        {req.customQuotedAmount
                          ? "Update Custom Pricing"
                          : "Provide Custom Pricing"}
                      </Button>
                    )}
                    {canApprove && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                        onClick={() => openQuoteModal(req, "APPROVE")}
                      >
                        Confirm &amp; Approve
                      </Button>
                    )}
                    {canConvert && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        leftIcon={<ShoppingBag className="h-3.5 w-3.5" />}
                        onClick={() => {
                          setConvertReq(req);
                          setConvertMethod("UPI_ON_DELIVERY");
                        }}
                      >
                        Convert to Regular Order
                      </Button>
                    )}
                    {canReject && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-red-700 hover:bg-red-50"
                        leftIcon={<XCircle className="h-3.5 w-3.5" />}
                        onClick={() => {
                          setRejectReq(req);
                          setRejectReason("");
                        }}
                      >
                        Decline
                      </Button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </Container>

      {/* Quote / Approve Modal */}
      <Modal
        open={Boolean(quoteReq)}
        onClose={() => !savingQuote && setQuoteReq(null)}
        title={
          quoteReq
            ? quoteModalMode === "APPROVE"
              ? `Confirm & Approve ${quoteReq.requestNumber}`
              : `Custom Pricing: ${quoteReq.requestNumber}`
            : "Custom Quote"
        }
        size="md"
      >
        {quoteReq && (
          <form onSubmit={(e) => void handleSaveQuoteOrApprove(e)} className="space-y-4">
            <div className="rounded-2xl bg-oat/70 p-3.5 text-xs">
              <p className="font-bold text-ink">
                {quoteReq.customerName} · {quoteReq.guestCount} guests · {quoteReq.eventDate}
              </p>
              <p className="mt-0.5 text-ink-muted">
                Indicative Menu Subtotal: <strong>₹{quoteReq.indicativeSubtotal}</strong>
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Custom Quoted Food Amount (₹) *"
                type="number"
                min={1}
                required
                value={customAmount}
                onChange={(e) => setCustomAmount(e.target.value)}
              />
              <Input
                label="Bulk Delivery Fee (₹)"
                type="number"
                min={0}
                value={customDeliveryFee}
                onChange={(e) => setCustomDeliveryFee(e.target.value)}
              />
            </div>

            <Textarea
              label="Pricing Note Shown to Customer"
              rows={2}
              maxLength={400}
              placeholder="e.g. Includes 8% bulk tray discount and insulated delivery boxes"
              value={pricingNotes}
              onChange={(e) => setPricingNotes(e.target.value)}
            />

            <Textarea
              label="Internal Kitchen Notes"
              rows={2}
              maxLength={400}
              placeholder="Prep staffing or ingredient advance note"
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
            />

            <div className="flex justify-end gap-2 border-t border-forest/10 pt-3">
              <Button
                type="button"
                variant="ghost"
                disabled={savingQuote}
                onClick={() => setQuoteReq(null)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={savingQuote}>
                {quoteModalMode === "APPROVE" ? "Approve Party Order" : "Save Custom Quote"}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Reject Modal */}
      <Modal
        open={Boolean(rejectReq)}
        onClose={() => !savingReject && setRejectReq(null)}
        title={rejectReq ? `Decline Request ${rejectReq.requestNumber}` : "Decline Request"}
        size="sm"
      >
        <form onSubmit={(e) => void handleReject(e)} className="space-y-4">
          <Textarea
            label="Reason for Declining *"
            required
            rows={3}
            maxLength={300}
            placeholder="e.g. Kitchen capacity already full on selected date"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
          />
          <div className="flex justify-end gap-2 border-t border-forest/10 pt-3">
            <Button
              type="button"
              variant="ghost"
              disabled={savingReject}
              onClick={() => setRejectReq(null)}
            >
              Back
            </Button>
            <Button type="submit" variant="danger" loading={savingReject}>
              Confirm Decline
            </Button>
          </div>
        </form>
      </Modal>

      {/* Convert to Regular Order Modal */}
      <Modal
        open={Boolean(convertReq)}
        onClose={() => !savingConvert && setConvertReq(null)}
        title={
          convertReq ? `Convert ${convertReq.requestNumber} to Kitchen Order` : "Convert to Order"
        }
        size="sm"
      >
        {convertReq && (
          <form onSubmit={(e) => void handleConvert(e)} className="space-y-4">
            <p className="text-xs leading-relaxed text-ink-muted">
              This creates a confirmed regular kitchen order (status <strong>ACCEPTED</strong>) for{" "}
              <strong>{convertReq.customerName}</strong> on <strong>{convertReq.eventDate}</strong>{" "}
              at{" "}
              <strong>
                ₹
                {convertReq.finalQuotedTotal ??
                  (convertReq.customQuotedAmount ?? convertReq.indicativeSubtotal) +
                    convertReq.customDeliveryFee}
              </strong>
              .
            </p>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted">
                Payment Settlement Method
              </label>
              <select
                value={convertMethod}
                onChange={(e) => setConvertMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-xl border border-forest/20 bg-white px-3 py-2 text-sm font-semibold"
              >
                <option value="UPI_ON_DELIVERY">UPI on Delivery / Pickup</option>
                <option value="CASH_ON_DELIVERY">Cash on Delivery / Pickup</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 border-t border-forest/10 pt-3">
              <Button
                type="button"
                variant="ghost"
                disabled={savingConvert}
                onClick={() => setConvertReq(null)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={savingConvert}>
                Create Regular Order
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
