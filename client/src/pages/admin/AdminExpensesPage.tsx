import {
  BarChart3,
  Calculator,
  Calendar,
  Download,
  Edit3,
  ExternalLink,
  IndianRupee,
  Plus,
  Receipt,
  Search,
  ShieldCheck,
  Trash2,
  TrendingUp,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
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
  createAdminExpense,
  deleteAdminExpense,
  fetchAdminExpenses,
  updateAdminExpense,
  uploadExpenseReceiptImage,
  upsertProductCostProfile,
} from "../../lib/adminExpensesApi";
import type {
  AdminExpensesDashboardResponse,
  BusinessExpenseRecord,
  ExpenseCategory,
  ExpenseDatePreset,
  ExpenseFormPayload,
  ProductProfitabilityRow,
} from "../../types/adminExpenses";

const CATEGORY_ORDER: ExpenseCategory[] = [
  "INGREDIENTS",
  "PACKAGING",
  "PREPARATION",
  "DELIVERY",
  "MARKETING",
  "UTILITIES_RENT",
  "OTHER",
];

const CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  INGREDIENTS: "bg-emerald-100 text-emerald-900",
  PACKAGING: "bg-amber-100 text-amber-900",
  PREPARATION: "bg-orange-100 text-orange-900",
  DELIVERY: "bg-blue-100 text-blue-900",
  MARKETING: "bg-purple-100 text-purple-900",
  UTILITIES_RENT: "bg-slate-200 text-slate-900",
  OTHER: "bg-gray-200 text-gray-800",
};

