import {
  CalendarClock,
  CheckCircle2,
  Copy,
  Edit3,
  History,
  Percent,
  Plus,
  Power,
  Search,
  Sparkles,
  Tag,
  Ticket,
  Utensils,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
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
  createAdminCoupon,
  fetchAdminCouponDetails,
  fetchAdminCoupons,
  toggleAdminCoupon,
  updateAdminCoupon,
} from "../../lib/adminCouponsApi";
import type {
  AdminCouponDetailResponse,
  AdminCouponRecord,
  AdminCouponsSummary,
  CouponDiscountType,
  CouponFormPayload,
  CouponLifecycleStatus,
  CouponSelectableProduct,
} from "../../types/adminCoupons";

const STATUS_BADGE: Record<CouponLifecycleStatus, { label: string; className: string }> = {
  ACTIVE: { label: "Active", className: "bg-emerald-100 text-emerald-900" },
  SCHEDULED: { label: "Scheduled", className: "bg-amber-100 text-amber-900" },
  EXPIRED: { label: "Expired", className: "bg-red-100 text-red-900" },
  DISABLED: { label: "Disabled", className: "bg-gray-200 text-gray-700" },
  EXHAUSTED: { label: "Limit Reached", className: "bg-red-100 text-red-900" },
};

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromDatetimeLocalValue(localStr: string): string | null {
  const trimmed = localStr.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function formatDateTimeShort(iso: string | null): string {
  if (!iso) return "No limit";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Invalid date";
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface CouponFormState {
  code: string;
  title: string;
  description: string;
  discountType: CouponDiscountType;
  discountValue: string;
  maxDiscountAmount: string;
  minOrderAmount: string;
  isFirstOrderOnly: boolean;
  usageLimit: string;
  perUserLimit: string;
  startsAt: string;
  expiresAt: string;
  isActive: boolean;
  isProductSpecific: boolean;
  productIds: string[];
}

function makeEmptyForm(): CouponFormState {
  return {
    code: "",
    title: "",
    description: "",
    discountType: "PERCENTAGE",
    discountValue: "15",
    maxDiscountAmount: "150",
    minOrderAmount: "299",
    isFirstOrderOnly: false,
    usageLimit: "",
    perUserLimit: "1",
    startsAt: "",
    expiresAt: "",
    isActive: true,
    isProductSpecific: false,
    productIds: [],
  };
}

function couponToFormState(coupon: AdminCouponRecord): CouponFormState {
  return {
    code: coupon.code,
    title: coupon.title,
    description: coupon.description ?? "",
    discountType: coupon.discountType,
    discountValue: String(coupon.discountValue),
    maxDiscountAmount: coupon.maxDiscountAmount !== null ? String(coupon.maxDiscountAmount) : "",
    minOrderAmount: String(coupon.minOrderAmount),
    isFirstOrderOnly: coupon.isFirstOrderOnly,
    usageLimit: coupon.usageLimit !== null ? String(coupon.usageLimit) : "",
    perUserLimit: coupon.perUserLimit !== null ? String(coupon.perUserLimit) : "",
    startsAt: toDatetimeLocalValue(coupon.startsAt),
    expiresAt: toDatetimeLocalValue(coupon.expiresAt),
    isActive: coupon.isActive,
    isProductSpecific: coupon.applicableProducts.length > 0,
    productIds: coupon.applicableProducts.map((p) => p.id),
  };
}

export default function AdminCouponsPage() {
  const { toast } = useToast();

  const [coupons, setCoupons] = useState<AdminCouponRecord[]>([]);
  const [summary, setSummary] = useState<AdminCouponsSummary>({
    totalCoupons: 0,
    activeCoupons: 0,
    scheduledCoupons: 0,
    expiredCoupons: 0,
    disabledCoupons: 0,
    totalRedemptions: 0,
    totalDiscountGranted: 0,
  });
  const [products, setProducts] = useState<CouponSelectableProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | CouponLifecycleStatus>("ALL");
  const [typeFilter, setTypeFilter] = useState<"ALL" | CouponDiscountType>("ALL");

  // Modal state for Create / Edit
  const [formOpen, setFormOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<AdminCouponRecord | null>(null);
  const [form, setForm] = useState<CouponFormState>(makeEmptyForm);
  const [productSearch, setProductSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Usage History Modal
  const [usageModalOpen, setUsageModalOpen] = useState(false);
  const [usageLoading, setUsageLoading] = useState(false);
  const [usageDetail, setUsageDetail] = useState<AdminCouponDetailResponse | null>(null);

  const loadCoupons = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchAdminCoupons({
      search,
      status: statusFilter,
      discountType: typeFilter,
    })
      .then((res) => {
        setCoupons(res.items);
        setSummary(res.summary);
        setProducts(res.products);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to load promotional coupons.");
      })
      .finally(() => setLoading(false));
  }, [search, statusFilter, typeFilter]);

  useEffect(() => {
    loadCoupons();
  }, [loadCoupons]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) => p.name.toLowerCase().includes(q) || (p.categoryName ?? "").toLowerCase().includes(q)
    );
  }, [products, productSearch]);

  const openCreateModal = () => {
    setEditingCoupon(null);
    setForm(makeEmptyForm());
    setProductSearch("");
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (coupon: AdminCouponRecord) => {
    setEditingCoupon(coupon);
    setForm(couponToFormState(coupon));
    setProductSearch("");
    setFormError(null);
    setFormOpen(true);
  };

  const toggleProductSelection = (productId: string) => {
    setForm((prev) => {
      const exists = prev.productIds.includes(productId);
      return {
        ...prev,
        productIds: exists
          ? prev.productIds.filter((id) => id !== productId)
          : [...prev.productIds, productId],
      };
    });
  };

  const handleSaveCoupon = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);

    const normalizedCode = form.code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,32}$/.test(normalizedCode)) {
      setFormError("Coupon code must be 3–32 characters (letters, numbers, hyphen, underscore).");
      return;
    }

    const discountValue = Number(form.discountValue);
    if (!Number.isInteger(discountValue) || discountValue < 1) {
      setFormError("Discount value must be a positive whole number.");
      return;
    }
    if (form.discountType === "PERCENTAGE" && discountValue > 100) {
      setFormError("Percentage discount cannot exceed 100%.");
      return;
    }

    if (form.isProductSpecific && form.productIds.length === 0) {
      setFormError(
        "Select at least one dish for a product-specific coupon, or switch to Storewide."
      );
      return;
    }

    const startsAtIso = fromDatetimeLocalValue(form.startsAt);
    const expiresAtIso = fromDatetimeLocalValue(form.expiresAt);
    if (startsAtIso && expiresAtIso && new Date(expiresAtIso) <= new Date(startsAtIso)) {
      setFormError("Expiry date/time must be later than start date/time.");
      return;
    }

    const payload: CouponFormPayload = {
      code: normalizedCode,
      title: form.title.trim(),
      description: form.description.trim() || null,
      discountType: form.discountType,
      discountValue,
      maxDiscountAmount: form.maxDiscountAmount.trim() ? Number(form.maxDiscountAmount) : null,
      minOrderAmount: form.minOrderAmount.trim() ? Number(form.minOrderAmount) : 0,
      isFirstOrderOnly: form.isFirstOrderOnly,
      usageLimit: form.usageLimit.trim() ? Number(form.usageLimit) : null,
      perUserLimit: form.perUserLimit.trim() ? Number(form.perUserLimit) : null,
      startsAt: startsAtIso,
      expiresAt: expiresAtIso,
      isActive: form.isActive,
      productIds: form.isProductSpecific ? form.productIds : [],
    };

    setSaving(true);
    try {
      if (editingCoupon) {
        const res = await updateAdminCoupon(editingCoupon.id, payload);
        toast.success(res.message);
      } else {
        const res = await createAdminCoupon(payload);
        toast.success(res.message);
      }
      setFormOpen(false);
      loadCoupons();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not save coupon.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCoupon = async (coupon: AdminCouponRecord) => {
    setTogglingId(coupon.id);
    try {
      const res = await toggleAdminCoupon(coupon.id, !coupon.isActive);
      toast.success(res.message);
      loadCoupons();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not toggle coupon status.");
    } finally {
      setTogglingId(null);
    }
  };

  const openUsageModal = async (coupon: AdminCouponRecord) => {
    setUsageModalOpen(true);
    setUsageLoading(true);
    setUsageDetail(null);
    try {
      const detail = await fetchAdminCouponDetails(coupon.id);
      setUsageDetail(detail);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to load coupon usage log.");
      setUsageModalOpen(false);
    } finally {
      setUsageLoading(false);
    }
  };

  const handleCopyCode = (code: string) => {
    void navigator.clipboard?.writeText(code);
    toast.success(`Copied coupon code "${code}".`);
  };

  return (
    <div className="bg-oat py-8 sm:py-10">
      <Container size="lg">
        <AdminHeader />

        {/* Header Row & Create CTA */}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-ink">
              Promotions &amp; Coupon Management
            </h2>
            <p className="mt-0.5 text-sm text-ink-muted">
              Configure percentage, flat, first-order, and dish-specific offers. Single
              non-stackable coupon policy is enforced server-side.
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={openCreateModal}
          >
            Create Coupon
          </Button>
        </div>

        {/* KPI Cards */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-forest/15 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-ink-muted">
              <span>Active Coupons</span>
              <Ticket className="h-4 w-4 text-forest" aria-hidden="true" />
            </div>
            <p className="mt-2 font-display text-3xl font-bold text-ink">{summary.activeCoupons}</p>
            <p className="mt-1 text-xs text-ink-muted">
              {summary.totalCoupons} total configured offers
            </p>
          </div>

          <div className="rounded-2xl border border-forest/15 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-ink-muted">
              <span>Scheduled / Expired</span>
              <CalendarClock className="h-4 w-4 text-terracotta" aria-hidden="true" />
            </div>
            <p className="mt-2 font-display text-3xl font-bold text-ink">
              {summary.scheduledCoupons}{" "}
              <span className="text-base font-normal text-ink-muted">
                / {summary.expiredCoupons} expired
              </span>
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              {summary.disabledCoupons} manually disabled
            </p>
          </div>

          <div className="rounded-2xl border border-forest/15 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-ink-muted">
              <span>Total Redemptions</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            </div>
            <p className="mt-2 font-display text-3xl font-bold text-ink">
              {summary.totalRedemptions}
            </p>
            <p className="mt-1 text-xs text-ink-muted">Verified customer order redemptions</p>
          </div>

          <div className="rounded-2xl border border-forest/15 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-ink-muted">
              <span>Total Discount Granted</span>
              <Sparkles className="h-4 w-4 text-amber-600" aria-hidden="true" />
            </div>
            <p className="mt-2 font-display text-3xl font-bold text-forest">
              ₹{summary.totalDiscountGranted.toLocaleString("en-IN")}
            </p>
            <p className="mt-1 text-xs text-ink-muted">Cumulative promo savings applied</p>
          </div>
        </div>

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
              placeholder="Search coupon code or offer title..."
              className="w-full rounded-xl border border-forest/20 bg-oat/40 py-2 pl-9 pr-3 text-sm text-ink focus:border-forest focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter coupons by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "ALL" | CouponLifecycleStatus)}
            className="rounded-xl border border-forest/20 bg-white px-3 py-2 text-sm font-medium text-ink focus:border-forest focus:outline-none"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="SCHEDULED">Scheduled</option>
            <option value="EXPIRED">Expired</option>
            <option value="DISABLED">Disabled</option>
            <option value="EXHAUSTED">Limit Reached</option>
          </select>

          <select
            aria-label="Filter coupons by discount type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as "ALL" | CouponDiscountType)}
            className="rounded-xl border border-forest/20 bg-white px-3 py-2 text-sm font-medium text-ink focus:border-forest focus:outline-none"
          >
            <option value="ALL">All Discount Types</option>
            <option value="PERCENTAGE">Percentage (%)</option>
            <option value="FLAT">Flat (₹)</option>
          </select>
        </div>

        {/* Coupon List */}
        {loading ? (
          <div className="mt-6 space-y-4">
            <Skeleton className="h-32 rounded-3xl" />
            <Skeleton className="h-32 rounded-3xl" />
            <Skeleton className="h-32 rounded-3xl" />
          </div>
        ) : error ? (
          <div className="mt-6">
            <ErrorState title="Could not load coupons" message={error} onRetry={loadCoupons} />
          </div>
        ) : coupons.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              icon={<Ticket className="h-7 w-7" aria-hidden="true" />}
              title="No promotional coupons found"
              description="Create your first percentage, flat, first-order, or dish-specific offer to attract healthy diners."
              action={
                <Button
                  type="button"
                  variant="primary"
                  leftIcon={<Plus className="h-4 w-4" />}
                  onClick={openCreateModal}
                >
                  Create Coupon
                </Button>
              }
            />
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {coupons.map((coupon) => {
              const statusMeta = STATUS_BADGE[coupon.lifecycleStatus];
              const usagePct =
                coupon.usageLimit && coupon.usageLimit > 0
                  ? Math.min(100, Math.round((coupon.usageCount / coupon.usageLimit) * 100))
                  : null;

              return (
                <article
                  key={coupon.id}
                  className="rounded-3xl border border-forest/15 bg-white p-5 shadow-sm transition hover:border-forest/30 sm:p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleCopyCode(coupon.code)}
                          title="Copy coupon code"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-forest bg-forest/5 px-3 py-1 font-mono text-sm font-bold tracking-wider text-forest transition hover:bg-forest hover:text-oat"
                        >
                          <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                          {coupon.code}
                          <Copy className="h-3 w-3 opacity-70" aria-hidden="true" />
                        </button>

                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${statusMeta.className}`}
                        >
                          {statusMeta.label}
                        </span>

                        <span className="inline-flex items-center gap-1 rounded-full bg-terracotta/10 px-2.5 py-0.5 text-xs font-bold text-terracotta">
                          {coupon.discountType === "PERCENTAGE" ? (
                            <>
                              <Percent className="h-3 w-3" aria-hidden="true" />
                              {coupon.discountValue}% OFF
                              {coupon.maxDiscountAmount
                                ? ` · Up to ₹${coupon.maxDiscountAmount}`
                                : ""}
                            </>
                          ) : (
                            <>FLAT ₹{coupon.discountValue} OFF</>
                          )}
                        </span>

                        {coupon.isFirstOrderOnly && (
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                            First Order Only
                          </span>
                        )}

                        {coupon.productSpecific ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-forest/10 px-2.5 py-0.5 text-xs font-semibold text-forest">
                            <Utensils className="h-3 w-3" aria-hidden="true" />
                            {coupon.applicableProducts.length} Dish
                            {coupon.applicableProducts.length === 1 ? "" : "es"} Only
                          </span>
                        ) : (
                          <span className="rounded-full bg-oat px-2.5 py-0.5 text-xs font-medium text-ink-muted">
                            Storewide
                          </span>
                        )}
                      </div>

                      <h3 className="mt-2.5 font-display text-xl font-semibold text-ink">
                        {coupon.title}
                      </h3>
                      {coupon.description && (
                        <p className="mt-1 text-sm text-ink-muted">{coupon.description}</p>
                      )}

                      {coupon.productSpecific && coupon.applicableProducts.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {coupon.applicableProducts.map((p) => (
                            <span
                              key={p.id}
                              className="inline-flex items-center gap-1 rounded-lg border border-forest/15 bg-oat/60 px-2 py-0.5 text-xs font-medium text-ink"
                            >
                              <DietBadge dietType={p.dietType} />
                              {p.name}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="mt-4 grid gap-3 border-t border-forest/10 pt-3 text-xs text-ink-muted sm:grid-cols-4">
                        <div>
                          <span className="block text-[11px] font-bold uppercase tracking-wider text-ink/60">
                            Min Order / Per User
                          </span>
                          <span className="mt-0.5 block font-semibold text-ink">
                            Min ₹{coupon.minOrderAmount} ·{" "}
                            {coupon.perUserLimit
                              ? `${coupon.perUserLimit}/customer`
                              : "Unlimited/user"}
                          </span>
                        </div>

                        <div>
                          <span className="block text-[11px] font-bold uppercase tracking-wider text-ink/60">
                            Validity Window
                          </span>
                          <span className="mt-0.5 block font-medium text-ink">
                            {coupon.startsAt ? formatDateTimeShort(coupon.startsAt) : "Immediate"} →{" "}
                            {coupon.expiresAt ? formatDateTimeShort(coupon.expiresAt) : "No expiry"}
                          </span>
                        </div>

                        <div>
                          <span className="block text-[11px] font-bold uppercase tracking-wider text-ink/60">
                            Redemptions
                          </span>
                          <span className="mt-0.5 block font-semibold text-ink">
                            {coupon.usageCount}
                            {coupon.usageLimit ? ` / ${coupon.usageLimit}` : " (Unlimited cap)"}
                          </span>
                          {usagePct !== null && (
                            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-forest/10">
                              <div
                                className="h-full rounded-full bg-forest"
                                style={{ width: `${usagePct}%` }}
                              />
                            </div>
                          )}
                        </div>

                        <div>
                          <span className="block text-[11px] font-bold uppercase tracking-wider text-ink/60">
                            Total Savings Given
                          </span>
                          <span className="mt-0.5 block text-sm font-bold text-forest">
                            ₹{coupon.totalDiscountGranted.toLocaleString("en-IN")}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        leftIcon={<History className="h-3.5 w-3.5" />}
                        onClick={() => void openUsageModal(coupon)}
                      >
                        Usage ({coupon.recordedUsagesCount})
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                        onClick={() => openEditModal(coupon)}
                      >
                        Edit
                      </Button>

                      <Button
                        type="button"
                        variant={coupon.isActive ? "ghost" : "primary"}
                        size="sm"
                        loading={togglingId === coupon.id}
                        leftIcon={<Power className="h-3.5 w-3.5" />}
                        onClick={() => void handleToggleCoupon(coupon)}
                      >
                        {coupon.isActive ? "Disable" : "Enable"}
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </Container>

      {/* Create / Edit Coupon Modal */}
      <Modal
        open={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editingCoupon ? `Edit Coupon: ${editingCoupon.code}` : "Create Promotional Coupon"}
        size="lg"
      >
        <form onSubmit={(e) => void handleSaveCoupon(e)} className="space-y-5">
          {formError && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800"
            >
              {formError}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Coupon Code *"
              required
              placeholder="e.g. AKSHAV15"
              value={form.code}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""),
                }))
              }
              hint="Uppercase letters, numbers, hyphens, or underscores."
            />

            <Input
              label="Offer Title *"
              required
              placeholder="e.g. 15% Off First Order"
              value={form.title}
              onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
            />
          </div>

          <Textarea
            label="Offer Description"
            rows={2}
            maxLength={300}
            placeholder="Terms shown to customers at checkout (optional)"
            value={form.description}
            onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
          />

          {/* Discount Configuration */}
          <div className="grid gap-4 rounded-2xl border border-forest/15 bg-oat/50 p-4 sm:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted">
                Discount Type *
              </label>
              <select
                value={form.discountType}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    discountType: e.target.value as CouponDiscountType,
                  }))
                }
                className="w-full rounded-xl border border-forest/20 bg-white px-3 py-2.5 text-sm font-semibold text-ink focus:border-forest focus:outline-none"
              >
                <option value="PERCENTAGE">Percentage (%)</option>
                <option value="FLAT">Flat Amount (₹)</option>
              </select>
            </div>

            <Input
              label={form.discountType === "PERCENTAGE" ? "Discount % *" : "Flat Discount (₹) *"}
              type="number"
              min={1}
              max={form.discountType === "PERCENTAGE" ? 100 : 50000}
              required
              value={form.discountValue}
              onChange={(e) => setForm((prev) => ({ ...prev, discountValue: e.target.value }))}
            />

            <Input
              label="Max Discount Cap (₹)"
              type="number"
              min={1}
              placeholder="No cap"
              value={form.maxDiscountAmount}
              onChange={(e) => setForm((prev) => ({ ...prev, maxDiscountAmount: e.target.value }))}
            />

            <Input
              label="Min Order Amount (₹)"
              type="number"
              min={0}
              value={form.minOrderAmount}
              onChange={(e) => setForm((prev) => ({ ...prev, minOrderAmount: e.target.value }))}
            />
          </div>

          {/* Usage Limits & Schedule */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              label="Global Usage Limit"
              type="number"
              min={1}
              placeholder="Unlimited"
              value={form.usageLimit}
              onChange={(e) => setForm((prev) => ({ ...prev, usageLimit: e.target.value }))}
            />

            <Input
              label="Per-Customer Limit"
              type="number"
              min={1}
              max={100}
              placeholder="Unlimited"
              value={form.perUserLimit}
              onChange={(e) => setForm((prev) => ({ ...prev, perUserLimit: e.target.value }))}
            />

            <Input
              label="Start Date & Time"
              type="datetime-local"
              value={form.startsAt}
              onChange={(e) => setForm((prev) => ({ ...prev, startsAt: e.target.value }))}
            />

            <Input
              label="Expiry Date & Time"
              type="datetime-local"
              value={form.expiresAt}
              onChange={(e) => setForm((prev) => ({ ...prev, expiresAt: e.target.value }))}
            />
          </div>

          {/* Flags */}
          <div className="flex flex-wrap gap-5 rounded-2xl border border-forest/15 bg-white p-4">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-ink">
              <input
                type="checkbox"
                checked={form.isFirstOrderOnly}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, isFirstOrderOnly: e.target.checked }))
                }
                className="h-4 w-4 rounded border-forest/30 text-forest focus:ring-forest"
              />
              First-order customers only
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-ink">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((prev) => ({ ...prev, isActive: e.target.checked }))}
                className="h-4 w-4 rounded border-forest/30 text-forest focus:ring-forest"
              />
              Enable coupon immediately
            </label>
          </div>

          {/* Applicability: Storewide vs Product-Specific */}
          <div className="rounded-2xl border border-forest/15 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-ink">Product Applicability</p>
                <p className="text-xs text-ink-muted">
                  Apply storewide or restrict this offer to specific healthy dishes.
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-forest/15 bg-oat p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, isProductSpecific: false }))}
                  className={`rounded-lg px-3 py-1.5 transition ${
                    !form.isProductSpecific ? "bg-forest text-oat" : "text-ink-muted"
                  }`}
                >
                  Storewide Offer
                </button>
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, isProductSpecific: true }))}
                  className={`rounded-lg px-3 py-1.5 transition ${
                    form.isProductSpecific ? "bg-forest text-oat" : "text-ink-muted"
                  }`}
                >
                  Selected Dishes ({form.productIds.length})
                </button>
              </div>
            </div>

            {form.isProductSpecific && (
              <div className="mt-4 space-y-3">
                <input
                  type="search"
                  placeholder="Search dishes to include..."
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  className="w-full rounded-xl border border-forest/20 bg-oat/40 px-3 py-2 text-xs text-ink focus:border-forest focus:outline-none"
                />
                <div className="grid max-h-48 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                  {filteredProducts.map((p) => {
                    const checked = form.productIds.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition ${
                          checked
                            ? "border-forest bg-forest/5 font-semibold text-ink"
                            : "border-forest/15 bg-white text-ink-muted hover:border-forest/40"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleProductSelection(p.id)}
                            className="h-3.5 w-3.5 rounded border-forest/30 text-forest focus:ring-forest"
                          />
                          <DietBadge dietType={p.dietType} />
                          <span className="truncate">{p.name}</span>
                        </span>
                        {p.price !== undefined && (
                          <span className="shrink-0 font-semibold text-forest">₹{p.price}</span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <p className="rounded-xl bg-oat/80 px-3.5 py-2 text-[11px] text-ink-muted">
            Compatibility policy: Coupons are non-stackable. Customers may apply at most one active
            coupon per order at checkout.
          </p>

          <div className="flex justify-end gap-2.5 border-t border-forest/10 pt-4">
            <Button
              type="button"
              variant="ghost"
              disabled={saving}
              onClick={() => setFormOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {editingCoupon ? "Save Changes" : "Create Coupon"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Usage History Modal */}
      <Modal
        open={usageModalOpen}
        onClose={() => setUsageModalOpen(false)}
        title={
          usageDetail ? `Coupon Redemptions: ${usageDetail.coupon.code}` : "Loading Coupon Usage..."
        }
        size="lg"
      >
        {usageLoading || !usageDetail ? (
          <div className="space-y-3 py-4">
            <Skeleton className="h-14 rounded-2xl" />
            <Skeleton className="h-14 rounded-2xl" />
            <Skeleton className="h-14 rounded-2xl" />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-oat/70 p-4 text-sm">
              <div>
                <p className="font-bold text-ink">{usageDetail.coupon.title}</p>
                <p className="text-xs text-ink-muted">
                  Redemptions: {usageDetail.coupon.usageCount}
                  {usageDetail.coupon.usageLimit ? ` / ${usageDetail.coupon.usageLimit}` : ""}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Total Discount Granted
                </p>
                <p className="text-xl font-bold text-forest">
                  ₹{usageDetail.coupon.totalDiscountGranted.toLocaleString("en-IN")}
                </p>
              </div>
            </div>

            {usageDetail.usages.length === 0 ? (
              <p className="py-8 text-center text-sm text-ink-muted">
                No customers have redeemed this coupon yet.
              </p>
            ) : (
              <div className="max-h-80 divide-y divide-forest/10 overflow-y-auto rounded-2xl border border-forest/15">
                {usageDetail.usages.map((u) => (
                  <div
                    key={u.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div>
                      <p className="font-bold text-ink">
                        {u.user.fullName}{" "}
                        <span className="font-normal text-ink-muted">({u.user.email})</span>
                      </p>
                      <p className="mt-0.5 text-ink-muted">
                        Order <strong className="text-forest">{u.orderNumber}</strong> ·{" "}
                        {u.order.status} · Order Total ₹{u.order.totalAmount}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-emerald-700">-₹{u.discountAmount}</p>
                      <p className="text-[11px] text-ink-muted">{formatDateTimeShort(u.usedAt)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
