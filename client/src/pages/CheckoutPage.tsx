import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import DietBadge from "../components/DietBadge";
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
import { createCustomerAddress } from "../lib/authApi";
import { fetchCheckoutSummary, submitCheckoutSession } from "../lib/checkoutApi";
import type { AddressPayload } from "../types/auth";
import type { CheckoutSessionConfirmation, CheckoutSummaryResponse } from "../types/checkout";

const LABEL_PRESETS = ["Home", "Work", "Other"] as const;
const INSTRUCTION_CHIPS = [
  "Leave at doorstep (contactless)",
  "Call on arrival at gate",
  "Do not ring doorbell",
  "No plastic cutlery needed",
];

function normalizePhoneInput(raw: string): string {
  const cleaned = raw.replace(/[\s\-()]/g, "");
  if (cleaned.startsWith("+91") && cleaned.length === 13) return cleaned.slice(3);
  if (cleaned.startsWith("91") && cleaned.length === 12) return cleaned.slice(2);
  return cleaned;
}

export default function CheckoutPage() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [summary, setSummary] = useState<CheckoutSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedAddressId, setSelectedAddressId] = useState<string>("");
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [selectedSlot, setSelectedSlot] = useState<string>("ASAP");
  const [deliveryInstructions, setDeliveryInstructions] = useState<string>("");

  const [placingOrder, setPlacingOrder] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<CheckoutSessionConfirmation | null>(null);

  // Add Address Modal State
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);
  const [addrForm, setAddrForm] = useState({
    label: "Home",
    recipientName: "",
    contactPhone: "",
    addressLine1: "",
    addressLine2: "",
    landmark: "",
    city: "Bengaluru",
    state: "Karnataka",
    pincode: "",
    deliveryNotes: "",
    isDefault: true,
  });
  const [addrErrors, setAddrErrors] = useState<Record<string, string | undefined>>({});

  const loadCheckout = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchCheckoutSummary()
      .then((res) => {
        setSummary(res);

        const defaultAddr =
          (res.savedDraft?.addressId
            ? res.addresses.find((a) => a.id === res.savedDraft?.addressId)
            : undefined) ??
          res.addresses.find((a) => a.isDefault) ??
          res.addresses[0];
        setSelectedAddressId(defaultAddr?.id ?? "");

        const validDates = new Set(res.deliveryDates.map((d) => d.date));
        const initialDate =
          res.savedDraft?.deliveryDate && validDates.has(res.savedDraft.deliveryDate)
            ? res.savedDraft.deliveryDate
            : (res.deliveryDates[0]?.date ?? "");
        setSelectedDate(initialDate);

        const dateMeta = res.deliveryDates.find((d) => d.date === initialDate);
        const initialSlot =
          res.savedDraft?.deliverySlot &&
          (res.savedDraft.deliverySlot !== "ASAP" || dateMeta?.isToday)
            ? res.savedDraft.deliverySlot
            : dateMeta?.isToday
              ? "ASAP"
              : (res.deliverySlots.find((s) => !s.sameDayOnly)?.id ?? "MORNING_08_10");
        setSelectedSlot(initialSlot);

        setDeliveryInstructions(res.defaultDeliveryInstructions ?? "");
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to load checkout details.");
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadCheckout();
  }, [loadCheckout]);

  const selectedDateMeta = useMemo(
    () => summary?.deliveryDates.find((d) => d.date === selectedDate),
    [summary, selectedDate]
  );

  const handleDateSelect = (isoDate: string) => {
    setConfirmation(null);
    setSubmitError(null);
    setSelectedDate(isoDate);

    const meta = summary?.deliveryDates.find((d) => d.date === isoDate);
    if (!meta?.isToday && selectedSlot === "ASAP") {
      const nextValid = summary?.deliverySlots.find((s) => !s.sameDayOnly)?.id ?? "MORNING_08_10";
      setSelectedSlot(nextValid);
    }
  };

  const openNewAddressModal = () => {
    setAddrErrors({});
    setAddrForm({
      label: "Home",
      recipientName: user?.fullName ?? "",
      contactPhone: user?.phone ?? "",
      addressLine1: "",
      addressLine2: "",
      landmark: "",
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "",
      deliveryNotes: "",
      isDefault: (summary?.addresses.length ?? 0) === 0,
    });
    setAddressModalOpen(true);
  };

  const validateNewAddress = (): boolean => {
    const next: Record<string, string | undefined> = {};
    if (addrForm.label.trim().length < 2) next.label = "Enter an address label (e.g. Home, Work).";
    if (addrForm.recipientName.trim().length < 2)
      next.recipientName = "Recipient name is required.";
    if (!/^[6-9]\d{9}$/.test(normalizePhoneInput(addrForm.contactPhone))) {
      next.contactPhone = "Enter a valid 10-digit Indian mobile number.";
    }
    if (addrForm.addressLine1.trim().length < 5) {
      next.addressLine1 = "Enter flat/house no. and street details (min 5 characters).";
    }
    if (addrForm.city.trim().length < 2) next.city = "City is required.";
    if (addrForm.state.trim().length < 2) next.state = "State is required.";
    if (!/^[1-9]\d{5}$/.test(addrForm.pincode.trim())) {
      next.pincode = "Enter a valid 6-digit Indian pincode.";
    }
    setAddrErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSaveAddress = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!validateNewAddress()) return;

    const payload: AddressPayload = {
      label: addrForm.label.trim(),
      recipientName: addrForm.recipientName.trim(),
      contactPhone: normalizePhoneInput(addrForm.contactPhone),
      addressLine1: addrForm.addressLine1.trim(),
      addressLine2: addrForm.addressLine2.trim() || null,
      landmark: addrForm.landmark.trim() || null,
      city: addrForm.city.trim(),
      state: addrForm.state.trim(),
      pincode: addrForm.pincode.trim(),
      deliveryNotes: addrForm.deliveryNotes.trim() || null,
      isDefault: addrForm.isDefault,
    };

    setSavingAddress(true);
    try {
      const res = await createCustomerAddress(payload);
      toast.success(res.message);
      setAddressModalOpen(false);
      const refreshed = await fetchCheckoutSummary();
      setSummary(refreshed);
      setSelectedAddressId(res.address.id);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not save delivery address.");
    } finally {
      setSavingAddress(false);
    }
  };

  const appendInstructionChip = (chip: string) => {
    setConfirmation(null);
    setDeliveryInstructions((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return chip;
      if (trimmed.toLowerCase().includes(chip.toLowerCase())) return prev;
      return `${trimmed}; ${chip}`.slice(0, 300);
    });
  };

  const handlePlaceOrder = async () => {
    if (!summary) return;
    setSubmitError(null);
    setConfirmation(null);

    if (!selectedAddressId) {
      const msg = "Please select or add a delivery address.";
      setSubmitError(msg);
      toast.error(msg);
      return;
    }

    if (!selectedDate || !selectedSlot) {
      const msg = "Please choose a preferred delivery date and time slot.";
      setSubmitError(msg);
      toast.error(msg);
      return;
    }

    if (!summary.pricing.meetsMinOrder) {
      const msg = `Minimum order amount is ₹${summary.pricing.minOrderAmount}. Add ₹${summary.pricing.amountToMinOrder} more to continue.`;
      setSubmitError(msg);
      toast.error(msg);
      return;
    }

    setPlacingOrder(true);
    try {
      const result = await submitCheckoutSession({
        addressId: selectedAddressId,
        deliveryDate: selectedDate,
        deliverySlot: selectedSlot,
        deliveryInstructions: deliveryInstructions.trim() || null,
      });
      setConfirmation(result);
      toast.success(`Checkout verified! Payable total: ₹${result.pricing.payableTotal}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Checkout validation failed.";
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setPlacingOrder(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-oat py-10 sm:py-14">
        <Container size="lg">
          <Skeleton className="h-9 w-56" />
          <div className="mt-8 grid gap-8 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <Skeleton className="h-56 rounded-3xl" />
              <Skeleton className="h-48 rounded-3xl" />
              <Skeleton className="h-40 rounded-3xl" />
            </div>
            <div className="lg:col-span-5">
              <Skeleton className="h-96 rounded-3xl" />
            </div>
          </div>
        </Container>
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="bg-oat py-12">
        <Container size="md">
          <ErrorState
            title="Could not load checkout"
            message={error ?? "Unable to prepare checkout summary."}
            onRetry={loadCheckout}
          />
        </Container>
      </div>
    );
  }

  if (summary.cart.items.length === 0) {
    return (
      <div className="bg-oat py-14">
        <Container size="md">
          <EmptyState
            icon={<ShoppingBag className="h-7 w-7" aria-hidden="true" />}
            title="Your Cart Is Empty"
            description="Add freshly prepared healthy dishes to your cart before proceeding to checkout."
            action={
              <Link to="/menu">
                <Button variant="primary" rightIcon={<ArrowRight className="h-4 w-4" />}>
                  Explore Menu
                </Button>
              </Link>
            }
          />
        </Container>
      </div>
    );
  }

  const { cart, addresses, deliveryConfig, pricing, deliveryDates, deliverySlots } = summary;
  const canSubmit =
    deliveryConfig.isAcceptingOrders &&
    !cart.hasUnavailableItems &&
    pricing.meetsMinOrder &&
    Boolean(selectedAddressId) &&
    Boolean(selectedDate) &&
    Boolean(selectedSlot);

  return (
    <div className="bg-oat py-10 sm:py-14">
      <Container size="lg">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-forest/10 pb-6">
          <div>
            <Link
              to="/cart"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest hover:text-terracotta"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Shopping Cart
            </Link>
            <h1 className="mt-2 font-display text-3xl font-bold text-ink">Checkout</h1>
            <p className="mt-1 text-sm text-ink-muted">
              Confirm delivery address, schedule your batch slot, and review final payable total.
            </p>
          </div>

          <div className="rounded-2xl border border-forest/15 bg-white px-4 py-2.5 text-xs">
            <p className="font-semibold text-forest">
              Kitchen Hours: {deliveryConfig.operatingHours}
            </p>
            <p className="text-ink-muted">
              Service Areas: {deliveryConfig.serviceAreas.slice(0, 4).join(", ")}
              {deliveryConfig.serviceAreas.length > 4 ? " + more" : ""}
            </p>
          </div>
        </div>

        {/* Kitchen Paused Banner */}
        {!deliveryConfig.isAcceptingOrders && (
          <div
            role="alert"
            className="mt-6 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-900"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
            <div>
              <p className="font-bold">Orders Temporarily Paused</p>
              <p className="text-xs">
                Akshav Healthy Cafe is not accepting new deliveries at this moment. Please check
                back shortly.
              </p>
            </div>
          </div>
        )}

        {/* Unavailable Cart Items Banner */}
        {cart.hasUnavailableItems && (
          <div
            role="alert"
            className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-900"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
              <div>
                <p className="font-bold">Remove unavailable items before placing order</p>
                <p className="text-xs text-red-800">
                  {cart.unavailableItemCount} item{cart.unavailableItemCount === 1 ? "" : "s"} in
                  your cart became unavailable.
                </p>
              </div>
            </div>
            <Link to="/cart">
              <Button variant="outline" size="sm">
                Update Cart
              </Button>
            </Link>
          </div>
        )}

        <div className="mt-8 grid gap-8 lg:grid-cols-12 lg:items-start">
          {/* Left Column: Address, Date/Time Slot, Instructions */}
          <div className="space-y-6 lg:col-span-7">
            {/* 1. Delivery Address Selection */}
            <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-forest text-xs font-bold text-oat">
                    1
                  </span>
                  <div>
                    <h2 className="font-display text-xl font-semibold text-ink">
                      Delivery Address
                    </h2>
                    <p className="text-xs text-ink-muted">
                      Choose where we should deliver your fresh order
                    </p>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  leftIcon={<Plus className="h-4 w-4" />}
                  onClick={openNewAddressModal}
                >
                  Add New Address
                </Button>
              </div>

              {addresses.length === 0 ? (
                <div className="mt-5 rounded-2xl border border-dashed border-forest/25 bg-oat/50 p-6 text-center">
                  <MapPin className="mx-auto h-6 w-6 text-terracotta" aria-hidden="true" />
                  <p className="mt-2 text-sm font-semibold text-ink">No delivery addresses saved</p>
                  <p className="mt-1 text-xs text-ink-muted">
                    Add your home, office, or preferred drop location to proceed.
                  </p>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    className="mt-4"
                    leftIcon={<Plus className="h-4 w-4" />}
                    onClick={openNewAddressModal}
                  >
                    Add Delivery Address
                  </Button>
                </div>
              ) : (
                <div
                  className="mt-5 grid gap-3 sm:grid-cols-2"
                  role="radiogroup"
                  aria-label="Saved delivery addresses"
                >
                  {addresses.map((addr) => {
                    const selected = selectedAddressId === addr.id;
                    return (
                      <button
                        key={addr.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => {
                          setSelectedAddressId(addr.id);
                          setConfirmation(null);
                          setSubmitError(null);
                        }}
                        className={`flex flex-col items-start rounded-2xl border p-4 text-left transition ${
                          selected
                            ? "border-forest bg-forest/5 ring-2 ring-forest/20"
                            : "border-forest/15 bg-white hover:border-forest/40"
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="font-semibold text-ink">{addr.label}</span>
                          {addr.isDefault && (
                            <span className="rounded-full bg-forest px-2 py-0.5 text-[10px] font-bold uppercase text-oat">
                              Default
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 text-xs font-semibold text-ink">
                          {addr.recipientName}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-muted">
                          <Phone className="h-3 w-3 text-terracotta" aria-hidden="true" />
                          {addr.contactPhone}
                        </p>
                        <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                          {addr.addressLine1}
                          {addr.addressLine2 ? `, ${addr.addressLine2}` : ""}
                          <br />
                          {addr.city}, {addr.state} – {addr.pincode}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 2. Delivery Date & Time Slot */}
            <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-forest text-xs font-bold text-oat">
                  2
                </span>
                <div>
                  <h2 className="font-display text-xl font-semibold text-ink">
                    Preferred Delivery Date &amp; Time Slot
                  </h2>
                  <p className="text-xs text-ink-muted">
                    Every dish is cooked fresh specifically for your chosen batch window
                  </p>
                </div>
              </div>

              {/* Date Picker */}
              <div className="mt-5">
                <label className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-forest">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  Select Delivery Date
                </label>
                <div
                  className="grid gap-2.5 sm:grid-cols-3"
                  role="radiogroup"
                  aria-label="Delivery date"
                >
                  {deliveryDates.map((d) => {
                    const active = selectedDate === d.date;
                    return (
                      <button
                        key={d.date}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => handleDateSelect(d.date)}
                        className={`rounded-xl border px-3 py-2.5 text-center text-xs font-semibold transition ${
                          active
                            ? "border-forest bg-forest text-oat shadow-sm"
                            : "border-forest/15 bg-oat/50 text-ink hover:border-forest/40"
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Time Slot Picker */}
              <div className="mt-5">
                <label className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-forest">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  Select Time Slot
                </label>
                <div
                  className="grid gap-2.5 sm:grid-cols-2"
                  role="radiogroup"
                  aria-label="Delivery time slot"
                >
                  {deliverySlots.map((slot) => {
                    const disabled = slot.sameDayOnly && !selectedDateMeta?.isToday;
                    const active = selectedSlot === slot.id;
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        disabled={disabled}
                        onClick={() => {
                          if (!disabled) {
                            setSelectedSlot(slot.id);
                            setConfirmation(null);
                            setSubmitError(null);
                          }
                        }}
                        className={`rounded-xl border p-3 text-left transition ${
                          disabled
                            ? "cursor-not-allowed border-gray-200 bg-gray-100 text-gray-400"
                            : active
                              ? "border-forest bg-forest/5 ring-2 ring-forest/20"
                              : "border-forest/15 bg-white hover:border-forest/40"
                        }`}
                      >
                        <p className="text-xs font-bold text-ink">{slot.label}</p>
                        <p className="mt-0.5 text-[11px] text-ink-muted">
                          {disabled ? "Available for today's orders only" : slot.windowText}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 3. Special Delivery Instructions */}
            <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-forest text-xs font-bold text-oat">
                  3
                </span>
                <div>
                  <h2 className="font-display text-xl font-semibold text-ink">
                    Special Delivery Instructions
                  </h2>
                  <p className="text-xs text-ink-muted">
                    Optional notes for our kitchen team or delivery partner
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {INSTRUCTION_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => appendInstructionChip(chip)}
                    className="rounded-full border border-forest/20 bg-oat/70 px-3 py-1 text-xs font-medium text-forest transition hover:bg-forest hover:text-oat"
                  >
                    + {chip}
                  </button>
                ))}
              </div>

              <div className="mt-4">
                <Textarea
                  aria-label="Special delivery instructions"
                  rows={3}
                  maxLength={300}
                  placeholder="E.g., Keep pizza hot box upright, ring gate bell 302, leave at security if unanswered"
                  value={deliveryInstructions}
                  onChange={(e) => {
                    setDeliveryInstructions(e.target.value);
                    setConfirmation(null);
                  }}
                />
                <p className="mt-1 text-right text-[11px] text-ink-muted">
                  {deliveryInstructions.length}/300 characters
                </p>
              </div>
            </section>
          </div>

          {/* Right Column: Order Summary, Minimum Order, Delivery Fee & Place Order */}
          <aside className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm lg:col-span-5 lg:sticky lg:top-24">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-semibold text-ink">Order Summary</h2>
              <Link to="/cart" className="text-xs font-semibold text-forest hover:text-terracotta">
                Edit Cart
              </Link>
            </div>

            {/* Compact Items Breakdown */}
            <div className="mt-4 max-h-60 space-y-3 overflow-y-auto border-y border-forest/10 py-4">
              {cart.items.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-3 text-xs">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <DietBadge dietType={item.dietType} />
                      <span className="font-semibold text-ink">
                        {item.quantity}× {item.productName}
                      </span>
                    </div>
                    {item.variantLabel && (
                      <p className="mt-0.5 text-[11px] text-ink-muted">Size: {item.variantLabel}</p>
                    )}
                    {item.addons.length > 0 && (
                      <p className="text-[11px] text-ink-muted">
                        + {item.addons.map((a) => a.name).join(", ")}
                      </p>
                    )}
                    {!item.isAvailable && (
                      <span className="mt-0.5 inline-block font-semibold text-red-700">
                        Unavailable
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 font-bold text-ink">
                    {item.isAvailable ? `₹${item.lineTotal}` : "—"}
                  </span>
                </div>
              ))}
            </div>

            {/* Minimum Order & Free Delivery Requirement Status */}
            <div className="mt-4 space-y-2.5">
              {!pricing.meetsMinOrder ? (
                <div
                  role="status"
                  className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950"
                >
                  <p className="font-bold">Minimum order requirement: ₹{pricing.minOrderAmount}</p>
                  <p className="mt-0.5 text-amber-900">
                    Add ₹{pricing.amountToMinOrder} more from the menu to place your order.
                  </p>
                  <Link
                    to="/menu"
                    className="mt-2 inline-flex items-center gap-1 font-bold text-forest underline"
                  >
                    Add more healthy dishes →
                  </Link>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Minimum order of ₹{pricing.minOrderAmount} met</span>
                </div>
              )}

              <div className="flex items-center gap-2 rounded-xl bg-oat/75 px-3.5 py-2 text-xs text-ink-muted">
                <Truck className="h-4 w-4 shrink-0 text-terracotta" aria-hidden="true" />
                {pricing.isFreeDelivery ? (
                  <span className="font-semibold text-emerald-800">
                    Free home delivery unlocked (orders ₹{pricing.freeDeliveryThreshold}+)!
                  </span>
                ) : (
                  <span>
                    Add ₹{pricing.amountToFreeDelivery} more for{" "}
                    <strong className="text-ink">FREE delivery</strong> (orders ₹
                    {pricing.freeDeliveryThreshold}+).
                  </span>
                )}
              </div>
            </div>

            {/* Pricing Breakdown */}
            <div className="mt-5 space-y-2.5 border-b border-forest/10 pb-4 text-sm">
              <div className="flex items-center justify-between text-ink-muted">
                <span>Items Subtotal ({cart.totalQuantity} qty)</span>
                <span className="font-semibold text-ink">₹{pricing.subtotal}</span>
              </div>

              {pricing.totalSavings > 0 && (
                <div className="flex items-center justify-between text-emerald-700">
                  <span className="inline-flex items-center gap-1">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Menu Savings Included
                  </span>
                  <span className="font-semibold">-₹{pricing.totalSavings}</span>
                </div>
              )}

              <div className="flex items-center justify-between text-ink-muted">
                <span>Delivery Fee</span>
                {pricing.isFreeDelivery ? (
                  <span className="font-bold text-emerald-700">FREE</span>
                ) : (
                  <span className="font-semibold text-ink">₹{pricing.deliveryFee}</span>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-forest/10 pt-3 text-base font-bold text-ink">
                <span>Final Payable Amount</span>
                <span className="text-2xl text-forest">₹{pricing.payableTotal}</span>
              </div>
            </div>

            {submitError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
              >
                {submitError}
              </div>
            )}

            {/* Place Order CTA */}
            <div className="mt-5">
              <Button
                type="button"
                size="lg"
                fullWidth
                disabled={!canSubmit}
                loading={placingOrder}
                rightIcon={<ArrowRight className="h-4 w-4" />}
                onClick={() => void handlePlaceOrder()}
              >
                Place Order · ₹{pricing.payableTotal}
              </Button>
              <p className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-ink-muted">
                <ShieldCheck className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                Totals and delivery eligibility are validated on the backend
              </p>
            </div>

            {/* Verified Checkout Draft Confirmation */}
            {confirmation && (
              <div
                role="status"
                className="mt-5 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-xs text-emerald-950"
              >
                <div className="flex items-center gap-2 font-bold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Checkout Validated &amp; Ready
                </div>
                <p className="mt-1.5">
                  <strong>Draft Reference:</strong>{" "}
                  <code className="rounded bg-white px-1.5 py-0.5">{confirmation.draftId}</code>
                </p>
                <p className="mt-1">
                  <strong>Deliver To:</strong> {confirmation.selectedAddress.label} —{" "}
                  {confirmation.selectedAddress.addressLine1}, {confirmation.selectedAddress.city}
                </p>
                <p className="mt-1">
                  <strong>Schedule:</strong> {confirmation.deliveryDateLabel} ·{" "}
                  {confirmation.deliverySlot.label}
                </p>
                <p className="mt-1">
                  <strong>Verified Payable Total:</strong> ₹{confirmation.pricing.payableTotal}{" "}
                  (Subtotal ₹{confirmation.pricing.subtotal} + Delivery ₹
                  {confirmation.pricing.deliveryFee})
                </p>
                <p className="mt-2 text-[11px] text-emerald-800">{confirmation.note}</p>
              </div>
            )}
          </aside>
        </div>
      </Container>

      {/* Add Address Modal */}
      <Modal
        open={addressModalOpen}
        onClose={() => !savingAddress && setAddressModalOpen(false)}
        title="Add New Delivery Address"
        description="Save a new delivery address and use it immediately for this checkout."
        size="lg"
      >
        <form onSubmit={handleSaveAddress} noValidate className="space-y-4">
          <div>
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink">
              Address Label
            </span>
            <div className="mb-2 flex flex-wrap gap-2">
              {LABEL_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAddrForm((prev) => ({ ...prev, label: preset }))}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    addrForm.label.trim().toLowerCase() === preset.toLowerCase()
                      ? "bg-forest text-oat"
                      : "border border-forest/20 bg-oat text-ink-muted hover:text-forest"
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <Input
              aria-label="Address Label"
              required
              value={addrForm.label}
              onChange={(e) => setAddrForm((prev) => ({ ...prev, label: e.target.value }))}
              error={addrErrors.label}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Recipient Name"
              required
              value={addrForm.recipientName}
              onChange={(e) => setAddrForm((prev) => ({ ...prev, recipientName: e.target.value }))}
              error={addrErrors.recipientName}
            />
            <Input
              label="Contact Mobile Number"
              type="tel"
              required
              value={addrForm.contactPhone}
              onChange={(e) => setAddrForm((prev) => ({ ...prev, contactPhone: e.target.value }))}
              error={addrErrors.contactPhone}
            />
          </div>

          <Input
            label="Flat / House No., Building & Street"
            required
            placeholder="Flat 302, Greenleaf Residency, 12th Main Road"
            value={addrForm.addressLine1}
            onChange={(e) => setAddrForm((prev) => ({ ...prev, addressLine1: e.target.value }))}
            error={addrErrors.addressLine1}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Area / Sector / Colony (Optional)"
              value={addrForm.addressLine2}
              onChange={(e) => setAddrForm((prev) => ({ ...prev, addressLine2: e.target.value }))}
            />
            <Input
              label="Landmark (Optional)"
              value={addrForm.landmark}
              onChange={(e) => setAddrForm((prev) => ({ ...prev, landmark: e.target.value }))}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="City"
              required
              value={addrForm.city}
              onChange={(e) => setAddrForm((prev) => ({ ...prev, city: e.target.value }))}
              error={addrErrors.city}
            />
            <Input
              label="State"
              required
              value={addrForm.state}
              onChange={(e) => setAddrForm((prev) => ({ ...prev, state: e.target.value }))}
              error={addrErrors.state}
            />
            <Input
              label="Pincode"
              required
              maxLength={6}
              placeholder="560038"
              value={addrForm.pincode}
              onChange={(e) => setAddrForm((prev) => ({ ...prev, pincode: e.target.value }))}
              error={addrErrors.pincode}
            />
          </div>

          <label className="flex items-center gap-2.5 rounded-xl border border-forest/15 bg-oat/50 px-3.5 py-2.5 text-sm text-ink">
            <input
              type="checkbox"
              checked={addrForm.isDefault}
              onChange={(e) => setAddrForm((prev) => ({ ...prev, isDefault: e.target.checked }))}
              className="h-4 w-4 rounded border-forest/30 text-forest focus:ring-forest"
            />
            <span>Make this my default delivery address</span>
          </label>

          <div className="flex justify-end gap-3 border-t border-forest/10 pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={savingAddress}
              onClick={() => setAddressModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={savingAddress}>
              Save &amp; Use This Address
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
