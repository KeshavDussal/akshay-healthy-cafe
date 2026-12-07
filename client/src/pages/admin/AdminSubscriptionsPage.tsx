import {
  Bell,
  Calendar,
  CheckCircle2,
  CreditCard,
  Edit3,
  PauseCircle,
  PlayCircle,
  Plus,
  Power,
  RefreshCw,
  Search,
  Send,
  Truck,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import AdminHeader from "../../components/AdminHeader";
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
  adminRecordSubscriptionPayment,
  adminSendDueRenewalReminders,
  adminSendRenewalReminder,
  adminUpdateDeliveryStatus,
  adminUpdateRenewalDate,
  adminUpdateSubscriptionPaymentStatus,
  adminUpdateSubscriptionSchedule,
  adminUpdateSubscriptionStatus,
  createAdminSubscriptionPackage,
  fetchAdminSubscriptionOverview,
  updateAdminSubscriptionPackage,
} from "../../lib/subscriptionsApi";
import type { PaymentMethod, PaymentStatus } from "../../types/order";
import type {
  AdminPackagePayload,
  AdminSubscriptionOverviewResponse,
  CustomerSubscriptionRecord,
  SubscriptionPackageRecord,
  SubscriptionStatus,
  SubscriptionType,
} from "../../types/subscriptions";

const ALL_WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const;

const TYPE_LABEL: Record<SubscriptionType, string> = {
  WEEKLY_SNACK: "Weekly Snack Subscription",
  MONTHLY_SNACK: "Monthly Healthy Snack Package",
  WEEKLY_BREAKFAST: "Weekly Breakfast Package",
};

const STATUS_BADGE: Record<SubscriptionStatus, { label: string; className: string }> = {
  ACTIVE: { label: "Active", className: "bg-emerald-100 text-emerald-900" },
  PAUSED: { label: "Paused", className: "bg-amber-100 text-amber-900" },
  CANCELLED: { label: "Cancelled", className: "bg-red-100 text-red-900" },
};

const PAYMENT_STATUS_STYLE: Record<PaymentStatus, string> = {
  PENDING: "bg-amber-100 text-amber-900",
  AUTHORIZED: "bg-blue-100 text-blue-900",
  PAID: "bg-emerald-100 text-emerald-900",
  FAILED: "bg-red-100 text-red-900",
  REFUNDED: "bg-gray-200 text-gray-800",
};

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function toDateInputValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

interface PackageFormState {
  name: string;
  type: SubscriptionType;
  badgeText: string;
  description: string;
  price: string;
  compareAtPrice: string;
  durationDays: string;
  deliveriesPerCycle: string;
  includedItemsText: string;
  defaultDeliveryDays: string[];
  defaultDeliverySlot: string;
  sortOrder: string;
  isActive: boolean;
}

function makeEmptyPkgForm(defaultSlot = "MORNING_08_10"): PackageFormState {
  return {
    name: "",
    type: "WEEKLY_SNACK",
    badgeText: "",
    description: "",
    price: "599",
    compareAtPrice: "",
    durationDays: "7",
    deliveriesPerCycle: "3",
    includedItemsText: "Ghee Roasted Makhana\nChana Coconut Crunch",
    defaultDeliveryDays: ["MON", "WED", "FRI"],
    defaultDeliverySlot: defaultSlot,
    sortOrder: "1",
    isActive: true,
  };
}

function pkgToFormState(pkg: SubscriptionPackageRecord): PackageFormState {
  return {
    name: pkg.name,
    type: pkg.type,
    badgeText: pkg.badgeText ?? "",
    description: pkg.description,
    price: String(pkg.price),
    compareAtPrice: pkg.compareAtPrice !== null ? String(pkg.compareAtPrice) : "",
    durationDays: String(pkg.durationDays),
    deliveriesPerCycle: String(pkg.deliveriesPerCycle),
    includedItemsText: pkg.includedItems.join("\n"),
    defaultDeliveryDays: pkg.defaultDeliveryDays,
    defaultDeliverySlot: pkg.defaultDeliverySlot,
    sortOrder: String(pkg.sortOrder),
    isActive: pkg.isActive,
  };
}

