import {
  Activity,
  ArrowRight,
  Award,
  BarChart3,
  Boxes,
  Calendar,
  CheckCircle2,
  Clock,
  FolderKanban,
  IndianRupee,
  KeyRound,
  LogOut,
  PartyPopper,
  Receipt,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Ticket,
  TrendingUp,
  Truck,
  UserPlus,
  Users,
  Utensils,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import AdminHeader from "../../components/AdminHeader";
import AdminSalesCharts from "../../components/AdminSalesCharts";
import DietBadge from "../../components/DietBadge";
import { Button, Container, ErrorState, Input, Skeleton } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";
import { fetchAdminDashboard } from "../../lib/adminDashboardApi";
import { fetchAdminSession } from "../../lib/authApi";
import {
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  formatOrderDateTime,
} from "../../lib/orderDisplay";
import type { AdminDashboardResponse, DashboardPreset } from "../../types/adminDashboard";

interface AdminSessionState {
  jti: string;
  expiresAt: string;
}

function getCurrentMonthKey(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
  }).format(new Date());
}

const PRESET_TABS: Array<{ value: DashboardPreset; label: string }> = [
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
  { value: "month", label: "By Month" },
  { value: "custom", label: "Custom Range" },
];

export default function AdminDashboardPage() {
  const { user, logoutAll } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [preset, setPreset] = useState<DashboardPreset>("7d");
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthKey);
  const [customStart, setCustomStart] = useState<string>("");
  const [customEnd, setCustomEnd] = useState<string>("");
  const [appliedCustom, setAppliedCustom] = useState<{ startDate: string; endDate: string } | null>(
    null
  );

  const [sessionInfo, setSessionInfo] = useState<AdminSessionState | null>(null);
  const [dashboard, setDashboard] = useState<AdminDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revokingAll, setRevokingAll] = useState(false);

  const loadDashboard = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (opts?.silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const query =
          preset === "custom" && appliedCustom
            ? {
                preset,
                startDate: appliedCustom.startDate,
                endDate: appliedCustom.endDate,
                month: selectedMonth,
              }
            : { preset, month: selectedMonth };

        const [sessionRes, dashRes] = await Promise.all([
          fetchAdminSession(),
          fetchAdminDashboard(query),
        ]);
        setSessionInfo(sessionRes.session);
        setDashboard(dashRes);
        if (!customStart) setCustomStart(dashRes.filters.startDate);
        if (!customEnd) setCustomEnd(dashRes.filters.endDate);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Could not load owner dashboard data.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [appliedCustom, customEnd, customStart, preset, selectedMonth]
  );

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handlePresetSelect = (nextPreset: DashboardPreset) => {
    setPreset(nextPreset);
    if (nextPreset === "custom" && !appliedCustom) {
      const start = customStart || dashboard?.filters.startDate || "";
      const end = customEnd || dashboard?.filters.endDate || "";
      if (start && end) {
        setAppliedCustom({ startDate: start, endDate: end });
      }
    }
  };

  const handleApplyCustomDates = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!customStart || !customEnd) {
      toast.error("Select both a start date and end date.");
      return;
    }
    if (customStart > customEnd) {
      toast.error("Start date cannot be after end date.");
      return;
    }
    setAppliedCustom({ startDate: customStart, endDate: customEnd });
    setPreset("custom");
  };

  const handleInvalidateAllSessions = async () => {
    setRevokingAll(true);
    try {
      await logoutAll();
      toast.success("All administrator sessions rotated and signed out.");
      navigate("/admin/login", { replace: true });
    } finally {
      setRevokingAll(false);
    }
  };

  return (
    <div className="bg-oat py-10 sm:py-14">
      <Container size="xl">
        <AdminHeader />

        {/* Date Filter Toolbar */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-forest/15 bg-white p-4 shadow-sm sm:px-6">
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Date range">
            {PRESET_TABS.map((tab) => {
              const active = preset === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handlePresetSelect(tab.value)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    active
                      ? "bg-forest text-oat shadow-sm"
                      : "border border-forest/15 bg-oat/50 text-ink-muted hover:border-forest hover:text-forest"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
              <span>Monthly View:</span>
              <input
                type="month"
                aria-label="Select month for revenue"
                value={selectedMonth}
                onChange={(e) => {
                  if (e.target.value) setSelectedMonth(e.target.value);
                }}
                className="rounded-xl border border-forest/20 bg-oat/40 px-2.5 py-1.5 text-xs font-semibold text-ink focus:border-forest focus:outline-none"
              />
            </label>

            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={refreshing}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void loadDashboard({ silent: true })}
            >
              Refresh
            </Button>
          </div>

          {preset === "custom" && (
            <form
              onSubmit={handleApplyCustomDates}
              className="flex w-full flex-wrap items-end gap-3 border-t border-forest/10 pt-3"
            >
              <div className="w-44">
                <Input
                  label="Start Date"
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                />
              </div>
              <div className="w-44">
                <Input
                  label="End Date"
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                />
              </div>
              <Button
                type="submit"
                size="sm"
                variant="primary"
                leftIcon={<Calendar className="h-4 w-4" />}
              >
                Apply Range
              </Button>
            </form>
          )}
        </div>

        {loading ? (
          <div className="mt-8 space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <Skeleton key={n} className="h-32 w-full rounded-3xl" />
              ))}
            </div>
            <Skeleton className="h-80 w-full rounded-3xl" />
            <Skeleton className="h-64 w-full rounded-3xl" />
          </div>
        ) : error || !dashboard ? (
          <div className="mt-8">
            <ErrorState
              title="Could not load dashboard metrics"
              message={error ?? "Unable to fetch owner dashboard metrics from backend."}
              onRetry={() => void loadDashboard()}
            />
          </div>
        ) : (
          <div className="mt-8 space-y-8">
            {/* 6 Core KPI Metric Cards */}
            <section aria-label="Key performance indicators">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                {/* 1. Today's Orders */}
                <div className="rounded-3xl border border-forest/15 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                      Today&apos;s Orders
                    </span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-forest/10 text-forest">
                      <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <p className="mt-3 font-display text-3xl font-bold text-ink">
                    {dashboard.metrics.todaysOrders}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    {dashboard.filters.todayDate} (IST)
                    {dashboard.metrics.todaysCancelledOrders > 0
                      ? ` · ${dashboard.metrics.todaysCancelledOrders} cancelled`
                      : ""}
                  </p>
                </div>

                {/* 2. Today's Sales */}
                <div className="rounded-3xl border border-forest/15 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                      Today&apos;s Sales
                    </span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
                      <IndianRupee className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <p className="mt-3 font-display text-3xl font-bold text-forest">
                    ₹{dashboard.metrics.todaysSales.toLocaleString("en-IN")}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    Paid settled: ₹{dashboard.metrics.todaysCollectedSales.toLocaleString("en-IN")}
                  </p>
                </div>

                {/* 3. Pending Orders */}
                <div className="rounded-3xl border border-forest/15 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                      Pending Orders
                    </span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                      <Clock className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <p className="mt-3 font-display text-3xl font-bold text-amber-800">
                    {dashboard.metrics.pendingOrders}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    Active queue (Placed → Out for Delivery)
                  </p>
                </div>

                {/* 4. Completed Orders */}
                <div className="rounded-3xl border border-forest/15 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                      Completed Orders
                    </span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-100 text-teal-800">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <p className="mt-3 font-display text-3xl font-bold text-ink">
                    {dashboard.metrics.completedOrders}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    Delivered ({dashboard.metrics.completedOrdersInRange} in range)
                  </p>
                </div>

                {/* 5. Monthly Revenue */}
                <div className="rounded-3xl border border-forest/15 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                      Monthly Revenue
                    </span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-terracotta/15 text-terracotta">
                      <TrendingUp className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <p className="mt-3 font-display text-3xl font-bold text-ink">
                    ₹{dashboard.metrics.monthlyRevenue.toLocaleString("en-IN")}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    {dashboard.filters.monthLabel} · {dashboard.metrics.monthlyOrders} orders
                  </p>
                </div>

                {/* 6. Total Customers */}
                <div className="rounded-3xl border border-forest/15 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                      Total Customers
                    </span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-100 text-indigo-800">
                      <Users className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <p className="mt-3 font-display text-3xl font-bold text-ink">
                    {dashboard.metrics.totalCustomers}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    +{dashboard.metrics.newCustomersInRange} new in selected range
                  </p>
                  <Link
                    to="/admin/customers"
                    className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-forest hover:text-terracotta"
                  >
                    Manage Customers <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </section>

            {/* Sales Charts & Order/Payment Mix */}
            <AdminSalesCharts
              dailySales={dashboard.dailySales}
              rangeSummary={dashboard.rangeSummary}
              startDate={dashboard.filters.startDate}
              endDate={dashboard.filters.endDate}
              revenuePolicyNote={dashboard.revenuePolicyNote}
            />

            {/* Bestselling Products + Recent Customer Activity */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* 7. Bestselling Products */}
              <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm lg:col-span-6">
                <div className="flex items-center justify-between gap-2 border-b border-forest/10 pb-3">
                  <div className="flex items-center gap-2">
                    <Award className="h-5 w-5 text-terracotta" aria-hidden="true" />
                    <div>
                      <h2 className="font-display text-xl font-semibold text-ink">
                        Bestselling Products
                      </h2>
                      <p className="text-xs text-ink-muted">
                        Ranked by units sold ({dashboard.filters.startDate} to{" "}
                        {dashboard.filters.endDate})
                      </p>
                    </div>
                  </div>
                </div>

                {dashboard.bestsellers.length === 0 ? (
                  <p className="py-10 text-center text-sm text-ink-muted">
                    No completed or active dish orders found for this date window.
                  </p>
                ) : (
                  <ul className="mt-4 divide-y divide-forest/10">
                    {dashboard.bestsellers.map((item, idx) => (
                      <li
                        key={item.productId ?? item.productSlug}
                        className="flex items-center justify-between gap-3 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-oat text-xs font-bold text-forest">
                            #{idx + 1}
                          </span>
                          <img
                            src={item.imageUrl}
                            alt={item.productName}
                            className="h-11 w-11 shrink-0 rounded-xl object-cover"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <DietBadge dietType={item.dietType} />
                              <p className="truncate text-sm font-semibold text-ink">
                                {item.productName}
                              </p>
                            </div>
                            <p className="mt-0.5 text-xs text-ink-muted">
                              {item.quantitySold} sold across {item.orderCount} order(s)
                            </p>
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <p className="text-sm font-bold text-forest">
                            ₹{item.revenue.toLocaleString("en-IN")}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* 8. Recent Customer Activity */}
              <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm lg:col-span-6">
                <div className="flex items-center justify-between gap-2 border-b border-forest/10 pb-3">
                  <div className="flex items-center gap-2">
                    <Activity className="h-5 w-5 text-forest" aria-hidden="true" />
                    <div>
                      <h2 className="font-display text-xl font-semibold text-ink">
                        Recent Customer Activity
                      </h2>
                      <p className="text-xs text-ink-muted">
                        Latest customer orders and signups in selected window
                      </p>
                    </div>
                  </div>
                </div>

                {dashboard.recentActivity.length === 0 ? (
                  <p className="py-10 text-center text-sm text-ink-muted">
                    No customer activity recorded during this date range yet.
                  </p>
                ) : (
                  <ul className="mt-4 divide-y divide-forest/10">
                    {dashboard.recentActivity.map((event) => {
                      const statusMeta = event.orderStatus
                        ? ORDER_STATUS_META[event.orderStatus]
                        : null;
                      const payMeta = event.paymentStatus
                        ? PAYMENT_STATUS_META[event.paymentStatus]
                        : null;

                      return (
                        <li
                          key={event.id}
                          className="flex items-start justify-between gap-3 py-3 text-sm"
                        >
                          <div className="flex min-w-0 items-start gap-3">
                            <span
                              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                                event.type === "CUSTOMER_REGISTERED"
                                  ? "bg-indigo-100 text-indigo-800"
                                  : event.type === "ORDER_CANCELLED"
                                    ? "bg-red-100 text-red-700"
                                    : "bg-emerald-100 text-emerald-800"
                              }`}
                            >
                              {event.type === "CUSTOMER_REGISTERED" ? (
                                <UserPlus className="h-4 w-4" aria-hidden="true" />
                              ) : (
                                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-ink">
                                {event.customerName}
                              </p>
                              {event.type === "CUSTOMER_REGISTERED" ? (
                                <p className="text-xs text-ink-muted">
                                  Registered a new customer account ({event.customerEmail})
                                </p>
                              ) : (
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                                  <span className="font-mono font-semibold text-ink">
                                    {event.orderNumber}
                                  </span>
                                  {statusMeta && (
                                    <span
                                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusMeta.badgeClass}`}
                                    >
                                      {statusMeta.label}
                                    </span>
                                  )}
                                  {payMeta && (
                                    <span
                                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${payMeta.className}`}
                                    >
                                      {payMeta.label}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="shrink-0 text-right">
                            {event.amount !== null && (
                              <p className="font-bold text-ink">
                                ₹{event.amount.toLocaleString("en-IN")}
                              </p>
                            )}
                            <p className="text-[11px] text-ink-muted">
                              {formatOrderDateTime(event.timestamp)}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>

            {/* Kitchen Operations & Active Admin Session Controls */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                  <h2 className="font-display text-xl font-semibold text-ink">
                    Kitchen Operations &amp; Catalog
                  </h2>
                  <p className="mt-1 text-sm text-ink-muted">
                    Manage Akshav Healthy Cafe menu categories and owner-controlled delivery rules.
                  </p>

                  <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Link
                      to="/admin/orders"
                      className="group rounded-2xl border border-forest/15 bg-oat/50 p-5 transition hover:border-forest hover:bg-white hover:shadow-sm"
                    >
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
                        <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <h3 className="mt-3 font-display text-lg font-semibold text-ink group-hover:text-forest">
                        Customer Orders
                      </h3>
                      <p className="mt-1 text-xs text-ink-muted">
                        Accept, prepare, dispatch, reject, or review cancellation requests.
                      </p>
                      <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-forest">
                        Manage Orders <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </Link>

                    <Link
                      to="/admin/products"
                      className="group rounded-2xl border border-forest/15 bg-oat/50 p-5 transition hover:border-forest hover:bg-white hover:shadow-sm"
                    >
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                        <Utensils className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <h3 className="mt-3 font-display text-lg font-semibold text-ink group-hover:text-forest">
                        Products &amp; Menu Items
                      </h3>
                      <p className="mt-1 text-xs text-ink-muted">
                        Add dishes, upload images, configure prices, variants, add-ons, and stock.
                      </p>
                      <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-forest">
                        Manage Products <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </Link>

                    <Link
                      to="/admin/categories"
                      className="group rounded-2xl border border-forest/15 bg-oat/50 p-5 transition hover:border-forest hover:bg-white hover:shadow-sm"
                    >
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-forest/10 text-forest">
                        <FolderKanban className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <h3 className="mt-3 font-display text-lg font-semibold text-ink group-hover:text-forest">
                        Product Categories
                      </h3>
                      <p className="mt-1 text-xs text-ink-muted">
                        Create, reorder, edit, and toggle visibility of menu categories.
                      </p>
                      <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-forest">
                        Open Categories <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </Link>

                    <Link
                      to="/admin/delivery-settings"
                      className="group rounded-2xl border border-forest/15 bg-oat/50 p-5 transition hover:border-forest hover:bg-white hover:shadow-sm"
                    >
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-terracotta/15 text-terracotta">
                        <Truck className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <h3 className="mt-3 font-display text-lg font-semibold text-ink group-hover:text-forest">
                        Delivery &amp; Kitchen Settings
                      </h3>
                      <p className="mt-1 text-xs text-ink-muted">
                        Control serviceable PIN codes, fees, pickup availability, slots, and
                        closures.
                      </p>
                      <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-forest">
                        Open Settings <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </Link>

                    <Link
                      to="/admin/inventory"
                      className="group rounded-2xl border border-forest/15 bg-oat/50 p-5 transition hover:border-forest hover:bg-white hover:shadow-sm"
                    >
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                        <Boxes className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <h3 className="mt-3 font-display text-lg font-semibold text-ink group-hover:text-forest">
                        Kitchen Inventory
                      </h3>
                      <p className="mt-1 text-xs text-ink-muted">
                        Track ingredients, restocks, wastage, consumption, and low-stock alerts.
                      </p>
                      <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-forest">
                        Manage Inventory <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </Link>

                    <Link
                      to="/admin/coupons"
                      className="group rounded-2xl border border-forest/15 bg-oat/50 p-5 transition hover:border-forest hover:bg-white hover:shadow-sm"
                    >
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-terracotta/15 text-terracotta">
                        <Ticket className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <h3 className="mt-3 font-display text-lg font-semibold text-ink group-hover:text-forest">
                        Promotions &amp; Coupons
                      </h3>
                      <p className="mt-1 text-xs text-ink-muted">
                        Create percentage, flat, first-order, and dish-specific discount codes.
                      </p>
                      <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-forest">
                        Manage Coupons <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </Link>

                    <Link
                      to="/admin/subscriptions"
                      className="group rounded-2xl border border-forest/15 bg-oat/50 p-5 transition hover:border-forest hover:bg-white hover:shadow-sm"
                    >
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
                        <RefreshCw className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <h3 className="mt-3 font-display text-lg font-semibold text-ink group-hover:text-forest">
                        Recurring Subscriptions
                      </h3>
                      <p className="mt-1 text-xs text-ink-muted">
                        Manage snack/breakfast plans, renewal dates, schedules, payments &amp;
                        reminders.
                      </p>
                      <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-forest">
                        Manage Subscriptions{" "}
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </Link>

                    <Link
                      to="/admin/party-orders"
                      className="group rounded-2xl border border-forest/15 bg-oat/50 p-5 transition hover:border-forest hover:bg-white hover:shadow-sm"
                    >
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-terracotta/15 text-terracotta">
                        <PartyPopper className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <h3 className="mt-3 font-display text-lg font-semibold text-ink group-hover:text-forest">
                        Party &amp; Bulk Orders
                      </h3>
                      <p className="mt-1 text-xs text-ink-muted">
                        Review 10–50 guest catering quotes, set custom pricing, and convert to
                        orders.
                      </p>
                      <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-forest">
                        Manage Party Orders{" "}
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </Link>

                    <Link
                      to="/admin/expenses"
                      className="group rounded-2xl border border-forest/15 bg-oat/50 p-5 transition hover:border-forest hover:bg-white hover:shadow-sm"
                    >
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                        <Receipt className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <h3 className="mt-3 font-display text-lg font-semibold text-ink group-hover:text-forest">
                        Expenses &amp; P&amp;L
                      </h3>
                      <p className="mt-1 text-xs text-ink-muted">
                        Track business expenses, per-dish unit margins &amp; date-based reports.
                      </p>
                      <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-forest">
                        Open Expense Ledger{" "}
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </Link>

                    <Link
                      to="/admin/reports"
                      className="group rounded-2xl border border-forest/15 bg-oat/50 p-5 transition hover:border-forest hover:bg-white hover:shadow-sm"
                    >
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-forest/10 text-forest">
                        <BarChart3 className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <h3 className="mt-3 font-display text-lg font-semibold text-ink group-hover:text-forest">
                        Reports &amp; Analytics
                      </h3>
                      <p className="mt-1 text-xs text-ink-muted">
                        Daily/weekly/monthly sales, product &amp; customer reports, P&amp;L &amp;
                        CSV exports.
                      </p>
                      <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-forest">
                        View All Reports <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </Link>
                  </div>
                </section>
              </div>

              <div className="lg:col-span-5">
                <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                  <div className="flex items-center gap-2 border-b border-forest/10 pb-3">
                    <ShieldCheck className="h-5 w-5 text-forest" aria-hidden="true" />
                    <h2 className="font-display text-xl font-semibold text-ink">
                      Active Admin Session
                    </h2>
                  </div>

                  <dl className="mt-4 space-y-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-ink-muted">Cookie Security</dt>
                      <dd className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-900">
                        HTTP-Only JWT
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-ink-muted">Session ID</dt>
                      <dd className="font-mono text-xs text-ink">
                        {sessionInfo?.jti.slice(0, 12) ?? "verified"}...
                      </dd>
                    </div>
                    {sessionInfo?.expiresAt && (
                      <div className="flex items-center justify-between gap-2">
                        <dt className="inline-flex items-center gap-1 text-ink-muted">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          Expires
                        </dt>
                        <dd className="text-xs font-medium text-ink">
                          {new Date(sessionInfo.expiresAt).toLocaleString("en-IN", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </dd>
                      </div>
                    )}
                  </dl>

                  <div className="mt-5 border-t border-forest/10 pt-4">
                    <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-muted">
                      <KeyRound className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                      Granted RBAC Permissions
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {(user?.permissions ?? []).map((perm) => (
                        <span
                          key={perm}
                          className="rounded-full border border-forest/15 bg-oat px-2.5 py-0.5 font-mono text-[11px] font-semibold text-forest"
                        >
                          {perm}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-6 border-t border-forest/10 pt-4">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      fullWidth
                      loading={revokingAll}
                      leftIcon={<LogOut className="h-4 w-4" />}
                      onClick={() => void handleInvalidateAllSessions()}
                    >
                      Invalidate All Admin Sessions
                    </Button>
                  </div>
                </section>
              </div>
            </div>
          </div>
        )}
      </Container>
    </div>
  );
}
