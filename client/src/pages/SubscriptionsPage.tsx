import {
  Bell,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Store,
  Truck,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import SeoHead from "../components/SeoHead";
import {
  Button,
  Container,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Skeleton,
  Textarea,
} from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";
import { useWebsiteSettings } from "../hooks/useWebsiteSettings";
import { buildBreadcrumbSchema, buildLocalAreaSummary } from "../lib/seo";
import {
  cancelCustomerSubscription,
  createCustomerSubscription,
  fetchMySubscriptions,
  fetchPublicSubscriptionPackages,
  pauseCustomerSubscription,
  renewCustomerSubscription,
  resumeCustomerSubscription,
  updateCustomerDeliveryDrop,
  updateCustomerSubscriptionSchedule,
} from "../lib/subscriptionsApi";
import type { CheckoutAddress, DeliverySlotOption } from "../types/checkout";
import type { PaymentMethod, PaymentStatus } from "../types/order";
import type {
  CustomerSubscriptionRecord,
  PublicPackagesResponse,
  SubscriptionPackageRecord,
  SubscriptionStatus,
  SubscriptionType,
} from "../types/subscriptions";

const ALL_WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const;

const TYPE_LABEL: Record<SubscriptionType, string> = {
  WEEKLY_SNACK: "Weekly Snack Plan",
  MONTHLY_SNACK: "Monthly Snack Plan",
  WEEKLY_BREAKFAST: "Weekly Breakfast Plan",
};

const STATUS_STYLE: Record<SubscriptionStatus, { label: string; className: string }> = {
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

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getTomorrowIsoDate(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export default function SubscriptionsPage() {
  const { isAuthenticated } = useAuth();
  const { settings } = useWebsiteSettings();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = searchParams.get("tab") === "my" ? "my" : "plans";
  const [activeTab, setActiveTab] = useState<"plans" | "my">(initialTab);

  const [publicData, setPublicData] = useState<PublicPackagesResponse | null>(null);
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [plansError, setPlansError] = useState<string | null>(null);

  const [mySubscriptions, setMySubscriptions] = useState<CustomerSubscriptionRecord[]>([]);
  const [addresses, setAddresses] = useState<CheckoutAddress[]>([]);
  const [customerSlots, setCustomerSlots] = useState<DeliverySlotOption[]>([]);
  const [loadingMy, setLoadingMy] = useState(false);

  // Subscribe Modal
  const [selectedPkg, setSelectedPkg] = useState<SubscriptionPackageRecord | null>(null);
  const [subFulfillment, setSubFulfillment] = useState<"DELIVERY" | "PICKUP">("DELIVERY");
  const [subAddressId, setSubAddressId] = useState("");
  const [subDays, setSubDays] = useState<string[]>([]);
  const [subSlot, setSubSlot] = useState("");
  const [subStartDate, setSubStartDate] = useState(getTomorrowIsoDate);
  const [subInstructions, setSubInstructions] = useState("");
  const [subPaymentMethod, setSubPaymentMethod] = useState<PaymentMethod>("UPI_ON_DELIVERY");
  const [submittingSubscribe, setSubmittingSubscribe] = useState(false);
  const [subscribeError, setSubscribeError] = useState<string | null>(null);

  // Edit Schedule Modal
  const [editingSub, setEditingSub] = useState<CustomerSubscriptionRecord | null>(null);
  const [editDays, setEditDays] = useState<string[]>([]);
  const [editSlot, setEditSlot] = useState("");
  const [editInstructions, setEditInstructions] = useState("");
  const [savingSchedule, setSavingSchedule] = useState(false);

  // Cancel Modal
  const [cancellingSub, setCancellingSub] = useState<CustomerSubscriptionRecord | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [submittingCancel, setSubmittingCancel] = useState(false);

  // Expanded detail panels per subscription
  const [expandedScheduleId, setExpandedScheduleId] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const loadPlans = useCallback(() => {
    setLoadingPlans(true);
    setPlansError(null);
    fetchPublicSubscriptionPackages()
      .then((res) => {
        setPublicData(res);
      })
      .catch((err: unknown) => {
        setPlansError(err instanceof Error ? err.message : "Failed to load subscription packages.");
      })
      .finally(() => setLoadingPlans(false));
  }, []);

  const loadMySubscriptions = useCallback(() => {
    if (!isAuthenticated) {
      setMySubscriptions([]);
      return;
    }
    setLoadingMy(true);
    fetchMySubscriptions()
      .then((res) => {
        setMySubscriptions(res.items);
        setAddresses(res.addresses);
        setCustomerSlots(res.deliveryConfig.deliverySlots);
        const serviceable = res.addresses.find((a) => a.isServiceable);
        if (serviceable) {
          setSubAddressId((prev) => prev || serviceable.id);
        }
      })
      .catch(() => {
        // Silently defer error toast unless on my tab
      })
      .finally(() => setLoadingMy(false));
  }, [isAuthenticated]);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  useEffect(() => {
    loadMySubscriptions();
  }, [loadMySubscriptions]);

  const switchTab = (tab: "plans" | "my") => {
    setActiveTab(tab);
    setSearchParams(tab === "my" ? { tab: "my" } : {});
  };

  const openSubscribeModal = (pkg: SubscriptionPackageRecord) => {
    if (!isAuthenticated) {
      toast.info("Please sign in to start a recurring meal or snack subscription.");
      navigate("/login?redirect=/subscriptions");
      return;
    }
    const cfg = publicData?.deliveryConfig;
    const defaultFulfillment = cfg?.isDeliveryEnabled ? "DELIVERY" : "PICKUP";
    const serviceableAddr = addresses.find((a) => a.isServiceable) ?? addresses[0];
    setSelectedPkg(pkg);
    setSubFulfillment(defaultFulfillment);
    setSubAddressId(serviceableAddr?.id ?? "");
    const openDaySet: readonly string[] = cfg?.operatingDays ?? ALL_WEEKDAYS;
    setSubDays(pkg.defaultDeliveryDays.filter((d) => openDaySet.includes(d)));
    const availableSlots = customerSlots.length > 0 ? customerSlots : (cfg?.deliverySlots ?? []);
    const matchedSlot =
      availableSlots.find((s) => s.id === pkg.defaultDeliverySlot) ?? availableSlots[0];
    setSubSlot(matchedSlot?.id ?? "MORNING_08_10");
    setSubStartDate(getTomorrowIsoDate());
    setSubInstructions("");
    setSubPaymentMethod("UPI_ON_DELIVERY");
    setSubscribeError(null);
  };

  const toggleDayInList = (days: string[], day: string): string[] =>
    days.includes(day) ? days.filter((d) => d !== day) : [...days, day];

  const handleConfirmSubscribe = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedPkg) return;
    setSubscribeError(null);

    if (subFulfillment === "DELIVERY" && !subAddressId) {
      setSubscribeError("Please select or add a serviceable delivery address first.");
      return;
    }
    if (subDays.length === 0) {
      setSubscribeError("Select at least one recurring delivery day.");
      return;
    }

    setSubmittingSubscribe(true);
    try {
      const res = await createCustomerSubscription({
        packageId: selectedPkg.id,
        fulfillmentType: subFulfillment,
        addressId: subFulfillment === "DELIVERY" ? subAddressId : null,
        deliveryDays: subDays,
        deliverySlot: subSlot,
        startDate: subStartDate,
        deliveryInstructions: subInstructions.trim() || null,
        paymentMethod: subPaymentMethod,
        autoRenew: false,
      });
      toast.success(res.message);
      setSelectedPkg(null);
      loadMySubscriptions();
      switchTab("my");
      setExpandedScheduleId(res.subscription.id);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not create subscription.";
      setSubscribeError(msg);
      toast.error(msg);
    } finally {
      setSubmittingSubscribe(false);
    }
  };

  const handlePause = async (sub: CustomerSubscriptionRecord) => {
    setActionBusyId(sub.id);
    try {
      const res = await pauseCustomerSubscription(sub.id);
      toast.success(res.message);
      loadMySubscriptions();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not pause subscription.");
    } finally {
      setActionBusyId(null);
    }
  };

  const handleResume = async (sub: CustomerSubscriptionRecord) => {
    setActionBusyId(sub.id);
    try {
      const res = await resumeCustomerSubscription(sub.id);
      toast.success(res.message);
      loadMySubscriptions();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not resume subscription.");
    } finally {
      setActionBusyId(null);
    }
  };

  const handleManualRenew = async (sub: CustomerSubscriptionRecord) => {
    setActionBusyId(sub.id);
    try {
      const res = await renewCustomerSubscription(sub.id, sub.preferredPaymentMethod);
      toast.success(res.message);
      loadMySubscriptions();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not confirm cycle renewal.");
    } finally {
      setActionBusyId(null);
    }
  };

  const handleCancelSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!cancellingSub) return;
    setSubmittingCancel(true);
    try {
      const res = await cancelCustomerSubscription(cancellingSub.id, cancelReason.trim());
      toast.success(res.message);
      setCancellingSub(null);
      setCancelReason("");
      loadMySubscriptions();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not cancel subscription.");
    } finally {
      setSubmittingCancel(false);
    }
  };

  const openScheduleModal = (sub: CustomerSubscriptionRecord) => {
    setEditingSub(sub);
    setEditDays(sub.deliveryDays);
    setEditSlot(sub.deliverySlot);
    setEditInstructions(sub.deliveryInstructions ?? "");
  };

  const handleSaveSchedule = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingSub) return;
    if (editDays.length === 0) {
      toast.error("Select at least one recurring delivery day.");
      return;
    }
    setSavingSchedule(true);
    try {
      const res = await updateCustomerSubscriptionSchedule(editingSub.id, {
        deliveryDays: editDays,
        deliverySlot: editSlot,
        deliveryInstructions: editInstructions.trim() || null,
      });
      toast.success(res.message);
      setEditingSub(null);
      loadMySubscriptions();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not update schedule.");
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleToggleDrop = async (
    subId: string,
    deliveryId: string,
    action: "SKIP" | "RESTORE"
  ) => {
    setActionBusyId(deliveryId);
    try {
      const res = await updateCustomerDeliveryDrop(subId, deliveryId, action);
      toast.success(res.message);
      loadMySubscriptions();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not update delivery drop.");
    } finally {
      setActionBusyId(null);
    }
  };

  const operatingDays = publicData?.deliveryConfig.operatingDays ?? [...ALL_WEEKDAYS];
  const slots =
    customerSlots.length > 0 ? customerSlots : (publicData?.deliveryConfig.deliverySlots ?? []);

  return (
    <div className="bg-oat py-10 sm:py-14">
      <SeoHead
        title={`Daily Smoothie & Healthy Meal Subscriptions in Pune | ${settings.cafeName}`}
        description={`Subscribe to daily banana smoothies, weekly healthy breakfast boxes & roasted snack plans across ${buildLocalAreaSummary(settings.serviceAreas)}.`}
        canonicalPath="/subscriptions"
        keywords="healthy meal subscription Pune, daily smoothie delivery Pune, healthy breakfast subscription Pune"
        structuredData={buildBreadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Subscriptions", path: "/subscriptions" },
        ])}
      />
      <Container size="lg">
        {/* Hero Banner */}
        <div className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-forest/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-forest">
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Recurring Nourishment Plans
              </span>
              <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
                Healthy Food &amp; Snack Subscriptions
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                Stay consistent with weekly snack jars, monthly pantry drops, or dawn-fresh
                zero-maida breakfasts. Pause, customize your delivery days, or skip drops anytime.
              </p>
            </div>

            <div className="max-w-xs rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-950">
              <p className="inline-flex items-center gap-1.5 font-bold text-emerald-900">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                Transparent Manual Renewal Billing
              </p>
              <p className="mt-1 leading-relaxed text-emerald-800">
                {publicData?.billingPolicy.notice ??
                  "Zero unauthorized auto-debits. You confirm every cycle manually via Cash or UPI on delivery."}
              </p>
            </div>
          </div>

          {/* Tab Switcher */}
          <div className="mt-6 flex flex-wrap gap-2 border-t border-forest/10 pt-5">
            <button
              type="button"
              onClick={() => switchTab("plans")}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                activeTab === "plans"
                  ? "bg-forest text-oat shadow-sm"
                  : "border border-forest/15 bg-oat/50 text-ink-muted hover:text-forest"
              }`}
            >
              Available Subscriptions ({publicData?.packages.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => switchTab("my")}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                activeTab === "my"
                  ? "bg-forest text-oat shadow-sm"
                  : "border border-forest/15 bg-oat/50 text-ink-muted hover:text-forest"
              }`}
            >
              My Subscriptions ({mySubscriptions.length})
            </button>
          </div>
        </div>

        {/* Tab 1: Available Packages */}
        {activeTab === "plans" && (
          <div className="mt-8">
            {loadingPlans ? (
              <div className="grid gap-6 md:grid-cols-3">
                <Skeleton className="h-96 rounded-3xl" />
                <Skeleton className="h-96 rounded-3xl" />
                <Skeleton className="h-96 rounded-3xl" />
              </div>
            ) : plansError ? (
              <ErrorState
                title="Could not load subscription packages"
                message={plansError}
                onRetry={loadPlans}
              />
            ) : !publicData || publicData.packages.length === 0 ? (
              <EmptyState
                icon={<CalendarDays className="h-7 w-7" aria-hidden="true" />}
                title="No subscription plans available right now"
                description="Check back soon for fresh weekly breakfast and snack subscription packages."
              />
            ) : (
              <div className="grid gap-6 lg:grid-cols-3">
                {publicData.packages.map((pkg) => {
                  const savings =
                    pkg.compareAtPrice && pkg.compareAtPrice > pkg.price
                      ? pkg.compareAtPrice - pkg.price
                      : 0;
                  return (
                    <article
                      key={pkg.id}
                      className="flex flex-col justify-between rounded-3xl border border-forest/15 bg-white p-6 shadow-sm transition hover:border-forest/40 hover:shadow-md"
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="rounded-full bg-forest/10 px-3 py-1 text-xs font-bold text-forest">
                            {TYPE_LABEL[pkg.type]}
                          </span>
                          {pkg.badgeText && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-terracotta/15 px-2.5 py-0.5 text-xs font-bold text-terracotta">
                              <Sparkles className="h-3 w-3" aria-hidden="true" />
                              {pkg.badgeText}
                            </span>
                          )}
                        </div>

                        <h2 className="mt-4 font-display text-2xl font-bold text-ink">
                          {pkg.name}
                        </h2>
                        <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                          {pkg.description}
                        </p>

                        <div className="mt-5 flex items-baseline gap-2 border-y border-forest/10 py-4">
                          <span className="font-display text-3xl font-bold text-forest">
                            ₹{pkg.price}
                          </span>
                          {pkg.compareAtPrice && pkg.compareAtPrice > pkg.price && (
                            <span className="text-sm text-ink-muted line-through">
                              ₹{pkg.compareAtPrice}
                            </span>
                          )}
                          <span className="text-xs font-medium text-ink-muted">
                            / {pkg.durationDays} days · {pkg.deliveriesPerCycle} drops
                          </span>
                          {savings > 0 && (
                            <span className="ml-auto rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-900">
                              Save ₹{savings}
                            </span>
                          )}
                        </div>

                        <ul className="mt-4 space-y-2 text-xs text-ink">
                          {pkg.includedItems.map((item, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <CheckCircle2
                                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700"
                                aria-hidden="true"
                              />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>

                        <div className="mt-4 rounded-xl bg-oat/70 p-3 text-xs text-ink-muted">
                          <span className="font-semibold text-ink">Default Cadence:</span>{" "}
                          {pkg.defaultDeliveryDays.join(", ")} ({pkg.deliveriesPerCycle} deliveries
                          per cycle)
                        </div>
                      </div>

                      <div className="mt-6">
                        <Button
                          type="button"
                          variant="primary"
                          fullWidth
                          onClick={() => openSubscribeModal(pkg)}
                        >
                          {isAuthenticated ? "Subscribe Now" : "Sign In to Subscribe"}
                        </Button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: My Subscriptions */}
        {activeTab === "my" && (
          <div className="mt-8">
            {!isAuthenticated ? (
              <EmptyState
                icon={<RefreshCw className="h-7 w-7" aria-hidden="true" />}
                title="Sign in to view your subscriptions"
                description="Manage active food plans, pause or resume cycles, update delivery days, and view payment history."
                action={
                  <Link to="/login?redirect=/subscriptions">
                    <Button variant="primary">Sign In</Button>
                  </Link>
                }
              />
            ) : loadingMy ? (
              <div className="space-y-4">
                <Skeleton className="h-44 rounded-3xl" />
                <Skeleton className="h-44 rounded-3xl" />
              </div>
            ) : mySubscriptions.length === 0 ? (
              <EmptyState
                icon={<Calendar className="h-7 w-7" aria-hidden="true" />}
                title="No active or past subscriptions yet"
                description="Explore our weekly snack, monthly snack, or morning breakfast plans to start your healthy habit."
                action={
                  <Button variant="primary" onClick={() => switchTab("plans")}>
                    Browse Subscription Plans
                  </Button>
                }
              />
            ) : (
              <div className="space-y-5">
                {mySubscriptions.map((sub) => {
                  const statusMeta = STATUS_STYLE[sub.status];
                  const isExpanded = expandedScheduleId === sub.id;
                  const latestReminder = sub.reminders[0];
                  const upcomingCount = sub.deliveries.filter(
                    (d) => d.status === "SCHEDULED"
                  ).length;

                  return (
                    <article
                      key={sub.id}
                      className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm"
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
                              Manual Renewal Only · No Auto-Charge
                            </span>
                          </div>
                          <h2 className="mt-2 font-display text-2xl font-bold text-ink">
                            {sub.package.name}
                          </h2>
                          <p className="mt-1 text-xs text-ink-muted">
                            {sub.fulfillmentType === "PICKUP"
                              ? `Kitchen Self-Pickup · ${sub.pickupAddressSnapshot ?? "Pune Kitchen"}`
                              : sub.addressSnapshot
                                ? `Delivering to ${sub.addressSnapshot.label} (${sub.addressSnapshot.addressLine1}, ${sub.addressSnapshot.pincode})`
                                : "Home Delivery"}
                          </p>
                        </div>

                        <div className="text-right">
                          <p className="font-display text-2xl font-bold text-forest">
                            ₹{sub.pricePerCycle}
                            <span className="text-xs font-normal text-ink-muted">
                              {" "}
                              / {sub.durationDays}d
                            </span>
                          </p>
                          <p className="mt-0.5 text-xs text-ink-muted">
                            Next Renewal:{" "}
                            <strong className="text-ink">{formatDate(sub.nextRenewalDate)}</strong>
                          </p>
                        </div>
                      </div>

                      {latestReminder && sub.status !== "CANCELLED" && (
                        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
                          <Bell
                            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                            aria-hidden="true"
                          />
                          <div>
                            <p className="font-bold">Renewal Reminder</p>
                            <p className="mt-0.5">{latestReminder.message}</p>
                          </div>
                        </div>
                      )}

                      <div className="mt-4 grid gap-3 rounded-2xl bg-oat/60 p-4 text-xs sm:grid-cols-3">
                        <div>
                          <span className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                            Recurring Delivery Days
                          </span>
                          <span className="mt-0.5 block font-semibold text-ink">
                            {sub.deliveryDays.join(", ")}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                            Preferred Time Slot
                          </span>
                          <span className="mt-0.5 block font-semibold text-ink">
                            {sub.deliverySlotLabel}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                            Billing Preference
                          </span>
                          <span className="mt-0.5 block font-semibold text-ink">
                            {sub.preferredPaymentMethod.replace(/_/g, " ")} ({upcomingCount}{" "}
                            scheduled drops)
                          </span>
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="mt-4 flex flex-wrap items-center gap-2.5">
                        {sub.status === "ACTIVE" && (
                          <>
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              loading={actionBusyId === sub.id}
                              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                              onClick={() => void handleManualRenew(sub)}
                            >
                              Renew Next Cycle
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              leftIcon={<Clock className="h-3.5 w-3.5" />}
                              onClick={() => openScheduleModal(sub)}
                            >
                              Edit Schedule
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              loading={actionBusyId === sub.id}
                              leftIcon={<PauseCircle className="h-3.5 w-3.5" />}
                              onClick={() => void handlePause(sub)}
                            >
                              Pause
                            </Button>
                          </>
                        )}

                        {sub.status === "PAUSED" && (
                          <>
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              loading={actionBusyId === sub.id}
                              leftIcon={<PlayCircle className="h-3.5 w-3.5" />}
                              onClick={() => void handleResume(sub)}
                            >
                              Resume Subscription
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => openScheduleModal(sub)}
                            >
                              Edit Schedule
                            </Button>
                          </>
                        )}

                        {sub.status !== "CANCELLED" && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="text-red-700 hover:bg-red-50"
                            leftIcon={<XCircle className="h-3.5 w-3.5" />}
                            onClick={() => {
                              setCancellingSub(sub);
                              setCancelReason("");
                            }}
                          >
                            Cancel Subscription
                          </Button>
                        )}

                        <button
                          type="button"
                          onClick={() => setExpandedScheduleId(isExpanded ? null : sub.id)}
                          className="ml-auto text-xs font-bold text-forest underline hover:text-terracotta"
                        >
                          {isExpanded
                            ? "Hide Drops & Payments"
                            : `View Deliveries (${sub.deliveries.length}) & Payments (${sub.payments.length})`}
                        </button>
                      </div>

                      {/* Expanded Deliveries & Payments */}
                      {isExpanded && (
                        <div className="mt-5 grid gap-5 border-t border-forest/10 pt-5 lg:grid-cols-2">
                          <div>
                            <h3 className="text-xs font-bold uppercase tracking-wider text-forest">
                              Recurring Delivery Schedule
                            </h3>
                            <div className="mt-2.5 max-h-64 divide-y divide-forest/10 overflow-y-auto rounded-2xl border border-forest/15">
                              {sub.deliveries.map((d) => (
                                <div
                                  key={d.id}
                                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                                >
                                  <div>
                                    <p className="font-semibold text-ink">
                                      {formatDate(d.scheduledDate)} ({d.dayCode})
                                    </p>
                                    <p className="text-[11px] text-ink-muted">{d.slotLabel}</p>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                        d.status === "DELIVERED"
                                          ? "bg-emerald-100 text-emerald-900"
                                          : d.status === "SCHEDULED"
                                            ? "bg-forest/10 text-forest"
                                            : "bg-gray-200 text-gray-700"
                                      }`}
                                    >
                                      {d.status}
                                    </span>
                                    {sub.status === "ACTIVE" && d.status === "SCHEDULED" && (
                                      <button
                                        type="button"
                                        disabled={actionBusyId === d.id}
                                        onClick={() => void handleToggleDrop(sub.id, d.id, "SKIP")}
                                        className="text-[11px] font-bold text-terracotta underline"
                                      >
                                        Skip
                                      </button>
                                    )}
                                    {sub.status === "ACTIVE" && d.status === "SKIPPED" && (
                                      <button
                                        type="button"
                                        disabled={actionBusyId === d.id}
                                        onClick={() =>
                                          void handleToggleDrop(sub.id, d.id, "RESTORE")
                                        }
                                        className="text-[11px] font-bold text-forest underline"
                                      >
                                        Restore
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>

                          <div>
                            <h3 className="text-xs font-bold uppercase tracking-wider text-forest">
                              Subscription Payment History
                            </h3>
                            <div className="mt-2.5 max-h-64 divide-y divide-forest/10 overflow-y-auto rounded-2xl border border-forest/15">
                              {sub.payments.map((p) => (
                                <div
                                  key={p.id}
                                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                                >
                                  <div>
                                    <p className="font-semibold text-ink">
                                      Cycle #{p.cycleNumber} · ₹{p.amount}
                                    </p>
                                    <p className="text-[11px] text-ink-muted">
                                      {formatDate(p.billingPeriodStart)} →{" "}
                                      {formatDate(p.billingPeriodEnd)} ·{" "}
                                      {p.paymentMethod.replace(/_/g, " ")}
                                    </p>
                                  </div>
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                      PAYMENT_STATUS_STYLE[p.paymentStatus]
                                    }`}
                                  >
                                    {p.paymentStatus}
                                  </span>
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
            )}
          </div>
        )}
      </Container>

      {/* Subscribe Modal */}
      <Modal
        open={Boolean(selectedPkg)}
        onClose={() => !submittingSubscribe && setSelectedPkg(null)}
        title={selectedPkg ? `Subscribe: ${selectedPkg.name}` : "Subscribe"}
        size="lg"
      >
        {selectedPkg && (
          <form onSubmit={(e) => void handleConfirmSubscribe(e)} className="space-y-4">
            {subscribeError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
              >
                {subscribeError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-oat/70 p-4 text-sm">
              <div>
                <p className="font-bold text-ink">{selectedPkg.name}</p>
                <p className="text-xs text-ink-muted">
                  {selectedPkg.deliveriesPerCycle} scheduled drops across {selectedPkg.durationDays}{" "}
                  days
                </p>
              </div>
              <p className="font-display text-2xl font-bold text-forest">₹{selectedPkg.price}</p>
            </div>

            {/* Fulfillment Type */}
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                disabled={!publicData?.deliveryConfig.isDeliveryEnabled}
                onClick={() => setSubFulfillment("DELIVERY")}
                className={`flex items-center gap-2.5 rounded-2xl border p-3.5 text-left text-xs ${
                  subFulfillment === "DELIVERY"
                    ? "border-forest bg-forest/5 font-bold ring-2 ring-forest/20"
                    : "border-forest/15 bg-white"
                }`}
              >
                <Truck className="h-4 w-4 text-terracotta" aria-hidden="true" />
                Home Delivery
              </button>
              <button
                type="button"
                disabled={!publicData?.deliveryConfig.isPickupEnabled}
                onClick={() => setSubFulfillment("PICKUP")}
                className={`flex items-center gap-2.5 rounded-2xl border p-3.5 text-left text-xs ${
                  subFulfillment === "PICKUP"
                    ? "border-forest bg-forest/5 font-bold ring-2 ring-forest/20"
                    : "border-forest/15 bg-white"
                }`}
              >
                <Store className="h-4 w-4 text-forest" aria-hidden="true" />
                Kitchen Self-Pickup
              </button>
            </div>

            {subFulfillment === "DELIVERY" && (
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                    Delivery Address *
                  </label>
                  <Link to="/addresses" className="text-xs font-semibold text-forest underline">
                    Manage Addresses
                  </Link>
                </div>
                {addresses.length === 0 ? (
                  <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    No saved address found. Please add an address in{" "}
                    <Link to="/addresses" className="font-bold underline">
                      My Addresses
                    </Link>{" "}
                    first or choose Self-Pickup.
                  </p>
                ) : (
                  <select
                    value={subAddressId}
                    onChange={(e) => setSubAddressId(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-forest/20 bg-white px-3 py-2.5 text-sm text-ink focus:border-forest focus:outline-none"
                  >
                    {addresses.map((addr) => (
                      <option key={addr.id} value={addr.id} disabled={!addr.isServiceable}>
                        {addr.label} — {addr.addressLine1}, {addr.pincode}{" "}
                        {!addr.isServiceable ? "(Unserviceable)" : ""}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {/* Start Date & Time Slot */}
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Start Date *"
                type="date"
                min={getTomorrowIsoDate()}
                required
                value={subStartDate}
                onChange={(e) => setSubStartDate(e.target.value)}
              />
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Delivery Time Slot *
                </label>
                <select
                  value={subSlot}
                  onChange={(e) => setSubSlot(e.target.value)}
                  className="w-full rounded-xl border border-forest/20 bg-white px-3 py-2.5 text-sm text-ink focus:border-forest focus:outline-none"
                >
                  {slots.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label} ({s.windowText})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Recurring Delivery Days */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-ink-muted">
                Recurring Delivery Days *
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                {ALL_WEEKDAYS.map((day) => {
                  const isKitchenOpen = operatingDays.includes(day);
                  const selected = subDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      disabled={!isKitchenOpen}
                      onClick={() => setSubDays((prev) => toggleDayInList(prev, day))}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                        !isKitchenOpen
                          ? "cursor-not-allowed border-gray-200 bg-gray-100 text-gray-400"
                          : selected
                            ? "border-forest bg-forest text-oat"
                            : "border-forest/20 bg-white text-ink hover:border-forest"
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Payment Preference (Manual Renewal Only) */}
            <div className="rounded-2xl border border-forest/15 bg-oat/50 p-4">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-forest">
                <CreditCard className="h-3.5 w-3.5 text-terracotta" aria-hidden="true" />
                Cycle Payment Method (Manual Renewal Only)
              </p>
              <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setSubPaymentMethod("UPI_ON_DELIVERY")}
                  className={`rounded-xl border p-3 text-left text-xs ${
                    subPaymentMethod === "UPI_ON_DELIVERY"
                      ? "border-forest bg-white font-bold ring-2 ring-forest/20"
                      : "border-forest/15 bg-white"
                  }`}
                >
                  UPI on Delivery / Pickup
                </button>
                <button
                  type="button"
                  onClick={() => setSubPaymentMethod("CASH_ON_DELIVERY")}
                  className={`rounded-xl border p-3 text-left text-xs ${
                    subPaymentMethod === "CASH_ON_DELIVERY"
                      ? "border-forest bg-white font-bold ring-2 ring-forest/20"
                      : "border-forest/15 bg-white"
                  }`}
                >
                  Cash on Delivery / Pickup
                </button>
              </div>
              <p className="mt-2 text-[11px] text-ink-muted">
                No automatic recurring charges will be debited. Future cycles require your manual
                renewal confirmation.
              </p>
            </div>

            <Textarea
              label="Recurring Delivery Notes"
              rows={2}
              maxLength={300}
              placeholder="Optional instructions (e.g., Leave morning box at security gate)"
              value={subInstructions}
              onChange={(e) => setSubInstructions(e.target.value)}
            />

            <div className="flex justify-end gap-2.5 border-t border-forest/10 pt-4">
              <Button
                type="button"
                variant="ghost"
                disabled={submittingSubscribe}
                onClick={() => setSelectedPkg(null)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={submittingSubscribe}>
                Confirm Subscription · ₹{selectedPkg.price}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Edit Schedule Modal */}
      <Modal
        open={Boolean(editingSub)}
        onClose={() => !savingSchedule && setEditingSub(null)}
        title={editingSub ? `Edit Schedule: ${editingSub.subscriptionNumber}` : "Edit Schedule"}
        size="md"
      >
        {editingSub && (
          <form onSubmit={(e) => void handleSaveSchedule(e)} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-ink-muted">
                Recurring Delivery Days *
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                {ALL_WEEKDAYS.map((day) => {
                  const isKitchenOpen = operatingDays.includes(day);
                  const selected = editDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      disabled={!isKitchenOpen}
                      onClick={() => setEditDays((prev) => toggleDayInList(prev, day))}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                        !isKitchenOpen
                          ? "cursor-not-allowed border-gray-200 bg-gray-100 text-gray-400"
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
                Delivery Time Slot *
              </label>
              <select
                value={editSlot}
                onChange={(e) => setEditSlot(e.target.value)}
                className="w-full rounded-xl border border-forest/20 bg-white px-3 py-2.5 text-sm text-ink focus:border-forest focus:outline-none"
              >
                {slots.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label} ({s.windowText})
                  </option>
                ))}
              </select>
            </div>

            <Textarea
              label="Delivery Instructions"
              rows={2}
              maxLength={300}
              value={editInstructions}
              onChange={(e) => setEditInstructions(e.target.value)}
            />

            <div className="flex justify-end gap-2.5 border-t border-forest/10 pt-4">
              <Button
                type="button"
                variant="ghost"
                disabled={savingSchedule}
                onClick={() => setEditingSub(null)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={savingSchedule}>
                Save Schedule
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Cancel Subscription Modal */}
      <Modal
        open={Boolean(cancellingSub)}
        onClose={() => !submittingCancel && setCancellingSub(null)}
        title={
          cancellingSub
            ? `Cancel Subscription ${cancellingSub.subscriptionNumber}?`
            : "Cancel Subscription"
        }
        size="sm"
      >
        <form onSubmit={(e) => void handleCancelSubmit(e)} className="space-y-4">
          <p className="text-xs leading-relaxed text-ink-muted">
            Cancelling stops all upcoming scheduled deliveries and prevents future renewal cycles.
            You can also pause temporarily instead if you only need a short break.
          </p>
          <Textarea
            label="Reason (Optional)"
            rows={2}
            maxLength={250}
            placeholder="Let us know why you are cancelling..."
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
          />
          <div className="flex justify-end gap-2.5 border-t border-forest/10 pt-3">
            <Button
              type="button"
              variant="ghost"
              disabled={submittingCancel}
              onClick={() => setCancellingSub(null)}
            >
              Keep Plan
            </Button>
            <Button type="submit" variant="danger" loading={submittingCancel}>
              Confirm Cancel
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