export default function AdminSubscriptionsPage() {
  const { toast } = useToast();

  const [overview, setOverview] = useState<AdminSubscriptionOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<"subscriptions" | "packages" | "payments">(
    "subscriptions"
  );
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | SubscriptionStatus>("ALL");
  const [typeFilter, setTypeFilter] = useState<"ALL" | SubscriptionType>("ALL");
  const [dueSoonOnly, setDueSoonOnly] = useState(false);
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<"ALL" | PaymentStatus>("ALL");

  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Create / Edit Package Modal
  const [pkgModalOpen, setPkgModalOpen] = useState(false);
  const [editingPkg, setEditingPkg] = useState<SubscriptionPackageRecord | null>(null);
  const [pkgForm, setPkgForm] = useState<PackageFormState>(() => makeEmptyPkgForm());
  const [savingPkg, setSavingPkg] = useState(false);

  // Renewal Date Modal
  const [renewalSub, setRenewalSub] = useState<CustomerSubscriptionRecord | null>(null);
  const [renewalDateInput, setRenewalDateInput] = useState("");
  const [renewalNotesInput, setRenewalNotesInput] = useState("");
  const [savingRenewal, setSavingRenewal] = useState(false);

  // Record Payment Modal
  const [paymentSub, setPaymentSub] = useState<CustomerSubscriptionRecord | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<PaymentMethod>("UPI_ON_DELIVERY");
  const [payStatus, setPayStatus] = useState<"PENDING" | "PAID" | "FAILED">("PAID");
  const [payExtendCycle, setPayExtendCycle] = useState(true);
  const [payNote, setPayNote] = useState("");
  const [savingPayment, setSavingPayment] = useState(false);

  // Edit Customer Schedule Modal
  const [schedSub, setSchedSub] = useState<CustomerSubscriptionRecord | null>(null);
  const [schedDays, setSchedDays] = useState<string[]>([]);
  const [schedSlot, setSchedSlot] = useState("");
  const [schedInstructions, setSchedInstructions] = useState("");
  const [savingSched, setSavingSched] = useState(false);

  // Expanded Subscription Details
  const [expandedSubId, setExpandedSubId] = useState<string | null>(null);

  const loadOverview = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchAdminSubscriptionOverview({
      search,
      status: statusFilter,
      type: typeFilter,
      dueSoon: dueSoonOnly,
      paymentStatus: paymentStatusFilter,
    })
      .then((res) => setOverview(res))
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to load subscription data.");
      })
      .finally(() => setLoading(false));
  }, [search, statusFilter, typeFilter, dueSoonOnly, paymentStatusFilter]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const operatingDays = overview?.deliveryConfig.operatingDays ?? [...ALL_WEEKDAYS];
  const deliverySlots = overview?.deliveryConfig.deliverySlots ?? [];

  const toggleDay = (list: string[], day: string) =>
    list.includes(day) ? list.filter((d) => d !== day) : [...list, day];

  const openCreatePackage = () => {
    setEditingPkg(null);
    setPkgForm(makeEmptyPkgForm(deliverySlots[0]?.id ?? "MORNING_08_10"));
    setPkgModalOpen(true);
  };

  const openEditPackage = (pkg: SubscriptionPackageRecord) => {
    setEditingPkg(pkg);
    setPkgForm(pkgToFormState(pkg));
    setPkgModalOpen(true);
  };

  const handleSavePackage = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const includedItems = pkgForm.includedItemsText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    if (includedItems.length === 0) {
      toast.error("Enter at least one included item (one per line).");
      return;
    }
    if (pkgForm.defaultDeliveryDays.length === 0) {
      toast.error("Select at least one default delivery day.");
      return;
    }

    const payload: AdminPackagePayload = {
      name: pkgForm.name.trim(),
      type: pkgForm.type,
      badgeText: pkgForm.badgeText.trim() || null,
      description: pkgForm.description.trim(),
      price: Number(pkgForm.price),
      compareAtPrice: pkgForm.compareAtPrice.trim() ? Number(pkgForm.compareAtPrice) : null,
      durationDays: Number(pkgForm.durationDays),
      deliveriesPerCycle: Number(pkgForm.deliveriesPerCycle),
      includedItems,
      defaultDeliveryDays: pkgForm.defaultDeliveryDays,
      defaultDeliverySlot: pkgForm.defaultDeliverySlot,
      sortOrder: Number(pkgForm.sortOrder) || 1,
      isActive: pkgForm.isActive,
    };

    setSavingPkg(true);
    try {
      if (editingPkg) {
        const res = await updateAdminSubscriptionPackage(editingPkg.id, payload);
        toast.success(res.message);
      } else {
        const res = await createAdminSubscriptionPackage(payload);
        toast.success(res.message);
      }
      setPkgModalOpen(false);
      loadOverview();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not save package.");
    } finally {
      setSavingPkg(false);
    }
  };

  const handleTogglePkgActive = async (pkg: SubscriptionPackageRecord) => {
    setBusyKey(pkg.id);
    try {
      const res = await updateAdminSubscriptionPackage(pkg.id, { isActive: !pkg.isActive });
      toast.success(res.message);
      loadOverview();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not toggle package.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleSubStatusAction = async (
    sub: CustomerSubscriptionRecord,
    action: "PAUSE" | "RESUME" | "CANCEL"
  ) => {
    setBusyKey(sub.id);
    try {
      const res = await adminUpdateSubscriptionStatus(sub.id, action);
      toast.success(res.message);
      loadOverview();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not update status.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleSendReminder = async (sub: CustomerSubscriptionRecord) => {
    setBusyKey(`remind-${sub.id}`);
    try {
      const res = await adminSendRenewalReminder(sub.id, { channel: "IN_APP" });
      toast.success(res.message);
      loadOverview();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not send reminder.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleSendDueBatch = async () => {
    setBusyKey("batch-remind");
    try {
      const res = await adminSendDueRenewalReminders();
      toast.success(res.message);
      loadOverview();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to send due reminders.");
    } finally {
      setBusyKey(null);
    }
  };

  const openRenewalModal = (sub: CustomerSubscriptionRecord) => {
    setRenewalSub(sub);
    setRenewalDateInput(toDateInputValue(sub.nextRenewalDate));
    setRenewalNotesInput(sub.notes ?? "");
  };

  const handleSaveRenewalDate = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!renewalSub || !renewalDateInput) return;
    setSavingRenewal(true);
    try {
      const res = await adminUpdateRenewalDate(
        renewalSub.id,
        new Date(`${renewalDateInput}T08:00:00+05:30`).toISOString(),
        renewalNotesInput.trim() || undefined
      );
      toast.success(res.message);
      setRenewalSub(null);
      loadOverview();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update renewal date.");
    } finally {
      setSavingRenewal(false);
    }
  };

  const openRecordPaymentModal = (sub: CustomerSubscriptionRecord) => {
    setPaymentSub(sub);
    setPayAmount(String(sub.pricePerCycle));
    setPayMethod(sub.preferredPaymentMethod);
    setPayStatus("PAID");
    setPayExtendCycle(true);
    setPayNote("");
  };

  const handleRecordPayment = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!paymentSub) return;
    setSavingPayment(true);
    try {
      const res = await adminRecordSubscriptionPayment(paymentSub.id, {
        amount: Number(payAmount) || paymentSub.pricePerCycle,
        paymentMethod: payMethod,
        paymentStatus: payStatus,
        referenceNote: payNote.trim() || undefined,
        extendCycle: payExtendCycle,
      });
      toast.success(res.message);
      setPaymentSub(null);
      loadOverview();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to record payment.");
    } finally {
      setSavingPayment(false);
    }
  };

  const handleMarkPaymentStatus = async (paymentId: string, next: PaymentStatus) => {
    setBusyKey(paymentId);
    try {
      const res = await adminUpdateSubscriptionPaymentStatus(paymentId, next);
      toast.success(res.message);
      loadOverview();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not update payment status.");
    } finally {
      setBusyKey(null);
    }
  };

  const openSchedModal = (sub: CustomerSubscriptionRecord) => {
    setSchedSub(sub);
    setSchedDays(sub.deliveryDays);
    setSchedSlot(sub.deliverySlot);
    setSchedInstructions(sub.deliveryInstructions ?? "");
  };

  const handleSaveCustomerSched = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!schedSub) return;
    if (schedDays.length === 0) {
      toast.error("Select at least one recurring delivery day.");
      return;
    }
    setSavingSched(true);
    try {
      const res = await adminUpdateSubscriptionSchedule(schedSub.id, {
        deliveryDays: schedDays,
        deliverySlot: schedSlot,
        deliveryInstructions: schedInstructions.trim() || null,
      });
      toast.success(res.message);
      setSchedSub(null);
      loadOverview();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not update schedule.");
    } finally {
      setSavingSched(false);
    }
  };

  const handleDeliveryDropStatus = async (
    deliveryId: string,
    status: "DELIVERED" | "SKIPPED" | "SCHEDULED"
  ) => {
    setBusyKey(deliveryId);
    try {
      const res = await adminUpdateDeliveryStatus(deliveryId, status);
      toast.success(res.message);
      loadOverview();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not update delivery drop.");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="bg-oat py-8 sm:py-10">
      <Container size="lg">
        <AdminHeader />

        {/* Header Row */}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-ink">
              Recurring Subscription Management
            </h2>
            <p className="mt-0.5 text-sm text-ink-muted">
              Manage Weekly Snack, Monthly Healthy Snack, and Weekly Breakfast packages, customer
              cycles, delivery schedules, manual billing &amp; renewal reminders.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button
              type="button"
              variant="outline"
              loading={busyKey === "batch-remind"}
              leftIcon={<Bell className="h-4 w-4" />}
              onClick={() => void handleSendDueBatch()}
            >
              Send Due Reminders
            </Button>
            <Button
              type="button"
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={openCreatePackage}
            >
              New Package
            </Button>
          </div>
        </div>

        {/* KPI Cards */}
        {overview && (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-forest/15 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-ink-muted">
                <span>Active Subscriptions</span>
                <RefreshCw className="h-4 w-4 text-forest" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-3xl font-bold text-ink">
                {overview.summary.activeSubscriptions}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {overview.summary.pausedSubscriptions} paused ·{" "}
                {overview.summary.cancelledSubscriptions} cancelled
              </p>
            </div>

            <div className="rounded-2xl border border-forest/15 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-ink-muted">
                <span>Due for Renewal (7d)</span>
                <Calendar className="h-4 w-4 text-terracotta" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-3xl font-bold text-ink">
                {overview.summary.dueWithin7Days}
              </p>
              <p className="mt-1 text-xs text-ink-muted">Manual renewal confirmation required</p>
            </div>

            <div className="rounded-2xl border border-forest/15 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-ink-muted">
                <span>Active Packages</span>
                <Truck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-3xl font-bold text-ink">
                {overview.summary.activePackages}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {overview.summary.totalPackages} total configured plans
              </p>
            </div>

            <div className="rounded-2xl border border-forest/15 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-ink-muted">
                <span>Collected Revenue</span>
                <CreditCard className="h-4 w-4 text-forest" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-3xl font-bold text-forest">
                ₹{overview.summary.collectedRevenue.toLocaleString("en-IN")}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {overview.summary.pendingPaymentsCount} pending cycle payment(s)
              </p>
            </div>
          </div>
        )}

        {/* Section Tabs & Search Filters */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-forest/15 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["subscriptions", `Subscribers (${overview?.subscriptions.length ?? 0})`],
                ["packages", `Packages (${overview?.packages.length ?? 0})`],
                ["payments", `Payment Ledger (${overview?.payments.length ?? 0})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  activeTab === key
                    ? "bg-forest text-oat"
                    : "border border-forest/15 bg-oat/40 text-ink-muted hover:text-forest"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[200px]">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer, sub #, plan..."
                className="w-full rounded-xl border border-forest/20 bg-oat/40 py-2 pl-8 pr-3 text-xs text-ink focus:border-forest focus:outline-none"
              />
            </div>

            {activeTab === "subscriptions" && (
              <>
                <select
                  aria-label="Filter subscriptions by status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as "ALL" | SubscriptionStatus)}
                  className="rounded-xl border border-forest/20 bg-white px-2.5 py-2 text-xs font-semibold text-ink"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="ACTIVE">Active</option>
                  <option value="PAUSED">Paused</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
                <select
                  aria-label="Filter subscriptions by package type"
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as "ALL" | SubscriptionType)}
                  className="rounded-xl border border-forest/20 bg-white px-2.5 py-2 text-xs font-semibold text-ink"
                >
                  <option value="ALL">All Plan Types</option>
                  <option value="WEEKLY_SNACK">Weekly Snack</option>
                  <option value="MONTHLY_SNACK">Monthly Snack</option>
                  <option value="WEEKLY_BREAKFAST">Weekly Breakfast</option>
                </select>
                <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-ink">
                  <input
                    type="checkbox"
                    checked={dueSoonOnly}
                    onChange={(e) => setDueSoonOnly(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-forest/30 text-forest"
                  />
                  Due in 7d
                </label>
              </>
            )}

            {activeTab === "payments" && (
              <select
                aria-label="Filter payments by status"
                value={paymentStatusFilter}
                onChange={(e) => setPaymentStatusFilter(e.target.value as "ALL" | PaymentStatus)}
                className="rounded-xl border border-forest/20 bg-white px-2.5 py-2 text-xs font-semibold text-ink"
              >
                <option value="ALL">All Payments</option>
                <option value="PENDING">Pending</option>
                <option value="PAID">Paid</option>
                <option value="FAILED">Failed</option>
                <option value="REFUNDED">Refunded</option>
              </select>
            )}
          </div>
        </div>

        {/* Body Content */}
        {loading ? (
          <div className="mt-6 space-y-4">
            <Skeleton className="h-36 rounded-3xl" />
            <Skeleton className="h-36 rounded-3xl" />
          </div>
        ) : error ? (
          <div className="mt-6">
            <ErrorState
              title="Could not load subscriptions"
              message={error}
              onRetry={loadOverview}
            />
          </div>
        ) : !overview ? null : activeTab === "subscriptions" ? (
          overview.subscriptions.length === 0 ? (
            <div className="mt-6">
              <EmptyState
                icon={<RefreshCw className="h-7 w-7" aria-hidden="true" />}
                title="No customer subscriptions match your filters"
                description="Customers who subscribe from the Subscriptions page will appear here with full renewal and delivery controls."
              />
            </div>
          ) : (
            <div className="mt-6 space-y-4">
              {overview.subscriptions.map((sub) => {
                const statusMeta = STATUS_BADGE[sub.status];
                const isExpanded = expandedSubId === sub.id;

                return (
                  <article
                    key={sub.id}
                    className="rounded-3xl border border-forest/15 bg-white p-5 shadow-sm sm:p-6"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-forest">
                            {sub.subscriptionNumber}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${statusMeta.className}`}
                          >
                            {statusMeta.label}
                          </span>
                          <span className="rounded-full bg-oat px-2.5 py-0.5 text-xs font-semibold text-ink-muted">
                            {TYPE_LABEL[sub.package.type]}
                          </span>
                        </div>
                        <h3 className="mt-2 font-display text-xl font-bold text-ink">
                          {sub.package.name} ·{" "}
                          <span className="text-base font-semibold text-forest">
                            ₹{sub.pricePerCycle}/{sub.durationDays}d
                          </span>
                        </h3>
                        <p className="mt-1 text-xs text-ink-muted">
                          Subscriber: <strong className="text-ink">{sub.user?.fullName}</strong> (
                          {sub.user?.email}
                          {sub.user?.phone ? ` · ${sub.user.phone}` : ""})
                        </p>
                        <p className="mt-1 text-xs text-ink-muted">
                          Schedule:{" "}
                          <strong className="text-ink">{sub.deliveryDays.join(", ")}</strong> ·{" "}
                          {sub.deliverySlotLabel} · {sub.fulfillmentType}
                        </p>
                      </div>

                      <div className="text-right text-xs">
                        <p className="text-ink-muted">
                          Next Renewal:{" "}
                          <strong className="text-sm text-ink">
                            {formatDate(sub.nextRenewalDate)}
                          </strong>
                        </p>
                        <p className="mt-0.5 text-ink-muted">
                          Last Reminder: {formatDate(sub.lastReminderSentAt)}
                        </p>
                        <p className="mt-0.5 text-[11px] text-emerald-800">
                          Mandate: {sub.mandateStatus} (Manual Confirmation)
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-forest/10 pt-3">
                      {sub.status !== "CANCELLED" && (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            loading={busyKey === `remind-${sub.id}`}
                            leftIcon={<Send className="h-3.5 w-3.5" />}
                            onClick={() => void handleSendReminder(sub)}
                          >
                            Send Reminder
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            leftIcon={<Calendar className="h-3.5 w-3.5" />}
                            onClick={() => openRenewalModal(sub)}
                          >
                            Renewal Date
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            leftIcon={<Truck className="h-3.5 w-3.5" />}
                            onClick={() => openSchedModal(sub)}
                          >
                            Schedule
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            leftIcon={<CreditCard className="h-3.5 w-3.5" />}
                            onClick={() => openRecordPaymentModal(sub)}
                          >
                            Record Cycle Payment
                          </Button>
                        </>
                      )}

                      {sub.status === "ACTIVE" && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          loading={busyKey === sub.id}
                          leftIcon={<PauseCircle className="h-3.5 w-3.5" />}
                          onClick={() => void handleSubStatusAction(sub, "PAUSE")}
                        >
                          Pause
                        </Button>
                      )}
                      {sub.status === "PAUSED" && (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          loading={busyKey === sub.id}
                          leftIcon={<PlayCircle className="h-3.5 w-3.5" />}
                          onClick={() => void handleSubStatusAction(sub, "RESUME")}
                        >
                          Resume
                        </Button>
                      )}
                      {sub.status !== "CANCELLED" && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          loading={busyKey === sub.id}
                          className="text-red-700 hover:bg-red-50"
                          leftIcon={<XCircle className="h-3.5 w-3.5" />}
                          onClick={() => void handleSubStatusAction(sub, "CANCEL")}
                        >
                          Cancel
                        </Button>
                      )}

                      <button
                        type="button"
                        onClick={() => setExpandedSubId(isExpanded ? null : sub.id)}
                        className="ml-auto text-xs font-bold text-forest underline"
                      >
                        {isExpanded
                          ? "Hide Drops & Payments"
                          : `Drops (${sub.deliveries.length}) · Payments (${sub.payments.length})`}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="mt-4 grid gap-4 border-t border-forest/10 pt-4 lg:grid-cols-2">
                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-forest">
                            Delivery Drops
                          </h4>
                          <div className="mt-2 max-h-60 divide-y divide-forest/10 overflow-y-auto rounded-2xl border border-forest/15 text-xs">
                            {sub.deliveries.map((d) => (
                              <div
                                key={d.id}
                                className="flex items-center justify-between gap-2 px-3 py-2"
                              >
                                <div>
                                  <p className="font-semibold text-ink">
                                    {formatDate(d.scheduledDate)} ({d.dayCode})
                                  </p>
                                  <p className="text-[11px] text-ink-muted">{d.slotLabel}</p>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="rounded bg-oat px-2 py-0.5 text-[10px] font-bold">
                                    {d.status}
                                  </span>
                                  {d.status === "SCHEDULED" && (
                                    <button
                                      type="button"
                                      disabled={busyKey === d.id}
                                      onClick={() =>
                                        void handleDeliveryDropStatus(d.id, "DELIVERED")
                                      }
                                      className="font-bold text-emerald-700 underline"
                                    >
                                      Mark Delivered
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-forest">
                            Billing Cycles
                          </h4>
                          <div className="mt-2 max-h-60 divide-y divide-forest/10 overflow-y-auto rounded-2xl border border-forest/15 text-xs">
                            {sub.payments.map((p) => (
                              <div
                                key={p.id}
                                className="flex items-center justify-between gap-2 px-3 py-2"
                              >
                                <div>
                                  <p className="font-semibold text-ink">
                                    Cycle #{p.cycleNumber} · ₹{p.amount} (
                                    {p.paymentMethod.replace(/_/g, " ")})
                                  </p>
                                  <p className="text-[11px] text-ink-muted">
                                    {formatDate(p.billingPeriodStart)} →{" "}
                                    {formatDate(p.billingPeriodEnd)}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                      PAYMENT_STATUS_STYLE[p.paymentStatus]
                                    }`}
                                  >
                                    {p.paymentStatus}
                                  </span>
                                  {p.paymentStatus === "PENDING" && (
                                    <button
                                      type="button"
                                      disabled={busyKey === p.id}
                                      onClick={() => void handleMarkPaymentStatus(p.id, "PAID")}
                                      className="font-bold text-forest underline"
                                    >
                                      Mark Paid
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )
        ) : activeTab === "packages" ? (
          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {overview.packages.map((pkg) => (
              <article
                key={pkg.id}
                className="flex flex-col justify-between rounded-3xl border border-forest/15 bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-forest/10 px-2.5 py-0.5 text-xs font-bold text-forest">
                      {TYPE_LABEL[pkg.type]}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        pkg.isActive
                          ? "bg-emerald-100 text-emerald-900"
                          : "bg-gray-200 text-gray-700"
                      }`}
                    >
                      {pkg.isActive ? "Active" : "Disabled"}
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-xl font-bold text-ink">{pkg.name}</h3>
                  <p className="mt-1 text-xs text-ink-muted">{pkg.description}</p>
                  <p className="mt-3 font-display text-2xl font-bold text-forest">
                    ₹{pkg.price}{" "}
                    <span className="text-xs font-normal text-ink-muted">
                      / {pkg.durationDays} days · {pkg.deliveriesPerCycle} drops
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    Subscribers:{" "}
                    <strong className="text-ink">{pkg._count?.subscriptions ?? 0}</strong> · Days:{" "}
                    {pkg.defaultDeliveryDays.join(", ")}
                  </p>
                </div>

                <div className="mt-5 flex gap-2 border-t border-forest/10 pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                    onClick={() => openEditPackage(pkg)}
                  >
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant={pkg.isActive ? "ghost" : "primary"}
                    size="sm"
                    loading={busyKey === pkg.id}
                    leftIcon={<Power className="h-3.5 w-3.5" />}
                    onClick={() => void handleTogglePkgActive(pkg)}
                  >
                    {pkg.isActive ? "Disable" : "Enable"}
                  </Button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          /* Payments Tab */
          <div className="mt-6 overflow-hidden rounded-3xl border border-forest/15 bg-white shadow-sm">
            {overview.payments.length === 0 ? (
              <div className="p-8 text-center text-sm text-ink-muted">
                No subscription payment records match this filter.
              </div>
            ) : (
              <div className="divide-y divide-forest/10">
                {overview.payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-xs"
                  >
                    <div>
                      <p className="font-bold text-ink">
                        {p.subscription.subscriptionNumber} · Cycle #{p.cycleNumber} ·{" "}
                        <span className="text-forest">{p.subscription.package.name}</span>
                      </p>
                      <p className="mt-0.5 text-ink-muted">
                        Customer: {p.user.fullName} ({p.user.email}) ·{" "}
                        {p.paymentMethod.replace(/_/g, " ")} · Mode: {p.billingMode}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-bold text-ink">₹{p.amount}</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-bold ${
                          PAYMENT_STATUS_STYLE[p.paymentStatus]
                        }`}
                      >
                        {p.paymentStatus}
                      </span>
                      {p.paymentStatus === "PENDING" && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            loading={busyKey === p.id}
                            leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                            onClick={() => void handleMarkPaymentStatus(p.id, "PAID")}
                          >
                            Mark Paid
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            loading={busyKey === p.id}
                            onClick={() => void handleMarkPaymentStatus(p.id, "FAILED")}
                          >
                            Mark Failed
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Container>

      {/* Create / Edit Package Modal */}
      <Modal
        open={pkgModalOpen}
        onClose={() => !savingPkg && setPkgModalOpen(false)}
        title={editingPkg ? `Edit Package: ${editingPkg.name}` : "Create Subscription Package"}
        size="lg"
      >
        <form onSubmit={(e) => void handleSavePackage(e)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Package Name *"
              required
              value={pkgForm.name}
              onChange={(e) => setPkgForm((p) => ({ ...p, name: e.target.value }))}
            />
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted">
                Subscription Type *
              </label>
              <select
                value={pkgForm.type}
                onChange={(e) =>
                  setPkgForm((p) => ({ ...p, type: e.target.value as SubscriptionType }))
                }
                className="w-full rounded-xl border border-forest/20 bg-white px-3 py-2.5 text-sm font-semibold text-ink"
              >
                <option value="WEEKLY_SNACK">Weekly Snack Subscription</option>
                <option value="MONTHLY_SNACK">Monthly Healthy Snack Package</option>
                <option value="WEEKLY_BREAKFAST">Weekly Breakfast Package</option>
              </select>
            </div>
          </div>

          <Textarea
            label="Description *"
            required
            rows={2}
            value={pkgForm.description}
            onChange={(e) => setPkgForm((p) => ({ ...p, description: e.target.value }))}
          />

          <div className="grid gap-4 sm:grid-cols-4">
            <Input
              label="Price (₹) *"
              type="number"
              min={49}
              required
              value={pkgForm.price}
              onChange={(e) => setPkgForm((p) => ({ ...p, price: e.target.value }))}
            />
            <Input
              label="Compare-At Price (₹)"
              type="number"
              min={49}
              placeholder="Optional"
              value={pkgForm.compareAtPrice}
              onChange={(e) => setPkgForm((p) => ({ ...p, compareAtPrice: e.target.value }))}
            />
            <Input
              label="Cycle Days *"
              type="number"
              min={1}
              max={365}
              required
              value={pkgForm.durationDays}
              onChange={(e) => setPkgForm((p) => ({ ...p, durationDays: e.target.value }))}
            />
            <Input
              label="Drops / Cycle *"
              type="number"
              min={1}
              max={60}
              required
              value={pkgForm.deliveriesPerCycle}
              onChange={(e) => setPkgForm((p) => ({ ...p, deliveriesPerCycle: e.target.value }))}
            />
          </div>

          <Textarea
            label="Included Items (one per line) *"
            rows={3}
            required
            value={pkgForm.includedItemsText}
            onChange={(e) => setPkgForm((p) => ({ ...p, includedItemsText: e.target.value }))}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-ink-muted">
                Default Delivery Days *
              </label>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ALL_WEEKDAYS.map((day) => {
                  const open = operatingDays.includes(day);
                  const selected = pkgForm.defaultDeliveryDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      disabled={!open}
                      onClick={() =>
                        setPkgForm((p) => ({
                          ...p,
                          defaultDeliveryDays: toggleDay(p.defaultDeliveryDays, day),
                        }))
                      }
                      className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${
                        !open
                          ? "bg-gray-100 text-gray-400"
                          : selected
                            ? "border-forest bg-forest text-oat"
                            : "border-forest/20 bg-white text-ink"
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted">
                Default Delivery Slot *
              </label>
              <select
                value={pkgForm.defaultDeliverySlot}
                onChange={(e) => setPkgForm((p) => ({ ...p, defaultDeliverySlot: e.target.value }))}
                className="w-full rounded-xl border border-forest/20 bg-white px-3 py-2.5 text-sm text-ink"
              >
                {deliverySlots.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label} ({s.windowText})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Badge Text"
              placeholder="e.g. Best Value"
              value={pkgForm.badgeText}
              onChange={(e) => setPkgForm((p) => ({ ...p, badgeText: e.target.value }))}
            />
            <label className="mt-6 flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink">
              <input
                type="checkbox"
                checked={pkgForm.isActive}
                onChange={(e) => setPkgForm((p) => ({ ...p, isActive: e.target.checked }))}
                className="h-4 w-4 rounded border-forest/30 text-forest"
              />
              Display package on storefront
            </label>
          </div>

          <div className="flex justify-end gap-2 border-t border-forest/10 pt-4">
            <Button
              type="button"
              variant="ghost"
              disabled={savingPkg}
              onClick={() => setPkgModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={savingPkg}>
              {editingPkg ? "Save Changes" : "Create Package"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Update Renewal Date Modal */}
      <Modal
        open={Boolean(renewalSub)}
        onClose={() => !savingRenewal && setRenewalSub(null)}
        title={
          renewalSub ? `Manage Renewal Date: ${renewalSub.subscriptionNumber}` : "Renewal Date"
        }
        size="sm"
      >
        <form onSubmit={(e) => void handleSaveRenewalDate(e)} className="space-y-4">
          <Input
            label="Next Renewal Date *"
            type="date"
            required
            value={renewalDateInput}
            onChange={(e) => setRenewalDateInput(e.target.value)}
          />
          <Textarea
            label="Admin Notes"
            rows={2}
            value={renewalNotesInput}
            onChange={(e) => setRenewalNotesInput(e.target.value)}
          />
          <div className="flex justify-end gap-2 border-t border-forest/10 pt-3">
            <Button
              type="button"
              variant="ghost"
              disabled={savingRenewal}
              onClick={() => setRenewalSub(null)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={savingRenewal}>
              Save Date
            </Button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(paymentSub)}
        onClose={() => !savingPayment && setPaymentSub(null)}
        title={
          paymentSub ? `Record Cycle Payment: ${paymentSub.subscriptionNumber}` : "Record Payment"
        }
        size="sm"
      >
        <form onSubmit={(e) => void handleRecordPayment(e)} className="space-y-4">
          <Input
            label="Amount (₹) *"
            type="number"
            min={1}
            required
            value={payAmount}
            onChange={(e) => setPayAmount(e.target.value)}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-ink-muted">
                Payment Method
              </label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-xl border border-forest/20 bg-white px-3 py-2 text-xs font-semibold"
              >
                <option value="UPI_ON_DELIVERY">UPI on Delivery</option>
                <option value="CASH_ON_DELIVERY">Cash on Delivery</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-ink-muted">
                Payment Status
              </label>
              <select
                value={payStatus}
                onChange={(e) => setPayStatus(e.target.value as "PENDING" | "PAID" | "FAILED")}
                className="w-full rounded-xl border border-forest/20 bg-white px-3 py-2 text-xs font-semibold"
              >
                <option value="PAID">Paid (Collected)</option>
                <option value="PENDING">Pending Invoice</option>
                <option value="FAILED">Failed</option>
              </select>
            </div>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink">
            <input
              type="checkbox"
              checked={payExtendCycle}
              onChange={(e) => setPayExtendCycle(e.target.checked)}
              className="h-4 w-4 rounded border-forest/30 text-forest"
            />
            Advance renewal cycle &amp; schedule next drops
          </label>
          <Input
            label="Reference / Receipt Note"
            placeholder="e.g. Paid via GPay #8842"
            value={payNote}
            onChange={(e) => setPayNote(e.target.value)}
          />
          <div className="flex justify-end gap-2 border-t border-forest/10 pt-3">
            <Button
              type="button"
              variant="ghost"
              disabled={savingPayment}
              onClick={() => setPaymentSub(null)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={savingPayment}>
              Record Payment
            </Button>
          </div>
        </form>
      </Modal>

      {/* Admin Edit Customer Schedule Modal */}
      <Modal
        open={Boolean(schedSub)}
        onClose={() => !savingSched && setSchedSub(null)}
        title={schedSub ? `Update Delivery Schedule: ${schedSub.subscriptionNumber}` : "Schedule"}
        size="md"
      >
        <form onSubmit={(e) => void handleSaveCustomerSched(e)} className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {ALL_WEEKDAYS.map((day) => {
              const open = operatingDays.includes(day);
              const selected = schedDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  disabled={!open}
                  onClick={() => setSchedDays((prev) => toggleDay(prev, day))}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${
                    !open
                      ? "bg-gray-100 text-gray-400"
                      : selected
                        ? "border-forest bg-forest text-oat"
                        : "border-forest/20 bg-white text-ink"
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
          <select
            value={schedSlot}
            onChange={(e) => setSchedSlot(e.target.value)}
            className="w-full rounded-xl border border-forest/20 bg-white px-3 py-2.5 text-sm"
          >
            {deliverySlots.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label} ({s.windowText})
              </option>
            ))}
          </select>
          <Textarea
            label="Delivery Instructions"
            rows={2}
            value={schedInstructions}
            onChange={(e) => setSchedInstructions(e.target.value)}
          />
          <div className="flex justify-end gap-2 border-t border-forest/10 pt-3">
            <Button
              type="button"
              variant="ghost"
              disabled={savingSched}
              onClick={() => setSchedSub(null)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={savingSched}>
              Save Schedule
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