function getTodayIso(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

interface ExpenseFormState {
  title: string;
  category: ExpenseCategory;
  amount: string;
  expenseDate: string;
  description: string;
  vendorName: string;
  paymentMethod: string;
  receiptUrl: string;
  receiptReference: string;
}

function makeEmptyExpenseForm(): ExpenseFormState {
  return {
    title: "",
    category: "INGREDIENTS",
    amount: "",
    expenseDate: getTodayIso(),
    description: "",
    vendorName: "",
    paymentMethod: "UPI",
    receiptUrl: "",
    receiptReference: "",
  };
}

function expenseToForm(exp: BusinessExpenseRecord): ExpenseFormState {
  return {
    title: exp.title,
    category: exp.category,
    amount: String(exp.amount),
    expenseDate: exp.expenseDate,
    description: exp.description ?? "",
    vendorName: exp.vendorName ?? "",
    paymentMethod: exp.paymentMethod ?? "UPI",
    receiptUrl: exp.receiptUrl ?? "",
    receiptReference: exp.receiptReference ?? "",
  };
}

export default function AdminExpensesPage() {
  const { toast } = useToast();

  const [data, setData] = useState<AdminExpensesDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<"expenses" | "profitability" | "report">("expenses");

  const [preset, setPreset] = useState<ExpenseDatePreset>("30d");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"ALL" | ExpenseCategory>("ALL");
  const [search, setSearch] = useState("");

  // Expense Modal
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<BusinessExpenseRecord | null>(null);
  const [expForm, setExpForm] = useState<ExpenseFormState>(makeEmptyExpenseForm);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [savingExpense, setSavingExpense] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Product Cost Profile Modal
  const [editingProduct, setEditingProduct] = useState<ProductProfitabilityRow | null>(null);
  const [costForm, setCostForm] = useState({
    ingredientCost: "0",
    packagingCost: "0",
    preparationCost: "0",
    deliveryAllocation: "0",
    otherCost: "0",
    notes: "",
  });
  const [savingCost, setSavingCost] = useState(false);

  const loadData = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchAdminExpenses({
      preset,
      startDate: preset === "custom" && customStart ? customStart : undefined,
      endDate: preset === "custom" && customEnd ? customEnd : undefined,
      category: categoryFilter,
      search,
    })
      .then((res) => setData(res))
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to load expenses and margins.");
      })
      .finally(() => setLoading(false));
  }, [preset, customStart, customEnd, categoryFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateExpense = () => {
    setEditingExpense(null);
    setExpForm(makeEmptyExpenseForm());
    setExpenseModalOpen(true);
  };

  const openEditExpense = (exp: BusinessExpenseRecord) => {
    setEditingExpense(exp);
    setExpForm(expenseToForm(exp));
    setExpenseModalOpen(true);
  };

  const handleReceiptFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Receipt image must be smaller than 5 MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUri = typeof reader.result === "string" ? reader.result : "";
      if (!dataUri) return;
      setUploadingReceipt(true);
      try {
        const res = await uploadExpenseReceiptImage(dataUri);
        setExpForm((p) => ({ ...p, receiptUrl: res.receiptUrl }));
        toast.success(res.message);
      } catch (err: unknown) {
        toast.error(
          err instanceof Error
            ? err.message
            : "Receipt upload failed. You can still paste a receipt link or reference."
        );
      } finally {
        setUploadingReceipt(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveExpense = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const amount = Number(expForm.amount);
    if (!Number.isInteger(amount) || amount < 1) {
      toast.error("Expense amount must be at least ₹1.");
      return;
    }

    const payload: ExpenseFormPayload = {
      title: expForm.title.trim(),
      category: expForm.category,
      amount,
      expenseDate: expForm.expenseDate,
      description: expForm.description.trim() || null,
      vendorName: expForm.vendorName.trim() || null,
      paymentMethod: expForm.paymentMethod.trim() || null,
      receiptUrl: expForm.receiptUrl.trim() || null,
      receiptReference: expForm.receiptReference.trim() || null,
    };

    setSavingExpense(true);
    try {
      if (editingExpense) {
        const res = await updateAdminExpense(editingExpense.id, payload);
        toast.success(res.message);
      } else {
        const res = await createAdminExpense(payload);
        toast.success(res.message);
      }
      setExpenseModalOpen(false);
      loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save expense.");
    } finally {
      setSavingExpense(false);
    }
  };

  const handleDeleteExpense = async (exp: BusinessExpenseRecord) => {
    setDeletingId(exp.id);
    try {
      const res = await deleteAdminExpense(exp.id);
      toast.success(res.message);
      loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not delete expense.");
    } finally {
      setDeletingId(null);
    }
  };

  const openCostModal = (row: ProductProfitabilityRow) => {
    setEditingProduct(row);
    setCostForm({
      ingredientCost: String(row.ingredientCost),
      packagingCost: String(row.packagingCost),
      preparationCost: String(row.preparationCost),
      deliveryAllocation: String(row.deliveryAllocation),
      otherCost: String(row.otherCost),
      notes: row.notes ?? "",
    });
  };

  const liveModalCostPreview = useMemo(() => {
    if (!editingProduct) return null;
    const ing = Math.max(0, Number(costForm.ingredientCost) || 0);
    const pkg = Math.max(0, Number(costForm.packagingCost) || 0);
    const prep = Math.max(0, Number(costForm.preparationCost) || 0);
    const del = Math.max(0, Number(costForm.deliveryAllocation) || 0);
    const other = Math.max(0, Number(costForm.otherCost) || 0);
    const totalCost = ing + pkg + prep + del + other;
    const contribution = editingProduct.sellingPrice - totalCost;
    const marginPct =
      editingProduct.sellingPrice > 0
        ? Math.round((contribution / editingProduct.sellingPrice) * 1000) / 10
        : 0;
    return { totalCost, contribution, marginPct };
  }, [editingProduct, costForm]);

  const handleSaveCostProfile = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingProduct) return;

    setSavingCost(true);
    try {
      const res = await upsertProductCostProfile(editingProduct.productId, {
        ingredientCost: Math.max(0, Number(costForm.ingredientCost) || 0),
        packagingCost: Math.max(0, Number(costForm.packagingCost) || 0),
        preparationCost: Math.max(0, Number(costForm.preparationCost) || 0),
        deliveryAllocation: Math.max(0, Number(costForm.deliveryAllocation) || 0),
        otherCost: Math.max(0, Number(costForm.otherCost) || 0),
        notes: costForm.notes.trim() || null,
      });
      toast.success(res.message);
      setEditingProduct(null);
      loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not save product cost profile.");
    } finally {
      setSavingCost(false);
    }
  };

  const avgProductMargin = useMemo(() => {
    if (!data) return 0;
    const configured = data.productProfitability.filter((p) => p.hasCostProfile);
    if (configured.length === 0) return 0;
    const sum = configured.reduce((acc, p) => acc + p.profitMarginPct, 0);
    return Math.round((sum / configured.length) * 10) / 10;
  }, [data]);

  const handleDownloadCsv = () => {
    if (!data) return;
    const lines = [
      [
        "Date",
        "Recognized Revenue (INR)",
        "Actual Expenses (INR)",
        "Net Operating Profit (INR)",
      ].join(","),
      ...data.report.actualLedger.dailySeries.map((d) =>
        [d.date, d.revenue, d.expenses, d.netOperatingProfit].join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `akshav-expense-report-${data.dateRange.startDate}-to-${data.dateRange.endDate}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-oat py-8 sm:py-10">
      <Container size="lg">
        <AdminHeader />

        {/* Header Row */}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-ink">
              Expenses &amp; Product Profitability
            </h2>
            <p className="mt-0.5 text-sm text-ink-muted">
              Record actual business outlays and configure per-product unit cost models separately
              to calculate contribution &amp; profit margins without double counting.
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={openCreateExpense}
          >
            Record Expense
          </Button>
        </div>

        {/* Accounting Separation Callout */}
        <div className="mt-5 flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-950">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-800" aria-hidden="true" />
          <p>
            <strong>Separate Ledgers — Zero Double Counting:</strong> Actual cash outflows recorded
            in <em>Business Expenses</em> drive your Date-Based Operating P&amp;L. Per-dish{" "}
            <em>Estimated Product Costs</em> (Ingredients, Packaging, Prep, Delivery Allocation
            &amp; Other) evaluate individual menu margins independently and are never added on top
            of actual expenses.
          </p>
        </div>

        {/* Date Filter Bar */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-forest/15 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["7d", "Last 7 Days"],
                ["30d", "Last 30 Days"],
                ["month", "This Month"],
                ["all", "All Time"],
                ["custom", "Custom Dates"],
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
              <div className="flex items-center gap-2 pl-2">
                <input
                  type="date"
                  aria-label="Report start date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="rounded-lg border border-forest/20 px-2.5 py-1 text-xs"
                />
                <span className="text-xs text-ink-muted">to</span>
                <input
                  type="date"
                  aria-label="Report end date"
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

        {/* KPI Strip */}
        {data && (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-forest/15 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-ink-muted">
                <span>Recognized Revenue</span>
                <TrendingUp className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-3xl font-bold text-ink">
                ₹{data.report.actualLedger.recognizedRevenue.toLocaleString("en-IN")}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {data.report.actualLedger.validOrdersCount} valid orders in period
              </p>
            </div>

            <div className="rounded-2xl border border-forest/15 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-ink-muted">
                <span>Actual Business Expenses</span>
                <Receipt className="h-4 w-4 text-terracotta" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-3xl font-bold text-terracotta">
                ₹{data.report.actualLedger.totalActualExpenses.toLocaleString("en-IN")}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {data.report.actualLedger.expenseCount} recorded expense entries
              </p>
            </div>

            <div className="rounded-2xl border border-forest/15 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-ink-muted">
                <span>Actual Net Profit</span>
                <IndianRupee className="h-4 w-4 text-forest" aria-hidden="true" />
              </div>
              <p
                className={`mt-2 font-display text-3xl font-bold ${
                  data.report.actualLedger.netOperatingProfit >= 0 ? "text-forest" : "text-red-700"
                }`}
              >
                ₹{data.report.actualLedger.netOperatingProfit.toLocaleString("en-IN")}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                Operating Margin: {data.report.actualLedger.operatingMarginPct}%
              </p>
            </div>

            <div className="rounded-2xl border border-forest/15 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-ink-muted">
                <span>Avg Unit Margin (Est.)</span>
                <Calculator className="h-4 w-4 text-forest" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-3xl font-bold text-ink">{avgProductMargin}%</p>
              <p className="mt-1 text-xs text-ink-muted">Separate per-product cost benchmark</p>
            </div>
          </div>
        )}

        {/* Section Tabs */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-forest/15 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["expenses", `Business Expenses (${data?.expenses.length ?? 0})`],
                [
                  "profitability",
                  `Product Profitability (${data?.productProfitability.length ?? 0})`,
                ],
                ["report", "Date-Based P&L Report"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                  activeTab === key
                    ? "bg-forest text-oat"
                    : "border border-forest/15 bg-oat/40 text-ink-muted hover:text-forest"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {activeTab === "expenses" && (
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
                  placeholder="Search title, vendor, receipt..."
                  className="w-full rounded-xl border border-forest/20 bg-oat/40 py-2 pl-8 pr-3 text-xs text-ink focus:border-forest focus:outline-none"
                />
              </div>

              <select
                aria-label="Filter expenses by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as "ALL" | ExpenseCategory)}
                className="rounded-xl border border-forest/20 bg-white px-3 py-2 text-xs font-semibold text-ink"
              >
                <option value="ALL">All Categories</option>
                {CATEGORY_ORDER.map((cat) => (
                  <option key={cat} value={cat}>
                    {data?.categoryMeta[cat]?.label ?? cat}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Main Content */}
        {loading ? (
          <div className="mt-6 space-y-4">
            <Skeleton className="h-40 rounded-3xl" />
            <Skeleton className="h-40 rounded-3xl" />
          </div>
        ) : error ? (
          <div className="mt-6">
            <ErrorState title="Could not load expense data" message={error} onRetry={loadData} />
          </div>
        ) : !data ? null : activeTab === "expenses" ? (
          data.expenses.length === 0 ? (
            <div className="mt-6">
              <EmptyState
                icon={<Receipt className="h-7 w-7" aria-hidden="true" />}
                title="No business expenses recorded in this period"
                description="Log ingredient, packaging, kitchen preparation, delivery, or utility expenses with optional receipts."
                action={
                  <Button
                    type="button"
                    variant="primary"
                    leftIcon={<Plus className="h-4 w-4" />}
                    onClick={openCreateExpense}
                  >
                    Record Expense
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="mt-6 space-y-3">
              {data.expenses.map((exp) => (
                <article
                  key={exp.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-forest/15 bg-white p-5 shadow-sm"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          CATEGORY_COLORS[exp.category]
                        }`}
                      >
                        {data.categoryMeta[exp.category]?.label ?? exp.category}
                      </span>
                      <span className="text-xs font-semibold text-ink-muted">
                        {exp.expenseDate}
                      </span>
                      {exp.paymentMethod && (
                        <span className="rounded bg-oat px-2 py-0.5 text-[11px] font-medium text-ink">
                          {exp.paymentMethod}
                        </span>
                      )}
                      {exp.receiptReference && (
                        <span className="font-mono text-[11px] text-ink-muted">
                          Ref: {exp.receiptReference}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 font-display text-lg font-bold text-ink">{exp.title}</h3>
                    {(exp.vendorName || exp.description) && (
                      <p className="mt-0.5 text-xs text-ink-muted">
                        {exp.vendorName ? `${exp.vendorName} · ` : ""}
                        {exp.description}
                      </p>
                    )}
                    {exp.receiptUrl && (
                      <a
                        href={exp.receiptUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-forest underline"
                      >
                        View Receipt <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-display text-2xl font-bold text-terracotta">
                      ₹{exp.amount.toLocaleString("en-IN")}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                      onClick={() => openEditExpense(exp)}
                    >
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      loading={deletingId === exp.id}
                      className="text-red-700 hover:bg-red-50"
                      onClick={() => void handleDeleteExpense(exp)}
                      aria-label={`Delete ${exp.title}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          )
        ) : activeTab === "profitability" ? (
          <div className="mt-6 overflow-hidden rounded-3xl border border-forest/15 bg-white shadow-sm">
            <div className="border-b border-forest/10 bg-oat/50 px-5 py-3 text-xs text-ink-muted">
              Formula: <strong>Selling Price</strong> − <strong>Ingredients</strong> −{" "}
              <strong>Packaging</strong> − <strong>Preparation</strong> −{" "}
              <strong>Delivery Allocation</strong> − <strong>Other Costs</strong> ={" "}
              <strong>Estimated Contribution &amp; Margin %</strong>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-forest/10 bg-white text-[11px] uppercase tracking-wider text-ink-muted">
                  <tr>
                    <th className="px-4 py-3">Dish</th>
                    <th className="px-3 py-3 text-right">Selling Price</th>
                    <th className="px-3 py-3 text-right">Ingredients</th>
                    <th className="px-3 py-3 text-right">Packaging</th>
                    <th className="px-3 py-3 text-right">Prep</th>
                    <th className="px-3 py-3 text-right">Delivery Alloc.</th>
                    <th className="px-3 py-3 text-right">Other</th>
                    <th className="px-3 py-3 text-right">Total Cost</th>
                    <th className="px-3 py-3 text-right">Est. Contribution</th>
                    <th className="px-3 py-3 text-right">Margin %</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-forest/10">
                  {data.productProfitability.map((row) => {
                    const marginBadge =
                      row.profitMarginPct >= 35
                        ? "bg-emerald-100 text-emerald-900"
                        : row.profitMarginPct >= 15
                          ? "bg-amber-100 text-amber-900"
                          : "bg-red-100 text-red-900";

                    return (
                      <tr key={row.productId} className="hover:bg-oat/30">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5 font-bold text-ink">
                            <DietBadge dietType={row.dietType as "VEG" | "NON_VEG"} />
                            <span>{row.productName}</span>
                          </div>
                          <span className="text-[11px] text-ink-muted">{row.categoryName}</span>
                        </td>
                        <td className="px-3 py-3 text-right font-bold text-ink">
                          ₹{row.sellingPrice}
                        </td>
                        <td className="px-3 py-3 text-right">₹{row.ingredientCost}</td>
                        <td className="px-3 py-3 text-right">₹{row.packagingCost}</td>
                        <td className="px-3 py-3 text-right">₹{row.preparationCost}</td>
                        <td className="px-3 py-3 text-right">₹{row.deliveryAllocation}</td>
                        <td className="px-3 py-3 text-right">₹{row.otherCost}</td>
                        <td className="px-3 py-3 text-right font-semibold text-terracotta">
                          ₹{row.totalEstimatedCost}
                        </td>
                        <td
                          className={`px-3 py-3 text-right font-bold ${
                            row.estimatedContribution >= 0 ? "text-forest" : "text-red-700"
                          }`}
                        >
                          ₹{row.estimatedContribution}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <span className={`rounded-full px-2 py-0.5 font-bold ${marginBadge}`}>
                            {row.profitMarginPct}%
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => openCostModal(row)}
                          >
                            Edit Costs
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* Date-Based Expense & P&L Report Tab */
          <div className="mt-6 space-y-6">
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Category Breakdown */}
              <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between border-b border-forest/10 pb-3">
                  <h3 className="flex items-center gap-2 font-display text-xl font-semibold text-ink">
                    <BarChart3 className="h-5 w-5 text-forest" aria-hidden="true" />
                    Actual Expenses by Category
                  </h3>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    leftIcon={<Download className="h-3.5 w-3.5" />}
                    onClick={handleDownloadCsv}
                  >
                    Export CSV
                  </Button>
                </div>
                <div className="mt-4 space-y-3">
                  {data.report.actualLedger.categoryBreakdown.map((cat) => (
                    <div key={cat.category} className="text-xs">
                      <div className="flex justify-between font-semibold text-ink">
                        <span>
                          {cat.label} ({cat.count})
                        </span>
                        <span>
                          ₹{cat.amount.toLocaleString("en-IN")} ({cat.sharePct}%)
                        </span>
                      </div>
                      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-oat">
                        <div
                          className="h-full rounded-full bg-terracotta"
                          style={{ width: `${Math.min(100, cat.sharePct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Unit Economics Separate Benchmark */}
              <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                <h3 className="font-display text-xl font-semibold text-ink">
                  Estimated Product Benchmark (Separate Ledger)
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  {data.report.estimatedProductUnitBenchmark.note}
                </p>

                <dl className="mt-4 space-y-3 border-t border-forest/10 pt-4 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-ink-muted">Units Ordered with Cost Profiles</dt>
                    <dd className="font-bold text-ink">
                      {data.report.estimatedProductUnitBenchmark.unitsSoldWithCostProfile} units
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-ink-muted">Order Item Sales Covered</dt>
                    <dd className="font-bold text-ink">
                      ₹
                      {data.report.estimatedProductUnitBenchmark.revenueCoveredByCostProfiles.toLocaleString(
                        "en-IN"
                      )}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-ink-muted">Est. Unit Costs (Benchmark Only)</dt>
                    <dd className="font-bold text-terracotta">
                      ₹
                      {data.report.estimatedProductUnitBenchmark.estimatedTotalProductCosts.toLocaleString(
                        "en-IN"
                      )}
                    </dd>
                  </div>
                  <div className="flex justify-between border-t border-forest/10 pt-3">
                    <dt className="font-semibold text-ink">Est. Product Contribution</dt>
                    <dd className="font-bold text-forest">
                      ₹
                      {data.report.estimatedProductUnitBenchmark.estimatedTotalContribution.toLocaleString(
                        "en-IN"
                      )}{" "}
                      ({data.report.estimatedProductUnitBenchmark.estimatedAverageMarginPct}%)
                    </dd>
                  </div>
                </dl>
              </section>
            </div>

            {/* Daily Series */}
            <section className="overflow-hidden rounded-3xl border border-forest/15 bg-white shadow-sm">
              <div className="border-b border-forest/10 px-6 py-4">
                <h3 className="font-display text-lg font-semibold text-ink">
                  Daily Cash Revenue vs. Actual Expenses
                </h3>
              </div>
              {data.report.actualLedger.dailySeries.length === 0 ? (
                <p className="p-6 text-center text-sm text-ink-muted">
                  No orders or recorded expenses found in this date range.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-forest/10 bg-oat/50 uppercase text-ink-muted">
                      <tr>
                        <th className="px-5 py-3">Date</th>
                        <th className="px-5 py-3 text-right">Recognized Revenue</th>
                        <th className="px-5 py-3 text-right">Actual Expenses</th>
                        <th className="px-5 py-3 text-right">Net Operating Profit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-forest/10">
                      {data.report.actualLedger.dailySeries.map((day) => (
                        <tr key={day.date}>
                          <td className="px-5 py-3 font-semibold text-ink">{day.date}</td>
                          <td className="px-5 py-3 text-right text-ink">
                            ₹{day.revenue.toLocaleString("en-IN")}
                          </td>
                          <td className="px-5 py-3 text-right text-terracotta">
                            ₹{day.expenses.toLocaleString("en-IN")}
                          </td>
                          <td
                            className={`px-5 py-3 text-right font-bold ${
                              day.netOperatingProfit >= 0 ? "text-forest" : "text-red-700"
                            }`}
                          >
                            ₹{day.netOperatingProfit.toLocaleString("en-IN")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </Container>

      {/* Record / Edit Business Expense Modal */}
      <Modal
        open={expenseModalOpen}
        onClose={() => !savingExpense && setExpenseModalOpen(false)}
        title={editingExpense ? `Edit Expense: ${editingExpense.title}` : "Record Business Expense"}
        size="lg"
      >
        <form onSubmit={(e) => void handleSaveExpense(e)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Expense Title *"
              required
              placeholder="e.g. Organic Avocado Crate"
              value={expForm.title}
              onChange={(e) => setExpForm((p) => ({ ...p, title: e.target.value }))}
            />
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted">
                Expense Category *
              </label>
              <select
                value={expForm.category}
                onChange={(e) =>
                  setExpForm((p) => ({ ...p, category: e.target.value as ExpenseCategory }))
                }
                className="w-full rounded-xl border border-forest/20 bg-white px-3 py-2.5 text-sm font-semibold text-ink"
              >
                {CATEGORY_ORDER.map((cat) => (
                  <option key={cat} value={cat}>
                    {data?.categoryMeta[cat]?.label ?? cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="Amount (₹) *"
              type="number"
              min={1}
              required
              value={expForm.amount}
              onChange={(e) => setExpForm((p) => ({ ...p, amount: e.target.value }))}
            />
            <Input
              label="Expense Date *"
              type="date"
              required
              value={expForm.expenseDate}
              onChange={(e) => setExpForm((p) => ({ ...p, expenseDate: e.target.value }))}
            />
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted">
                Payment Mode
              </label>
              <select
                value={expForm.paymentMethod}
                onChange={(e) => setExpForm((p) => ({ ...p, paymentMethod: e.target.value }))}
                className="w-full rounded-xl border border-forest/20 bg-white px-3 py-2.5 text-sm text-ink"
              >
                <option value="UPI">UPI</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="CASH">Cash</option>
                <option value="CARD">Card</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Vendor / Supplier Name"
              placeholder="Optional vendor"
              value={expForm.vendorName}
              onChange={(e) => setExpForm((p) => ({ ...p, vendorName: e.target.value }))}
            />
            <Input
              label="Receipt / Invoice Ref #"
              placeholder="e.g. INV-2026-441"
              value={expForm.receiptReference}
              onChange={(e) => setExpForm((p) => ({ ...p, receiptReference: e.target.value }))}
            />
          </div>

          <Textarea
            label="Expense Description"
            rows={2}
            maxLength={500}
            placeholder="Itemized bill notes or purpose..."
            value={expForm.description}
            onChange={(e) => setExpForm((p) => ({ ...p, description: e.target.value }))}
          />

          <div className="rounded-2xl border border-forest/15 bg-oat/50 p-4">
            <label className="block text-xs font-bold uppercase tracking-wider text-ink-muted">
              Optional Receipt Attachment / URL
            </label>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <input
                type="url"
                placeholder="https://... or upload receipt image"
                value={expForm.receiptUrl}
                onChange={(e) => setExpForm((p) => ({ ...p, receiptUrl: e.target.value }))}
                className="min-w-0 flex-1 rounded-xl border border-forest/20 bg-white px-3 py-2 text-xs text-ink"
              />
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-forest bg-white px-3 py-2 text-xs font-bold text-forest hover:bg-forest hover:text-oat">
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                {uploadingReceipt ? "Uploading..." : "Upload Image"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => void handleReceiptFileChange(e)}
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-forest/10 pt-4">
            <Button
              type="button"
              variant="ghost"
              disabled={savingExpense}
              onClick={() => setExpenseModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={savingExpense}>
              {editingExpense ? "Update Expense" : "Save Expense"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Product Unit Cost Profile Modal */}
      <Modal
        open={Boolean(editingProduct)}
        onClose={() => !savingCost && setEditingProduct(null)}
        title={
          editingProduct ? `Unit Cost Profile: ${editingProduct.productName}` : "Unit Cost Profile"
        }
        size="md"
      >
        {editingProduct && liveModalCostPreview && (
          <form onSubmit={(e) => void handleSaveCostProfile(e)} className="space-y-4">
            <div className="grid grid-cols-3 gap-3 rounded-2xl bg-oat/70 p-4 text-xs">
              <div>
                <span className="text-ink-muted">Selling Price</span>
                <p className="font-display text-xl font-bold text-ink">
                  ₹{editingProduct.sellingPrice}
                </p>
              </div>
              <div>
                <span className="text-ink-muted">Total Est. Cost</span>
                <p className="font-display text-xl font-bold text-terracotta">
                  ₹{liveModalCostPreview.totalCost}
                </p>
              </div>
              <div>
                <span className="text-ink-muted">Contribution / Margin</span>
                <p
                  className={`font-display text-xl font-bold ${
                    liveModalCostPreview.contribution >= 0 ? "text-forest" : "text-red-700"
                  }`}
                >
                  ₹{liveModalCostPreview.contribution} ({liveModalCostPreview.marginPct}%)
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Ingredients Cost (₹)"
                type="number"
                min={0}
                required
                value={costForm.ingredientCost}
                onChange={(e) => setCostForm((p) => ({ ...p, ingredientCost: e.target.value }))}
              />
              <Input
                label="Packaging Cost (₹)"
                type="number"
                min={0}
                required
                value={costForm.packagingCost}
                onChange={(e) => setCostForm((p) => ({ ...p, packagingCost: e.target.value }))}
              />
              <Input
                label="Preparation Cost (₹)"
                type="number"
                min={0}
                required
                value={costForm.preparationCost}
                onChange={(e) => setCostForm((p) => ({ ...p, preparationCost: e.target.value }))}
              />
              <Input
                label="Delivery Allocation (₹)"
                type="number"
                min={0}
                required
                value={costForm.deliveryAllocation}
                onChange={(e) => setCostForm((p) => ({ ...p, deliveryAllocation: e.target.value }))}
              />
              <Input
                label="Other Applicable Costs (₹)"
                type="number"
                min={0}
                required
                value={costForm.otherCost}
                onChange={(e) => setCostForm((p) => ({ ...p, otherCost: e.target.value }))}
              />
            </div>

            <Textarea
              label="Costing Basis Notes"
              rows={2}
              maxLength={300}
              placeholder="e.g. Based on standard portion weight and eco kraft box cost"
              value={costForm.notes}
              onChange={(e) => setCostForm((p) => ({ ...p, notes: e.target.value }))}
            />

            <div className="flex justify-end gap-2 border-t border-forest/10 pt-3">
              <Button
                type="button"
                variant="ghost"
                disabled={savingCost}
                onClick={() => setEditingProduct(null)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={savingCost}>
                Save Product Cost Profile
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
