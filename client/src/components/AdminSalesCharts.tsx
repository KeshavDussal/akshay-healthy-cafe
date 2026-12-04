import { BarChart3, PieChart } from "lucide-react";
import { useState } from "react";
import type { AdminDashboardResponse, DailySalesPoint } from "../types/adminDashboard";

interface AdminSalesChartsProps {
  dailySales: DailySalesPoint[];
  rangeSummary: AdminDashboardResponse["rangeSummary"];
  startDate: string;
  endDate: string;
  revenuePolicyNote: string;
}

function formatCompactINR(amount: number): string {
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
  if (amount >= 1000) return `₹${(amount / 1000).toFixed(amount >= 10000 ? 0 : 1)}k`;
  return `₹${amount}`;
}

export default function AdminSalesCharts({
  dailySales,
  rangeSummary,
  startDate,
  endDate,
  revenuePolicyNote,
}: AdminSalesChartsProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const maxRevenue = Math.max(...dailySales.map((d) => d.revenue), 0);
  const yAxisMax = maxRevenue > 0 ? Math.ceil((maxRevenue * 1.15) / 100) * 100 : 1000;
  const maxOrders = Math.max(...dailySales.map((d) => d.orderCount), 1);

  const activePoint =
    hoveredIndex !== null && dailySales[hoveredIndex]
      ? dailySales[hoveredIndex]
      : (dailySales[dailySales.length - 1] ?? null);

  const labelStep =
    dailySales.length <= 10 ? 1 : dailySales.length <= 20 ? 3 : Math.ceil(dailySales.length / 7);

  const totalOrdersObserved =
    rangeSummary.completedCount + rangeSummary.pendingCount + rangeSummary.cancelledOrRejectedCount;

  const statusBars = [
    {
      label: "Delivered / Completed",
      count: rangeSummary.completedCount,
      barClass: "bg-forest",
      badgeClass: "text-forest",
    },
    {
      label: "Active / Pending Kitchen",
      count: rangeSummary.pendingCount,
      barClass: "bg-amber-500",
      badgeClass: "text-amber-800",
    },
    {
      label: "Cancelled / Rejected (Excluded)",
      count: rangeSummary.cancelledOrRejectedCount,
      barClass: "bg-red-500",
      badgeClass: "text-red-700",
    },
  ];

  const totalPaymentCount =
    rangeSummary.paidOrdersCount +
    rangeSummary.pendingPaymentOrdersCount +
    rangeSummary.failedOrRefundedOrdersCount;

  const paymentBars = [
    {
      label: "Paid (Settled)",
      count: rangeSummary.paidOrdersCount,
      barClass: "bg-emerald-600",
    },
    {
      label: "Pending COD / UPI on Delivery",
      count: rangeSummary.pendingPaymentOrdersCount,
      barClass: "bg-teal-500",
    },
    {
      label: "Failed / Refunded (Excluded)",
      count: rangeSummary.failedOrRefundedOrdersCount,
      barClass: "bg-red-500",
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Daily Sales & Orders Bar Chart */}
      <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm xl:col-span-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-forest/10 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-forest" aria-hidden="true" />
              <h2 className="font-display text-xl font-semibold text-ink">
                Daily Sales &amp; Order Volume
              </h2>
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              {startDate} to {endDate} · {revenuePolicyNote}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 text-ink">
              <span className="h-2.5 w-2.5 rounded-sm bg-forest" />
              Eligible Sales (₹)
            </span>
            <span className="inline-flex items-center gap-1.5 text-ink-muted">
              <span className="h-2.5 w-2.5 rounded-sm bg-terracotta" />
              Collected Paid (₹)
            </span>
          </div>
        </div>

        {/* Selected / Hovered Day Readout */}
        {activePoint && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-oat/70 px-4 py-2.5 text-xs">
            <span className="font-bold text-ink">
              {activePoint.date} ({activePoint.label})
            </span>
            <div className="flex flex-wrap items-center gap-4">
              <span>
                Sales:{" "}
                <strong className="text-forest">
                  ₹{activePoint.revenue.toLocaleString("en-IN")}
                </strong>
              </span>
              <span>
                Paid:{" "}
                <strong className="text-terracotta">
                  ₹{activePoint.collectedRevenue.toLocaleString("en-IN")}
                </strong>
              </span>
              <span>
                Orders: <strong className="text-ink">{activePoint.orderCount}</strong>
              </span>
              {activePoint.cancelledCount > 0 && (
                <span className="text-red-700">
                  Cancelled: <strong>{activePoint.cancelledCount}</strong>
                </span>
              )}
            </div>
          </div>
        )}

        {/* Responsive Labeled Chart */}
        {dailySales.length === 0 ? (
          <p className="py-12 text-center text-sm text-ink-muted">
            No calendar days available in the selected range.
          </p>
        ) : (
          <div className="mt-5">
            <div className="flex gap-3">
              {/* Y-Axis Labels */}
              <div
                aria-hidden="true"
                className="flex h-52 w-12 shrink-0 flex-col justify-between pb-6 text-right text-[11px] font-medium text-ink-muted"
              >
                <span>{formatCompactINR(yAxisMax)}</span>
                <span>{formatCompactINR(Math.round(yAxisMax * 0.66))}</span>
                <span>{formatCompactINR(Math.round(yAxisMax * 0.33))}</span>
                <span>₹0</span>
              </div>

              {/* Bars Area */}
              <div className="relative flex-1">
                {/* Horizontal grid lines */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between"
                >
                  {[0, 1, 2, 3].map((line) => (
                    <div key={line} className="border-t border-dashed border-forest/15" />
                  ))}
                </div>

                <div
                  className="relative flex h-52 items-end gap-1.5 pb-6"
                  role="img"
                  aria-label={`Daily sales bar chart from ${startDate} to ${endDate} totaling ₹${rangeSummary.revenue} across ${rangeSummary.ordersCount} orders`}
                >
                  {dailySales.map((point, idx) => {
                    const heightPct =
                      point.revenue > 0
                        ? Math.max(6, Math.round((point.revenue / yAxisMax) * 100))
                        : 2;
                    const paidHeightPct =
                      point.revenue > 0 && point.collectedRevenue > 0
                        ? Math.round((point.collectedRevenue / point.revenue) * 100)
                        : 0;
                    const showLabel = idx % labelStep === 0 || idx === dailySales.length - 1;
                    const isHovered = hoveredIndex === idx;

                    return (
                      <div
                        key={point.date}
                        onMouseEnter={() => setHoveredIndex(idx)}
                        onMouseLeave={() => setHoveredIndex(null)}
                        className="group relative flex h-full flex-1 flex-col items-center justify-end"
                      >
                        {/* Order count micro-dot/label on hover or low-density views */}
                        {(isHovered || (dailySales.length <= 10 && point.orderCount > 0)) && (
                          <span className="mb-1 text-[10px] font-bold text-ink-muted">
                            {point.orderCount}
                          </span>
                        )}

                        <div
                          title={`${point.label}: ₹${point.revenue} (${point.orderCount} orders)`}
                          style={{ height: `${heightPct}%` }}
                          className={`relative w-full max-w-[34px] overflow-hidden rounded-t-lg transition-all ${
                            point.revenue > 0
                              ? isHovered
                                ? "bg-forest-dark ring-2 ring-forest/30"
                                : "bg-forest/85 hover:bg-forest"
                              : "bg-forest/10"
                          }`}
                        >
                          {paidHeightPct > 0 && (
                            <div
                              style={{ height: `${paidHeightPct}%` }}
                              className="absolute inset-x-0 bottom-0 bg-terracotta/85"
                            />
                          )}
                        </div>

                        {showLabel && (
                          <span className="absolute -bottom-0.5 whitespace-nowrap text-[10px] font-medium text-ink-muted">
                            {point.label}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {maxRevenue === 0 && (
              <p className="mt-2 text-center text-xs text-ink-muted">
                No eligible sales recorded in this date range yet (0 orders or excluded payments).
              </p>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-forest/10 pt-3 text-xs text-ink-muted">
              <span>
                Range Sales:{" "}
                <strong className="text-ink">
                  ₹{rangeSummary.revenue.toLocaleString("en-IN")}
                </strong>{" "}
                ({rangeSummary.ordersCount} orders)
              </span>
              <span>Peak daily volume: {maxOrders} order(s)</span>
            </div>
          </div>
        )}
      </section>

      {/* Order Status & Payment Eligibility Breakdown */}
      <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm xl:col-span-4">
        <div className="flex items-center gap-2 border-b border-forest/10 pb-4">
          <PieChart className="h-5 w-5 text-terracotta" aria-hidden="true" />
          <div>
            <h2 className="font-display text-xl font-semibold text-ink">Order &amp; Payment Mix</h2>
            <p className="text-xs text-ink-muted">
              Selected range fulfillment &amp; payment states
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
              Fulfillment Status ({totalOrdersObserved} total)
            </p>
            <div className="mt-3 space-y-3">
              {statusBars.map((row) => {
                const pct =
                  totalOrdersObserved > 0 ? Math.round((row.count / totalOrdersObserved) * 100) : 0;
                return (
                  <div key={row.label}>
                    <div className="flex justify-between text-xs font-medium">
                      <span className="text-ink">{row.label}</span>
                      <span className={`font-bold ${row.badgeClass}`}>
                        {row.count} ({pct}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-oat-warm">
                      <div style={{ width: `${pct}%` }} className={`h-full ${row.barClass}`} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="border-t border-forest/10 pt-4">
            <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
              Payment Status ({totalPaymentCount} orders)
            </p>
            <div className="mt-3 space-y-3">
              {paymentBars.map((row) => {
                const pct =
                  totalPaymentCount > 0 ? Math.round((row.count / totalPaymentCount) * 100) : 0;
                return (
                  <div key={row.label}>
                    <div className="flex justify-between text-xs font-medium">
                      <span className="text-ink">{row.label}</span>
                      <span className="font-bold text-ink">
                        {row.count} ({pct}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-oat-warm">
                      <div style={{ width: `${pct}%` }} className={`h-full ${row.barClass}`} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {rangeSummary.excludedAmount > 0 && (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-900">
              <strong>Excluded from Revenue:</strong> ₹
              {rangeSummary.excludedAmount.toLocaleString("en-IN")} across failed, refunded, or
              cancelled/rejected orders.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
