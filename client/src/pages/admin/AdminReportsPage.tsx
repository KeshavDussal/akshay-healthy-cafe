import {
  BarChart3,
  Boxes,
  Calendar,
  CreditCard,
  Download,
  FileSpreadsheet,
  IndianRupee,
  PackageCheck,
  PieChart,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  TrendingUp,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import AdminHeader from "../../components/AdminHeader";
import { Container, EmptyState, ErrorState, Skeleton } from "../../components/ui";
import { buildAdminReportExportUrl, fetchAdminReports } from "../../lib/adminReportsApi";
import type {
  AdminReportsResponse,
  ExportableReportType,
  ReportsRangePreset,
} from "../../types/adminReports";

type ReportSectionTab =
  "sales-trends" | "products" | "orders" | "customers" | "payments" | "expenses-pnl" | "inventory";

function formatINR(amount: number): string {
  const abs = Math.abs(Math.round(amount)).toLocaleString("en-IN");
  return amount < 0 ? `-₹${abs}` : `₹${abs}`;
}

export default function AdminReportsPage() {
  const [data, setData] = useState<AdminReportsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [preset, setPreset] = useState<ReportsRangePreset>("30d");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");

  const [activeTab, setActiveTab] = useState<ReportSectionTab>("sales-trends");
  const [salesGranularity, setSalesGranularity] = useState<"daily" | "weekly" | "monthly">("daily");
  const [orderFilter, setOrderFilter] = useState<"ALL" | "ELIGIBLE" | "EXCLUDED">("ALL");

  const loadReports = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchAdminReports({
      preset,
      startDate: preset === "custom" && customStart ? customStart : undefined,
      endDate: preset === "custom" && customEnd ? customEnd : undefined,
    })
      .then((res) => setData(res))
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to load business reports.");
      })
      .finally(() => setLoading(false));
  }, [preset, customStart, customEnd]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const exportUrlFor = (type: ExportableReportType) =>
    buildAdminReportExportUrl({
      type,
      preset,
      startDate: preset === "custom" && customStart ? customStart : undefined,
      endDate: preset === "custom" && customEnd ? customEnd : undefined,
    });

  const filteredOrders = useMemo(() => {
    if (!data) return [];
    if (orderFilter === "ELIGIBLE") {
      return data.orderWiseRevenue.filter((o) => o.eligibleForRevenue);
    }
    if (orderFilter === "EXCLUDED") {
      return data.orderWiseRevenue.filter((o) => !o.eligibleForRevenue);
    }
    return data.orderWiseRevenue;
  }, [data, orderFilter]);

  const activeSalesChartRows = useMemo(() => {
    if (!data) return [];
    if (salesGranularity === "daily") {
      return data.dailySales.map((d) => ({
        key: d.date,
        label: d.date.slice(5),
        netSales: d.netSales,
        paidSales: d.collectedPaidSales,
        orders: d.eligibleOrders,
      }));
    }
    if (salesGranularity === "weekly") {
      return data.weeklySales.map((w) => ({
        key: w.weekStart,
        label: w.weekStart.slice(5),
        netSales: w.netSales,
        paidSales: w.collectedPaidSales,
        orders: w.eligibleOrders,
      }));
    }
    return data.monthlySales.map((m) => ({
      key: m.month,
      label: m.label,
      netSales: m.netSales,
      paidSales: m.collectedPaidSales,
      orders: m.eligibleOrders,
    }));
  }, [data, salesGranularity]);

  const maxChartSales = useMemo(
    () => Math.max(...activeSalesChartRows.map((r) => r.netSales), 1),
    [activeSalesChartRows]
  );

  return (
    <div className="bg-oat py-8 sm:py-10">
      <Container size="lg">
        <AdminHeader />

        {/* Title Row */}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-ink">
              Business Reports &amp; Analytics
            </h2>
            <p className="mt-0.5 text-sm text-ink-muted">
              Comprehensive daily, weekly, monthly, product, customer, payment, expense, inventory
              &amp; P&amp;L reports computed directly from PostgreSQL records.
            </p>
          </div>
          {data && (
            <a
              href={exportUrlFor("pnl")}
              download
              className="inline-flex items-center gap-2 rounded-xl bg-forest px-4 py-2 text-xs font-bold text-oat shadow-sm transition hover:bg-forest-dark"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Export P&amp;L CSV
            </a>
          )}
        </div>

        {/* Date Filter Toolbar */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-forest/15 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["today", "Today"],
                ["7d", "Last 7 Days"],
                ["30d", "Last 30 Days"],
                ["month", "This Month"],
                ["90d", "Last 90 Days"],
                ["custom", "Custom Range"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPreset(key)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  preset === key
                    ? "bg-forest text-oat"
                    : "border border-forest/15 bg-oat/50 text-ink-muted hover:text-forest"
                }`}
              >
                {label}
              </button>
            ))}

            {preset === "custom" && (
              <div className="flex flex-wrap items-center gap-2 pl-1">
                <input
                  type="date"
                  aria-label="Analytics start date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="rounded-lg border border-forest/20 px-2.5 py-1 text-xs"
                />
                <span className="text-xs text-ink-muted">to</span>
                <input
                  type="date"
                  aria-label="Analytics end date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="rounded-lg border border-forest/20 px-2.5 py-1 text-xs"
                />
              </div>
            )}
          </div>

          {data && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted">
              <Calendar className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
              {data.dateRange.startDate} → {data.dateRange.endDate}
            </span>
          )}
        </div>

        {/* Financial Exclusion Policy Banner */}
        {data && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-950">
            <div className="flex items-start gap-2.5">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-800"
                aria-hidden="true"
              />
              <p>{data.summary.financialPolicyNote}</p>
            </div>
            <span className="rounded-full bg-white px-2.5 py-1 font-semibold text-emerald-900">
              Excluded: {data.summary.excludedOrdersCount} orders (
              {formatINR(data.summary.excludedOrderAmount)})
            </span>
          </div>
        )}

        {loading ? (
          <div className="mt-6 space-y-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Skeleton className="h-28 rounded-2xl" />
              <Skeleton className="h-28 rounded-2xl" />
              <Skeleton className="h-28 rounded-2xl" />
              <Skeleton className="h-28 rounded-2xl" />
            </div>
            <Skeleton className="h-80 rounded-3xl" />
          </div>
        ) : error ? (
          <div className="mt-6">
            <ErrorState
              title="Could not load analytics reports"
              message={error}
              onRetry={loadReports}
            />
          </div>
        ) : !data ? null : (
          <>
            {/* Summary Cards */}
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-forest/15 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-ink-muted">
                  <span>Recognized Revenue</span>
                  <TrendingUp className="h-4 w-4 text-forest" aria-hidden="true" />
                </div>
                <p className="mt-2 font-display text-3xl font-bold text-forest">
                  {formatINR(data.summary.totalRecognizedRevenue)}
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  Orders {formatINR(data.summary.recognizedOrderRevenue)} · Subscriptions{" "}
                  {formatINR(data.summary.collectedSubscriptionRevenue)}
                </p>
              </div>

              <div className="rounded-2xl border border-forest/15 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-ink-muted">
                  <span>Eligible Orders &amp; AOV</span>
                  <ShoppingBag className="h-4 w-4 text-terracotta" aria-hidden="true" />
                </div>
                <p className="mt-2 font-display text-3xl font-bold text-ink">
                  {data.summary.eligibleOrdersCount}
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  Avg Order: <strong>{formatINR(data.summary.averageOrderValue)}</strong> · Paid{" "}
                  {formatINR(data.summary.collectedPaidOrderRevenue)}
                </p>
              </div>

              <div className="rounded-2xl border border-forest/15 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-ink-muted">
                  <span>Actual Expenses</span>
                  <Receipt className="h-4 w-4 text-terracotta" aria-hidden="true" />
                </div>
                <p className="mt-2 font-display text-3xl font-bold text-terracotta">
                  {formatINR(data.summary.actualBusinessExpenses)}
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  {data.summary.expenseEntriesCount} entries · Wastage{" "}
                  {formatINR(data.summary.totalInventoryWastageCost)}
                </p>
              </div>

              <div className="rounded-2xl border border-forest/15 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-ink-muted">
                  <span>Estimated Net P&amp;L</span>
                  <IndianRupee className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                </div>
                <p
                  className={`mt-2 font-display text-3xl font-bold ${
                    data.summary.estimatedNetProfit >= 0 ? "text-emerald-800" : "text-red-700"
                  }`}
                >
                  {formatINR(data.summary.estimatedNetProfit)}
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  Operating Margin: <strong>{data.summary.estimatedProfitMarginPct}%</strong>
                </p>
              </div>
            </div>

            {/* Report Section Switcher */}
            <div className="mt-6 flex flex-wrap gap-2 rounded-2xl border border-forest/15 bg-white p-3 shadow-sm">
              {(
                [
                  ["sales-trends", "Daily / Weekly / Monthly Sales", BarChart3],
                  ["products", "Product Sales", PackageCheck],
                  ["orders", "Order Revenue", FileSpreadsheet],
                  ["customers", "Customer Purchases", Users],
                  ["payments", "Payment Reports", CreditCard],
                  ["expenses-pnl", "Expenses & Est. P&L", PieChart],
                  ["inventory", "Inventory Consumption", Boxes],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                    activeTab === id
                      ? "bg-forest text-oat shadow-sm"
                      : "border border-forest/15 bg-oat/40 text-ink-muted hover:text-forest"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>

            {/* TAB 1: Daily / Weekly / Monthly Sales */}
            {activeTab === "sales-trends" && (
              <div className="mt-6 space-y-6">
                <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-forest/10 pb-4">
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          ["daily", "Daily Sales Report"],
                          ["weekly", "Weekly Sales Report"],
                          ["monthly", "Monthly Sales Report"],
                        ] as const
                      ).map(([g, label]) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setSalesGranularity(g)}
                          className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                            salesGranularity === g
                              ? "bg-forest text-oat"
                              : "border border-forest/15 bg-oat/50 text-ink-muted"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <a
                      href={exportUrlFor(
                        salesGranularity === "daily"
                          ? "daily-sales"
                          : salesGranularity === "weekly"
                            ? "weekly-sales"
                            : "monthly-sales"
                      )}
                      download
                      className="inline-flex items-center gap-1.5 rounded-xl border border-forest/20 bg-white px-3 py-1.5 text-xs font-bold text-forest hover:bg-forest hover:text-oat"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Export CSV
                    </a>
                  </div>

                  {/* Chart */}
                  {activeSalesChartRows.length === 0 ? (
                    <div className="py-10">
                      <EmptyState
                        icon={<BarChart3 className="h-6 w-6" aria-hidden="true" />}
                        title="No sales data in selected period"
                        description="Adjust the date range above to inspect revenue and order trends."
                      />
                    </div>
                  ) : (
                    <div className="mt-5">
                      <div className="flex h-48 items-end gap-1.5 overflow-x-auto border-b border-forest/10 pb-2">
                        {activeSalesChartRows.map((bar) => {
                          const heightPct = Math.max(
                            4,
                            Math.round((bar.netSales / maxChartSales) * 100)
                          );
                          return (
                            <div
                              key={bar.key}
                              title={`${bar.key}: ${formatINR(bar.netSales)} (${bar.orders} orders)`}
                              className="flex min-w-[28px] flex-1 flex-col items-center gap-1"
                            >
                              <div className="flex h-36 w-full items-end justify-center">
                                <div
                                  className="w-full max-w-[26px] rounded-t-md bg-forest transition-all hover:bg-terracotta"
                                  style={{ height: `${heightPct}%` }}
                                />
                              </div>
                              <span className="truncate text-[10px] font-medium text-ink-muted">
                                {bar.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Data Table */}
                  <div className="mt-5 overflow-x-auto">
                    {salesGranularity === "daily" && (
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-forest/10 bg-oat/50 uppercase text-ink-muted">
                          <tr>
                            <th className="px-4 py-2.5">Date</th>
                            <th className="px-3 py-2.5 text-right">Eligible Orders</th>
                            <th className="px-3 py-2.5 text-right">Excluded</th>
                            <th className="px-3 py-2.5 text-right">Discounts</th>
                            <th className="px-3 py-2.5 text-right">Net Sales</th>
                            <th className="px-3 py-2.5 text-right">Paid Settled</th>
                            <th className="px-4 py-2.5 text-right">Actual Expenses</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-forest/10">
                          {data.dailySales.map((d) => (
                            <tr key={d.date} className="hover:bg-oat/25">
                              <td className="px-4 py-2.5 font-semibold text-ink">{d.date}</td>
                              <td className="px-3 py-2.5 text-right">{d.eligibleOrders}</td>
                              <td className="px-3 py-2.5 text-right text-red-700">
                                {d.excludedOrders}
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                {formatINR(d.discountsAndCoupons)}
                              </td>
                              <td className="px-3 py-2.5 text-right font-bold text-forest">
                                {formatINR(d.netSales)}
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                {formatINR(d.collectedPaidSales)}
                              </td>
                              <td className="px-4 py-2.5 text-right text-terracotta">
                                {formatINR(d.expenses)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}

                    {salesGranularity === "weekly" && (
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-forest/10 bg-oat/50 uppercase text-ink-muted">
                          <tr>
                            <th className="px-4 py-2.5">Week Window</th>
                            <th className="px-3 py-2.5 text-right">Eligible Orders</th>
                            <th className="px-3 py-2.5 text-right">Excluded</th>
                            <th className="px-3 py-2.5 text-right">Net Sales</th>
                            <th className="px-3 py-2.5 text-right">Paid Settled</th>
                            <th className="px-4 py-2.5 text-right">Actual Expenses</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-forest/10">
                          {data.weeklySales.map((w) => (
                            <tr key={w.weekStart}>
                              <td className="px-4 py-2.5 font-semibold text-ink">
                                {w.weekStart} → {w.weekEnd}
                              </td>
                              <td className="px-3 py-2.5 text-right">{w.eligibleOrders}</td>
                              <td className="px-3 py-2.5 text-right text-red-700">
                                {w.excludedOrders}
                              </td>
                              <td className="px-3 py-2.5 text-right font-bold text-forest">
                                {formatINR(w.netSales)}
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                {formatINR(w.collectedPaidSales)}
                              </td>
                              <td className="px-4 py-2.5 text-right text-terracotta">
                                {formatINR(w.expenses)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}

                    {salesGranularity === "monthly" && (
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-forest/10 bg-oat/50 uppercase text-ink-muted">
                          <tr>
                            <th className="px-4 py-2.5">Month</th>
                            <th className="px-3 py-2.5 text-right">Eligible Orders</th>
                            <th className="px-3 py-2.5 text-right">Excluded</th>
                            <th className="px-3 py-2.5 text-right">Net Sales</th>
                            <th className="px-3 py-2.5 text-right">Paid Settled</th>
                            <th className="px-4 py-2.5 text-right">Actual Expenses</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-forest/10">
                          {data.monthlySales.map((m) => (
                            <tr key={m.month}>
                              <td className="px-4 py-2.5 font-semibold text-ink">{m.label}</td>
                              <td className="px-3 py-2.5 text-right">{m.eligibleOrders}</td>
                              <td className="px-3 py-2.5 text-right text-red-700">
                                {m.excludedOrders}
                              </td>
                              <td className="px-3 py-2.5 text-right font-bold text-forest">
                                {formatINR(m.netSales)}
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                {formatINR(m.collectedPaidSales)}
                              </td>
                              <td className="px-4 py-2.5 text-right text-terracotta">
                                {formatINR(m.expenses)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </section>
              </div>
            )}

            {/* TAB 2: Product-wise Sales */}
            {activeTab === "products" && (
              <section className="mt-6 rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-forest/10 pb-4">
                  <div>
                    <h3 className="font-display text-xl font-semibold text-ink">
                      Product-Wise Sales Report
                    </h3>
                    <p className="text-xs text-ink-muted">
                      Aggregated from revenue-eligible order items only
                    </p>
                  </div>
                  <a
                    href={exportUrlFor("product-sales")}
                    download
                    className="inline-flex items-center gap-1.5 rounded-xl border border-forest/20 px-3 py-1.5 text-xs font-bold text-forest hover:bg-forest hover:text-oat"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Export CSV
                  </a>
                </div>

                {data.productSales.length === 0 ? (
                  <div className="py-10">
                    <EmptyState
                      icon={<PackageCheck className="h-6 w-6" aria-hidden="true" />}
                      title="No product sales recorded in this range"
                      description="Eligible dish sales will appear here once customers place orders."
                    />
                  </div>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-forest/10 bg-oat/50 uppercase text-ink-muted">
                        <tr>
                          <th className="px-4 py-3">Product</th>
                          <th className="px-3 py-3 text-right">Units Sold</th>
                          <th className="px-3 py-3 text-right">Gross Value</th>
                          <th className="px-3 py-3 text-right">Net Revenue</th>
                          <th className="px-3 py-3 text-right">Share %</th>
                          <th className="px-3 py-3 text-right">Est. Cost (Unit)</th>
                          <th className="px-4 py-3 text-right">Est. Margin %</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-forest/10">
                        {data.productSales.map((p) => (
                          <tr key={p.key} className="hover:bg-oat/25">
                            <td className="px-4 py-3 font-bold text-ink">{p.productName}</td>
                            <td className="px-3 py-3 text-right font-semibold">{p.unitsSold}</td>
                            <td className="px-3 py-3 text-right">{formatINR(p.grossAmount)}</td>
                            <td className="px-3 py-3 text-right font-bold text-forest">
                              {formatINR(p.netRevenue)}
                            </td>
                            <td className="px-3 py-3 text-right">{p.revenueSharePct}%</td>
                            <td className="px-3 py-3 text-right">
                              {p.estimatedUnitCost !== null ? formatINR(p.estimatedUnitCost) : "—"}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold">
                              {p.estimatedMarginPct !== null ? `${p.estimatedMarginPct}%` : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* TAB 3: Order-wise Revenue */}
            {activeTab === "orders" && (
              <section className="mt-6 rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-forest/10 pb-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="mr-2 font-display text-xl font-semibold text-ink">
                      Order-Wise Revenue Ledger
                    </h3>
                    {(["ALL", "ELIGIBLE", "EXCLUDED"] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setOrderFilter(f)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                          orderFilter === f
                            ? "bg-forest text-oat"
                            : "border border-forest/15 bg-oat/40 text-ink-muted"
                        }`}
                      >
                        {f === "ALL" ? "All" : f === "ELIGIBLE" ? "Eligible" : "Excluded"}
                      </button>
                    ))}
                  </div>
                  <a
                    href={exportUrlFor("order-revenue")}
                    download
                    className="inline-flex items-center gap-1.5 rounded-xl border border-forest/20 px-3 py-1.5 text-xs font-bold text-forest hover:bg-forest hover:text-oat"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Export CSV
                  </a>
                </div>

                {filteredOrders.length === 0 ? (
                  <div className="py-10">
                    <EmptyState
                      icon={<FileSpreadsheet className="h-6 w-6" aria-hidden="true" />}
                      title="No orders match this filter"
                      description="Try switching between Eligible, Excluded, or expanding the date range."
                    />
                  </div>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-forest/10 bg-oat/50 uppercase text-ink-muted">
                        <tr>
                          <th className="px-3 py-3">Order #</th>
                          <th className="px-3 py-3">Date</th>
                          <th className="px-3 py-3">Customer</th>
                          <th className="px-3 py-3">Status</th>
                          <th className="px-3 py-3">Payment</th>
                          <th className="px-3 py-3 text-right">Order Total</th>
                          <th className="px-3 py-3 text-right">Recognized Revenue</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-forest/10">
                        {filteredOrders.map((o) => (
                          <tr
                            key={o.id}
                            className={!o.eligibleForRevenue ? "bg-red-50/40" : "hover:bg-oat/25"}
                          >
                            <td className="px-3 py-2.5 font-mono font-bold text-forest">
                              {o.orderNumber}
                            </td>
                            <td className="px-3 py-2.5">{o.dateKey}</td>
                            <td className="px-3 py-2.5">{o.customerName}</td>
                            <td className="px-3 py-2.5 font-semibold">{o.status}</td>
                            <td className="px-3 py-2.5">
                              {o.paymentMethod.replace(/_/g, " ")} ·{" "}
                              <strong>{o.paymentStatus}</strong>
                            </td>
                            <td className="px-3 py-2.5 text-right">{formatINR(o.totalAmount)}</td>
                            <td className="px-3 py-2.5 text-right font-bold">
                              {o.eligibleForRevenue ? (
                                <span className="text-forest">
                                  {formatINR(o.recognizedRevenue)}
                                </span>
                              ) : (
                                <span className="text-red-700">₹0 ({o.excludedReason})</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* TAB 4: Customer-wise Purchases */}
            {activeTab === "customers" && (
              <section className="mt-6 rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-forest/10 pb-4">
                  <h3 className="font-display text-xl font-semibold text-ink">
                    Customer-Wise Purchase Report
                  </h3>
                  <a
                    href={exportUrlFor("customer-purchases")}
                    download
                    className="inline-flex items-center gap-1.5 rounded-xl border border-forest/20 px-3 py-1.5 text-xs font-bold text-forest hover:bg-forest hover:text-oat"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Export CSV
                  </a>
                </div>

                {data.customerPurchases.length === 0 ? (
                  <div className="py-10">
                    <EmptyState
                      icon={<Users className="h-6 w-6" aria-hidden="true" />}
                      title="No customer purchases in this period"
                      description="Expand the date range to inspect repeat and top customer spend."
                    />
                  </div>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-forest/10 bg-oat/50 uppercase text-ink-muted">
                        <tr>
                          <th className="px-4 py-3">Customer</th>
                          <th className="px-3 py-3 text-right">Eligible Orders</th>
                          <th className="px-3 py-3 text-right">Excluded</th>
                          <th className="px-3 py-3 text-right">Total Eligible Spent</th>
                          <th className="px-3 py-3 text-right">Settled Paid</th>
                          <th className="px-3 py-3 text-right">Coupon Savings</th>
                          <th className="px-4 py-3 text-right">Avg Order Value</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-forest/10">
                        {data.customerPurchases.map((c) => (
                          <tr key={c.userId}>
                            <td className="px-4 py-3">
                              <p className="font-bold text-ink">{c.customerName}</p>
                              <p className="text-[11px] text-ink-muted">{c.customerEmail}</p>
                            </td>
                            <td className="px-3 py-3 text-right font-semibold">
                              {c.eligibleOrders}
                            </td>
                            <td className="px-3 py-3 text-right text-red-700">
                              {c.excludedOrders}
                            </td>
                            <td className="px-3 py-3 text-right font-bold text-forest">
                              {formatINR(c.totalSpent)}
                            </td>
                            <td className="px-3 py-3 text-right">
                              {formatINR(c.settledPaidSpent)}
                            </td>
                            <td className="px-3 py-3 text-right text-emerald-700">
                              {formatINR(c.couponSavings)}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold">
                              {formatINR(c.avgOrderValue)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* TAB 5: Payment Reports */}
            {activeTab === "payments" && (
              <div className="mt-6 grid gap-6 lg:grid-cols-2">
                <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                  <div className="flex items-center justify-between border-b border-forest/10 pb-3">
                    <h3 className="font-display text-xl font-semibold text-ink">
                      By Payment Method
                    </h3>
                    <a
                      href={exportUrlFor("payments")}
                      download
                      className="inline-flex items-center gap-1.5 rounded-xl border border-forest/20 px-3 py-1.5 text-xs font-bold text-forest hover:bg-forest hover:text-oat"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Export CSV
                    </a>
                  </div>
                  <div className="mt-4 space-y-3 text-xs">
                    {data.paymentReport.byMethod.map((pm) => (
                      <div key={pm.paymentMethod} className="rounded-2xl bg-oat/60 p-4">
                        <div className="flex items-center justify-between font-bold text-ink">
                          <span>{pm.paymentMethod.replace(/_/g, " ")}</span>
                          <span className="text-forest">{formatINR(pm.eligibleAmount)}</span>
                        </div>
                        <p className="mt-1 text-ink-muted">
                          Eligible Orders: {pm.eligibleOrders} (Paid {formatINR(pm.paidAmount)} ·
                          Pending {formatINR(pm.pendingAmount)})
                        </p>
                        {pm.failedOrRefundedCount > 0 && (
                          <p className="mt-0.5 font-semibold text-red-700">
                            Excluded Failed/Refunded: {pm.failedOrRefundedCount} (
                            {formatINR(pm.failedOrRefundedAmount)})
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </section>

                <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                  <h3 className="border-b border-forest/10 pb-3 font-display text-xl font-semibold text-ink">
                    By Payment Status
                  </h3>
                  <div className="mt-4 space-y-2.5 text-xs">
                    {data.paymentReport.byStatus.map((ps) => {
                      const excluded =
                        ps.paymentStatus === "FAILED" || ps.paymentStatus === "REFUNDED";
                      return (
                        <div
                          key={ps.paymentStatus}
                          className={`flex items-center justify-between rounded-xl border px-4 py-3 ${
                            excluded ? "border-red-200 bg-red-50/50" : "border-forest/10 bg-white"
                          }`}
                        >
                          <span className="font-bold text-ink">
                            {ps.paymentStatus}{" "}
                            <span className="font-normal text-ink-muted">({ps.count} orders)</span>
                          </span>
                          <span
                            className={`font-bold ${excluded ? "text-red-700" : "text-forest"}`}
                          >
                            {formatINR(ps.amount)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}

            {/* TAB 6: Expense & Estimated P&L Reports */}
            {activeTab === "expenses-pnl" && (
              <div className="mt-6 grid gap-6 lg:grid-cols-2">
                <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                  <div className="flex items-center justify-between border-b border-forest/10 pb-3">
                    <h3 className="font-display text-xl font-semibold text-ink">
                      Estimated Profit &amp; Loss
                    </h3>
                    <a
                      href={exportUrlFor("pnl")}
                      download
                      className="inline-flex items-center gap-1.5 rounded-xl border border-forest/20 px-3 py-1.5 text-xs font-bold text-forest hover:bg-forest hover:text-oat"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Export P&amp;L CSV
                    </a>
                  </div>

                  <dl className="mt-4 space-y-2.5 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-ink-muted">Recognized Order Revenue</dt>
                      <dd className="font-semibold text-ink">
                        {formatINR(data.profitAndLoss.recognizedOrderRevenue)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-ink-muted">Collected Subscription Revenue</dt>
                      <dd className="font-semibold text-ink">
                        {formatINR(data.profitAndLoss.collectedSubscriptionRevenue)}
                      </dd>
                    </div>
                    <div className="flex justify-between border-t border-forest/10 pt-2 font-bold text-forest">
                      <dt>Total Recognized Revenue</dt>
                      <dd>{formatINR(data.profitAndLoss.totalRevenue)}</dd>
                    </div>

                    <div className="pt-2 text-xs font-bold uppercase tracking-wider text-ink-muted">
                      Less: Actual Business Expenses
                    </div>
                    {data.profitAndLoss.actualExpensesByCategory.map((c) => (
                      <div key={c.category} className="flex justify-between text-xs">
                        <dt className="text-ink-muted">
                          {c.label} ({c.count})
                        </dt>
                        <dd className="font-semibold text-terracotta">-{formatINR(c.amount)}</dd>
                      </div>
                    ))}
                    <div className="flex justify-between border-t border-forest/10 pt-2 font-bold text-terracotta">
                      <dt>Total Business Expenses</dt>
                      <dd>-{formatINR(data.profitAndLoss.totalActualExpenses)}</dd>
                    </div>

                    <div className="flex justify-between border-t-2 border-forest/20 pt-3 text-lg font-bold">
                      <dt className="text-ink">Estimated Net Operating Profit</dt>
                      <dd
                        className={
                          data.profitAndLoss.estimatedNetProfit >= 0
                            ? "text-forest"
                            : "text-red-700"
                        }
                      >
                        {formatINR(data.profitAndLoss.estimatedNetProfit)} (
                        {data.profitAndLoss.estimatedProfitMarginPct}%)
                      </dd>
                    </div>
                  </dl>
                </section>

                <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                  <div className="flex items-center justify-between border-b border-forest/10 pb-3">
                    <h3 className="font-display text-xl font-semibold text-ink">
                      Expense Entries ({data.expenseReport.items.length})
                    </h3>
                    <a
                      href={exportUrlFor("expenses")}
                      download
                      className="inline-flex items-center gap-1.5 rounded-xl border border-forest/20 px-3 py-1.5 text-xs font-bold text-forest hover:bg-forest hover:text-oat"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Export Expenses CSV
                    </a>
                  </div>

                  {data.expenseReport.items.length === 0 ? (
                    <div className="py-10">
                      <EmptyState
                        icon={<Receipt className="h-6 w-6" aria-hidden="true" />}
                        title="No expenses recorded in this period"
                        description="Record business expenses under Expenses & P&L to include them in P&L reports."
                      />
                    </div>
                  ) : (
                    <div className="mt-4 max-h-80 divide-y divide-forest/10 overflow-y-auto text-xs">
                      {data.expenseReport.items.map((e) => (
                        <div key={e.id} className="flex items-center justify-between gap-2 py-2.5">
                          <div>
                            <p className="font-bold text-ink">{e.title}</p>
                            <p className="text-[11px] text-ink-muted">
                              {e.expenseDate} · {e.category}
                              {e.vendorName ? ` · ${e.vendorName}` : ""}
                            </p>
                          </div>
                          <span className="font-bold text-terracotta">{formatINR(e.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* TAB 7: Inventory Consumption */}
            {activeTab === "inventory" && (
              <section className="mt-6 rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-forest/10 pb-4">
                  <div>
                    <h3 className="font-display text-xl font-semibold text-ink">
                      Inventory Consumption &amp; Wastage Report
                    </h3>
                    <p className="text-xs text-ink-muted">
                      Aggregated from recorded kitchen stock movements in period
                    </p>
                  </div>
                  <a
                    href={exportUrlFor("inventory-consumption")}
                    download
                    className="inline-flex items-center gap-1.5 rounded-xl border border-forest/20 px-3 py-1.5 text-xs font-bold text-forest hover:bg-forest hover:text-oat"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Export CSV
                  </a>
                </div>

                {data.inventoryConsumption.length === 0 ? (
                  <div className="py-10">
                    <EmptyState
                      icon={<Boxes className="h-6 w-6" aria-hidden="true" />}
                      title="No inventory stock movements in this range"
                      description="Stock additions, consumption, adjustments, and wastage logged in Inventory will appear here."
                    />
                  </div>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-forest/10 bg-oat/50 uppercase text-ink-muted">
                        <tr>
                          <th className="px-4 py-3">Ingredient</th>
                          <th className="px-3 py-3 text-right">Consumed</th>
                          <th className="px-3 py-3 text-right">Wastage</th>
                          <th className="px-3 py-3 text-right">Restocked</th>
                          <th className="px-3 py-3 text-right">Current Stock</th>
                          <th className="px-3 py-3 text-right">Consumed Value</th>
                          <th className="px-4 py-3 text-right">Wastage Cost</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-forest/10">
                        {data.inventoryConsumption.map((i) => (
                          <tr key={i.ingredientId}>
                            <td className="px-4 py-3">
                              <p className="font-bold text-ink">{i.name}</p>
                              <p className="text-[11px] text-ink-muted">{i.category}</p>
                            </td>
                            <td className="px-3 py-3 text-right font-semibold">
                              {i.consumedQty} {i.unit.toLowerCase()}
                            </td>
                            <td className="px-3 py-3 text-right text-terracotta">
                              {i.wastageQty} {i.unit.toLowerCase()}
                            </td>
                            <td className="px-3 py-3 text-right text-emerald-700">
                              +{i.addedQty} {i.unit.toLowerCase()}
                            </td>
                            <td className="px-3 py-3 text-right">
                              <span
                                className={i.isLowStock ? "font-bold text-red-700" : "text-ink"}
                              >
                                {i.currentStock} {i.unit.toLowerCase()}
                              </span>
                            </td>
                            <td className="px-3 py-3 text-right font-semibold">
                              {formatINR(i.estimatedConsumedValue)}
                            </td>
                            <td className="px-4 py-3 text-right font-bold text-terracotta">
                              {formatINR(i.wastageCost)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </Container>
    </div>
  );
}
