import {
  Award,
  Ban,
  CheckCircle2,
  IndianRupee,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  RefreshCw,
  Search,
  ShoppingBag,
  Star,
  User,
  UserCheck,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import AdminHeader from "../../components/AdminHeader";
import DietBadge from "../../components/DietBadge";
import {
  Button,
  ConfirmDialog,
  Container,
  EmptyState,
  ErrorState,
  Input,
  Pagination,
  Select,
  Skeleton,
} from "../../components/ui";
import { useToast } from "../../hooks/useToast";
import {
  fetchAdminCustomerDetail,
  fetchAdminCustomers,
  toggleAdminCustomerBlock,
} from "../../lib/adminCustomersApi";
import {
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_META,
  formatOrderDateTime,
} from "../../lib/orderDisplay";
import type {
  AdminCustomerDetail,
  AdminCustomerListItem,
  AdminCustomerSegmentFilter,
  AdminCustomerSortOption,
  AdminCustomersResponse,
  AdminCustomerStatusFilter,
} from "../../types/adminCustomers";

export default function AdminCustomersPage() {
  const { toast } = useToast();

  const [statusFilter, setStatusFilter] = useState<AdminCustomerStatusFilter>("ALL");
  const [segmentFilter, setSegmentFilter] = useState<AdminCustomerSegmentFilter>("ALL");
  const [sortBy, setSortBy] = useState<AdminCustomerSortOption>("newest");
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(1);

  const [customers, setCustomers] = useState<AdminCustomerListItem[]>([]);
  const [counts, setCounts] = useState<AdminCustomersResponse["counts"] | null>(null);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminCustomerDetail | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [blockTarget, setBlockTarget] = useState<AdminCustomerDetail | null>(null);
  const [updatingBlock, setUpdatingBlock] = useState(false);

  const loadCustomers = useCallback(async () => {
    setLoadingList(true);
    setError(null);
    try {
      const res = await fetchAdminCustomers({
        page,
        limit: 12,
        search: appliedSearch,
        status: statusFilter,
        segment: segmentFilter,
        sort: sortBy,
      });
      setCustomers(res.items);
      setCounts(res.counts);
      setTotalItems(res.pagination.totalItems);
      setTotalPages(res.pagination.totalPages);
      setSelectedId((prev) => {
        if (prev && res.items.some((c) => c.id === prev)) return prev;
        return res.items[0]?.id ?? null;
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not load registered customers.");
    } finally {
      setLoadingList(false);
    }
  }, [appliedSearch, page, segmentFilter, sortBy, statusFilter]);

  useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  const loadCustomerDetail = useCallback(
    async (id: string) => {
      setLoadingDetail(true);
      try {
        const res = await fetchAdminCustomerDetail(id);
        setDetail(res.customer);
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : "Could not load customer profile.");
        setDetail(null);
      } finally {
        setLoadingDetail(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    void loadCustomerDetail(selectedId);
  }, [loadCustomerDetail, selectedId]);

  const handleSearchSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
  };

  const handleConfirmBlockToggle = async () => {
    if (!blockTarget) return;
    setUpdatingBlock(true);
    try {
      const nextBlocked = !blockTarget.isBlocked;
      const res = await toggleAdminCustomerBlock(blockTarget.id, nextBlocked);
      toast.success(res.message);
      setDetail((prev) => (prev ? { ...prev, isBlocked: res.customer.isBlocked } : prev));
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === res.customer.id ? { ...c, isBlocked: res.customer.isBlocked } : c
        )
      );
      setBlockTarget(null);
      void loadCustomers();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not update customer status.");
    } finally {
      setUpdatingBlock(false);
    }
  };

  return (
    <div className="bg-oat py-10 sm:py-14">
      <Container size="xl">
        <AdminHeader />

        {/* Title & Filter Toolbar */}
        <div className="mt-8 space-y-4 border-b border-forest/10 pb-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-terracotta">
                Customer Directory &amp; CRM
              </span>
              <h2 className="mt-1 font-display text-2xl font-bold text-ink">Customer Management</h2>
              <p className="mt-1 text-sm text-ink-muted">
                Inspect registered profiles, saved addresses, lifetime spending, repeat orders,
                feedback, and account access.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
                <div className="w-64 sm:w-72">
                  <Input
                    aria-label="Search customers by name, mobile, or email"
                    placeholder="Name, email, or 10-digit mobile..."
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
                  aria-label="Filter by customer segment"
                  value={segmentFilter}
                  options={[
                    { value: "ALL", label: "All Segments" },
                    { value: "REPEAT", label: "Repeat (2+ Orders)" },
                    { value: "ONE_TIME", label: "One-Time Buyers" },
                    { value: "NO_ORDERS", label: "No Orders Yet" },
                  ]}
                  onChange={(e) => {
                    setSegmentFilter(e.target.value as AdminCustomerSegmentFilter);
                    setPage(1);
                  }}
                />
              </div>

              <div className="w-44">
                <Select
                  aria-label="Sort customers"
                  value={sortBy}
                  options={[
                    { value: "newest", label: "Newest Registered" },
                    { value: "spent_desc", label: "Highest Spending" },
                    { value: "orders_desc", label: "Most Orders" },
                    { value: "name_asc", label: "Name (A–Z)" },
                  ]}
                  onChange={(e) => {
                    setSortBy(e.target.value as AdminCustomerSortOption);
                    setPage(1);
                  }}
                />
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => void loadCustomers()}
              >
                Refresh
              </Button>
            </div>
          </div>

          {/* Account Status & Repeat Tabs */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                {
                  key: "ALL",
                  segment: "ALL" as AdminCustomerSegmentFilter,
                  label: "All Customers",
                  count: counts?.total,
                },
                {
                  key: "ACTIVE",
                  segment: "ALL" as AdminCustomerSegmentFilter,
                  label: "Active Accounts",
                  count: counts?.active,
                },
                {
                  key: "BLOCKED",
                  segment: "ALL" as AdminCustomerSegmentFilter,
                  label: "Blocked Accounts",
                  count: counts?.blocked,
                },
              ] as const
            ).map((chip) => {
              const active = statusFilter === chip.key && segmentFilter !== "REPEAT";
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => {
                    setStatusFilter(chip.key);
                    if (segmentFilter === "REPEAT") setSegmentFilter("ALL");
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    active
                      ? "bg-forest text-oat shadow-sm"
                      : "border border-forest/15 bg-white text-ink-muted hover:border-forest hover:text-forest"
                  }`}
                >
                  <span>{chip.label}</span>
                  {typeof chip.count === "number" && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                        active ? "bg-oat/20 text-oat" : "bg-oat text-ink"
                      }`}
                    >
                      {chip.count}
                    </span>
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => {
                setStatusFilter("ALL");
                setSegmentFilter(segmentFilter === "REPEAT" ? "ALL" : "REPEAT");
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                segmentFilter === "REPEAT"
                  ? "bg-terracotta text-white shadow-sm"
                  : "border border-terracotta/30 bg-terracotta/10 text-terracotta hover:bg-terracotta/20"
              }`}
            >
              <Award className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Repeat Customers</span>
              {typeof counts?.repeat === "number" && (
                <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] text-terracotta">
                  {counts.repeat}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Main Master-Detail View */}
        {loadingList ? (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              <Skeleton className="h-24 w-full rounded-2xl" />
              <Skeleton className="h-24 w-full rounded-2xl" />
              <Skeleton className="h-24 w-full rounded-2xl" />
            </div>
            <div className="lg:col-span-7">
              <Skeleton className="h-96 w-full rounded-3xl" />
            </div>
          </div>
        ) : error ? (
          <div className="mt-6">
            <ErrorState title="Could not load customers" message={error} onRetry={loadCustomers} />
          </div>
        ) : customers.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              title="No matching customers found"
              description="No registered customer accounts matched your search or filter criteria."
            />
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Directory List */}
            <div className="space-y-3 lg:col-span-5">
              {customers.map((customer) => {
                const isSelected = selectedId === customer.id;
                return (
                  <button
                    key={customer.id}
                    type="button"
                    onClick={() => setSelectedId(customer.id)}
                    className={`w-full rounded-2xl border p-4 text-left transition ${
                      isSelected
                        ? "border-forest bg-white shadow-md ring-2 ring-forest/20"
                        : "border-forest/15 bg-white hover:border-forest/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate font-display text-base font-bold text-ink">
                            {customer.fullName}
                          </span>
                          {customer.isRepeatCustomer && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-terracotta/15 px-2 py-0.5 text-[10px] font-bold text-terracotta">
                              <Award className="h-3 w-3" aria-hidden="true" />
                              Repeat
                            </span>
                          )}
                          {customer.isBlocked && (
                            <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-800">
                              Blocked
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-ink-muted">{customer.email}</p>
                        {customer.phone && (
                          <p className="text-xs text-ink-muted">{customer.phone}</p>
                        )}
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="font-display text-lg font-bold text-forest">
                          ₹{customer.totalSpent.toLocaleString("en-IN")}
                        </p>
                        <p className="text-[11px] text-ink-muted">
                          {customer.eligibleOrdersCount} order(s)
                        </p>
                      </div>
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
                  pageSize={12}
                  onPageChange={setPage}
                />
              )}
            </div>

            {/* Right Inspector: Complete Customer Details */}
            <div className="lg:col-span-7">
              {loadingDetail ? (
                <Skeleton className="h-96 w-full rounded-3xl" />
              ) : !detail ? (
                <EmptyState
                  title="Select a customer"
                  description="Choose a customer from the list to inspect their profile, addresses, orders, and feedback."
                />
              ) : (
                <div className="space-y-6">
                  {/* Profile & Block/Unblock Header */}
                  <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-forest/10 pb-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h3 className="font-display text-2xl font-bold text-ink">
                            {detail.fullName}
                          </h3>
                          {detail.isRepeatCustomer && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-terracotta/15 px-3 py-0.5 text-xs font-bold text-terracotta">
                              <Award className="h-3.5 w-3.5" aria-hidden="true" />
                              Repeat Customer
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-xs font-bold ${
                              detail.isBlocked
                                ? "bg-red-100 text-red-900"
                                : "bg-emerald-100 text-emerald-900"
                            }`}
                          >
                            {detail.isBlocked ? "Blocked Account" : "Active Account"}
                          </span>
                        </div>

                        <div className="mt-2 flex flex-wrap gap-4 text-xs text-ink-muted">
                          <span className="inline-flex items-center gap-1.5">
                            <Mail className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                            {detail.email}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <Phone className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                            {detail.phone ?? "No mobile saved"}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <User className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                            Joined {formatOrderDateTime(detail.createdAt)}
                          </span>
                        </div>
                      </div>

                      <Button
                        type="button"
                        variant={detail.isBlocked ? "primary" : "danger"}
                        size="sm"
                        leftIcon={
                          detail.isBlocked ? (
                            <UserCheck className="h-4 w-4" />
                          ) : (
                            <Ban className="h-4 w-4" />
                          )
                        }
                        onClick={() => setBlockTarget(detail)}
                      >
                        {detail.isBlocked ? "Unblock Customer" : "Block Customer"}
                      </Button>
                    </div>

                    {/* Spending & Engagement Stats */}
                    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded-2xl bg-oat/70 p-3.5">
                        <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                          <IndianRupee className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                          Total Spending
                        </p>
                        <p className="mt-1 font-display text-2xl font-bold text-forest">
                          ₹{detail.totalSpent.toLocaleString("en-IN")}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-oat/70 p-3.5">
                        <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                          <ShoppingBag className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                          Valid Orders
                        </p>
                        <p className="mt-1 font-display text-2xl font-bold text-ink">
                          {detail.eligibleOrdersCount}
                          {detail.cancelledOrdersCount > 0 && (
                            <span className="ml-1 text-xs font-normal text-red-700">
                              (+{detail.cancelledOrdersCount} cancelled)
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-oat/70 p-3.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                          Avg. Order Value
                        </p>
                        <p className="mt-1 font-display text-2xl font-bold text-ink">
                          ₹{detail.averageOrderValue.toLocaleString("en-IN")}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-oat/70 p-3.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                          Settled Paid
                        </p>
                        <p className="mt-1 font-display text-2xl font-bold text-ink">
                          ₹{detail.settledSpent.toLocaleString("en-IN")}
                        </p>
                      </div>
                    </div>

                    {/* Profile Preferences */}
                    <div className="mt-4 rounded-2xl border border-forest/10 bg-oat/40 p-4 text-xs">
                      <div className="flex flex-wrap items-center gap-4">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                          Diet Preference:
                          {detail.profile?.dietPreference ? (
                            <span className="inline-flex items-center gap-1">
                              <DietBadge dietType={detail.profile.dietPreference} />
                              {detail.profile.dietPreference}
                            </span>
                          ) : (
                            <span className="font-normal text-ink-muted">Not specified</span>
                          )}
                        </span>
                        <span>
                          WhatsApp Updates:{" "}
                          <strong>
                            {detail.profile?.whatsappOptIn === false ? "Opted Out" : "Enabled"}
                          </strong>
                        </span>
                      </div>
                      {detail.profile?.deliveryInstructions && (
                        <p className="mt-2 text-ink-muted">
                          <strong>Default Delivery Note:</strong>{" "}
                          {detail.profile.deliveryInstructions}
                        </p>
                      )}
                    </div>
                  </section>

                  {/* Saved Addresses */}
                  <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                    <div className="flex items-center gap-2 border-b border-forest/10 pb-3">
                      <MapPin className="h-5 w-5 text-terracotta" aria-hidden="true" />
                      <h3 className="font-display text-lg font-semibold text-ink">
                        Saved Delivery Addresses ({detail.addresses.length})
                      </h3>
                    </div>

                    {detail.addresses.length === 0 ? (
                      <p className="mt-3 text-sm text-ink-muted">
                        This customer has not saved any delivery addresses yet.
                      </p>
                    ) : (
                      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {detail.addresses.map((addr) => (
                          <div
                            key={addr.id}
                            className="rounded-2xl border border-forest/15 bg-oat/40 p-3.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-ink">{addr.label}</span>
                              {addr.isDefault && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-forest px-2 py-0.5 text-[10px] font-bold text-oat">
                                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                  Default
                                </span>
                              )}
                            </div>
                            <p className="mt-1 font-semibold text-ink">
                              {addr.recipientName} · {addr.contactPhone}
                            </p>
                            <p className="mt-0.5 leading-relaxed text-ink-muted">
                              {addr.addressLine1}
                              {addr.addressLine2 ? `, ${addr.addressLine2}` : ""}
                              {addr.landmark ? ` (Near ${addr.landmark})` : ""}
                              <br />
                              {addr.city}, {addr.state} – {addr.pincode}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Complete Order History */}
                  <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                    <div className="flex items-center gap-2 border-b border-forest/10 pb-3">
                      <ShoppingBag className="h-5 w-5 text-forest" aria-hidden="true" />
                      <h3 className="font-display text-lg font-semibold text-ink">
                        Order History ({detail.orders.length})
                      </h3>
                    </div>

                    {detail.orders.length === 0 ? (
                      <p className="mt-3 text-sm text-ink-muted">
                        No orders placed by this customer yet.
                      </p>
                    ) : (
                      <div className="mt-4 space-y-3">
                        {detail.orders.map((order) => {
                          const statusMeta = ORDER_STATUS_META[order.status];
                          const payMeta = PAYMENT_STATUS_META[order.paymentStatus];
                          return (
                            <div
                              key={order.id}
                              className="rounded-2xl border border-forest/10 bg-oat/40 p-4 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-sm font-bold text-ink">
                                    {order.orderNumber}
                                  </span>
                                  <span
                                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${statusMeta.badgeClass}`}
                                  >
                                    {statusMeta.label}
                                  </span>
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${payMeta.className}`}
                                  >
                                    {payMeta.label}
                                  </span>
                                </div>
                                <span className="font-display text-base font-bold text-forest">
                                  ₹{order.totalAmount}
                                </span>
                              </div>

                              <p className="mt-1 text-ink-muted">
                                Placed {formatOrderDateTime(order.placedAt)} ·{" "}
                                {PAYMENT_METHOD_LABEL[order.paymentMethod] ?? order.paymentMethod}
                              </p>

                              <ul className="mt-2 space-y-1 border-t border-forest/10 pt-2 text-ink">
                                {order.items.map((item) => (
                                  <li key={item.id} className="flex justify-between gap-2">
                                    <span>
                                      {item.quantity} × {item.productName}
                                      {item.variantLabel ? ` (${item.variantLabel})` : ""}
                                    </span>
                                    <span className="font-semibold">₹{item.lineTotal}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* Customer Feedback & Reviews */}
                  <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                    <div className="flex items-center gap-2 border-b border-forest/10 pb-3">
                      <MessageSquare className="h-5 w-5 text-terracotta" aria-hidden="true" />
                      <h3 className="font-display text-lg font-semibold text-ink">
                        Customer Feedback
                      </h3>
                    </div>

                    {detail.feedbackReviews.length === 0 &&
                    detail.orderFeedbackNotes.length === 0 ? (
                      <p className="mt-3 text-sm text-ink-muted">
                        No reviews or order feedback notes submitted by this customer yet.
                      </p>
                    ) : (
                      <div className="mt-4 space-y-3">
                        {detail.feedbackReviews.map((review) => (
                          <div
                            key={review.id}
                            className="rounded-2xl border border-forest/10 bg-oat/40 p-4 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1 font-bold text-ink">
                                <Star
                                  className="h-3.5 w-3.5 fill-amber-400 text-amber-500"
                                  aria-hidden="true"
                                />
                                {review.rating}/5 · {review.productOrdered}
                              </span>
                              <span className="text-ink-muted">{review.location}</span>
                            </div>
                            <p className="mt-1.5 text-ink">&ldquo;{review.comment}&rdquo;</p>
                          </div>
                        ))}

                        {detail.orderFeedbackNotes.map((note) => (
                          <div
                            key={note.orderNumber}
                            className="rounded-2xl border border-forest/10 bg-oat/30 p-3.5 text-xs"
                          >
                            <p className="font-mono font-bold text-ink">
                              Order {note.orderNumber} · {formatOrderDateTime(note.placedAt)}
                            </p>
                            {note.deliveryInstructions && (
                              <p className="mt-1 text-ink-muted">
                                <strong>Delivery Instruction:</strong> {note.deliveryInstructions}
                              </p>
                            )}
                            {note.cancellationRequestReason && (
                              <p className="mt-1 text-red-800">
                                <strong>Cancellation Reason:</strong>{" "}
                                {note.cancellationRequestReason}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Block / Unblock Confirm Dialog */}
        <ConfirmDialog
          open={Boolean(blockTarget)}
          onClose={() => !updatingBlock && setBlockTarget(null)}
          onConfirm={() => void handleConfirmBlockToggle()}
          tone={blockTarget?.isBlocked ? "default" : "danger"}
          loading={updatingBlock}
          title={
            blockTarget?.isBlocked
              ? `Unblock "${blockTarget.fullName}"?`
              : `Block "${blockTarget?.fullName ?? "Customer"}"?`
          }
          description={
            blockTarget?.isBlocked
              ? "Restores login, cart, and order placement access for this customer account."
              : "Immediately signs out active sessions and prevents this customer from logging in or placing orders until unblocked."
          }
          confirmLabel={blockTarget?.isBlocked ? "Unblock Account" : "Block Account"}
        />
      </Container>
    </div>
  );
}
