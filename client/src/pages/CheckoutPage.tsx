import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  MapPin,
  Phone,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  Ticket,
  Truck,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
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
import { useCart } from "../hooks/useCart";
import { useToast } from "../hooks/useToast";
import { createCustomerAddress } from "../lib/authApi";
import {
  fetchCheckoutSummary,
  removeCheckoutCoupon,
  removeCheckoutLoyalty,
  validateCheckoutCoupon,
  validateCheckoutLoyalty,
} from "../lib/checkoutApi";
import { placeOrder } from "../lib/orderApi";
import type { AddressPayload } from "../types/auth";
import type {
  AppliedCouponSummary,
  CheckoutSummaryResponse,
  FulfillmentType,
} from "../types/checkout";
import type { PaymentMethod, PaymentOption } from "../types/order";

const FALLBACK_PAYMENT_OPTIONS: PaymentOption[] = [
  {
    method: "CASH_ON_DELIVERY",
    label: "Cash on Delivery / Pickup",
    description: "Pay directly by cash when your freshly cooked meal arrives.",
    enabled: true,
  },
  {
    method: "UPI_ON_DELIVERY",
    label: "UPI on Delivery / Pickup",
    description: "Pay via Google Pay, PhonePe, or Paytm QR at delivery or pickup.",
    enabled: true,
  },
  {
    method: "ONLINE_RAZORPAY",
    label: "Online Payment (Razorpay)",
    description: "Cards, NetBanking & instant online UPI (Coming Soon).",
    enabled: false,
  },
];

function createClientIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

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
  const { refreshCart } = useCart();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [summary, setSummary] = useState<CheckoutSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [fulfillmentType, setFulfillmentType] = useState<FulfillmentType>("DELIVERY");
  const [selectedAddressId, setSelectedAddressId] = useState<string>("");
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [selectedSlot, setSelectedSlot] = useState<string>("ASAP");
  const [deliveryInstructions, setDeliveryInstructions] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH_ON_DELIVERY");

  const [couponInput, setCouponInput] = useState<string>("");
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCouponSummary | null>(null);
  const [couponDiscount, setCouponDiscount] = useState<number>(0);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [showOffersList, setShowOffersList] = useState(true);

  const [loyaltyInput, setLoyaltyInput] = useState<string>("");
  const [appliedLoyaltyPoints, setAppliedLoyaltyPoints] = useState<number>(0);
  const [loyaltyDiscount, setLoyaltyDiscount] = useState<number>(0);
  const [applyingLoyalty, setApplyingLoyalty] = useState(false);
  const [loyaltyError, setLoyaltyError] = useState<string | null>(null);

  const idempotencyKeyRef = useRef<string>(createClientIdempotencyKey());
  const [placingOrder, setPlacingOrder] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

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

        const initialFulfillment: FulfillmentType =
          res.savedDraft?.fulfillmentType === "PICKUP" && res.fulfillmentOptions.pickupEnabled
            ? "PICKUP"
            : res.fulfillmentOptions.deliveryEnabled
              ? "DELIVERY"
              : "PICKUP";
        setFulfillmentType(initialFulfillment);

        const serviceableAddresses = res.addresses.filter((a) => a.isServiceable);
        const preferredPool =
          serviceableAddresses.length > 0 ? serviceableAddresses : res.addresses;
        const defaultAddr =
          (res.savedDraft?.addressId
            ? preferredPool.find((a) => a.id === res.savedDraft?.addressId)
            : undefined) ??
          preferredPool.find((a) => a.isDefault) ??
          preferredPool[0];
        setSelectedAddressId(defaultAddr?.id ?? "");

        const openDates = res.deliveryDates.filter((d) => d.isOpen);
        const validOpenSet = new Set(openDates.map((d) => d.date));
        const initialDate =
          res.savedDraft?.deliveryDate && validOpenSet.has(res.savedDraft.deliveryDate)
            ? res.savedDraft.deliveryDate
            : (openDates[0]?.date ?? res.deliveryDates[0]?.date ?? "");
        setSelectedDate(initialDate);

        const dateMeta = res.deliveryDates.find((d) => d.date === initialDate);
        const activeSlots = res.deliverySlots.filter((s) => s.isActive !== false);
        const initialSlot =
          res.savedDraft?.deliverySlot &&
          activeSlots.some(
            (s) => s.id === res.savedDraft?.deliverySlot && (!s.sameDayOnly || dateMeta?.isToday)
          )
            ? res.savedDraft.deliverySlot
            : (activeSlots.find((s) => !s.sameDayOnly || dateMeta?.isToday)?.id ?? "");
        setSelectedSlot(initialSlot);

        setDeliveryInstructions(res.defaultDeliveryInstructions ?? "");

        const initialAppliedCoupon = res.pricing.appliedCoupon ?? null;
        const initialCouponDiscount = res.pricing.couponDiscount ?? 0;
        setAppliedCoupon(initialAppliedCoupon);
        setCouponDiscount(initialCouponDiscount);
        setCouponInput(initialAppliedCoupon?.code ?? "");
        setCouponError(res.couponNotice ?? null);

        const initialLoyaltyPts = res.pricing.loyaltyPointsRedeemed ?? 0;
        const initialLoyaltyDiscount = res.pricing.loyaltyDiscount ?? 0;
        setAppliedLoyaltyPoints(initialLoyaltyPts);
        setLoyaltyDiscount(initialLoyaltyDiscount);
        setLoyaltyInput(initialLoyaltyPts > 0 ? String(initialLoyaltyPts) : "");
        setLoyaltyError(res.loyaltySummary?.notice ?? null);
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

  const selectedAddress = useMemo(
    () => summary?.addresses.find((a) => a.id === selectedAddressId),
    [summary, selectedAddressId]
  );

  const livePricing = useMemo(() => {
    if (!summary) return null;
    const base = summary.pricing;
    const isPickup = fulfillmentType === "PICKUP";
    const isFreeDelivery = isPickup || base.subtotal >= base.freeDeliveryThreshold;
    const deliveryFee =
      base.subtotal === 0 || isPickup || isFreeDelivery ? 0 : base.standardDeliveryFee;
    const activeDiscount = Math.max(0, Math.min(couponDiscount, base.subtotal));
    const netAfterCoupon = Math.max(0, base.subtotal - activeDiscount);
    const activeLoyaltyDiscount = Math.max(0, Math.min(loyaltyDiscount, netAfterCoupon));
    return {
      ...base,
      fulfillmentType,
      couponDiscount: activeDiscount,
      appliedCoupon,
      loyaltyDiscount: activeLoyaltyDiscount,
      loyaltyPointsRedeemed: activeLoyaltyDiscount > 0 ? appliedLoyaltyPoints : 0,
      isFreeDelivery,
      amountToFreeDelivery: isPickup ? 0 : Math.max(0, base.freeDeliveryThreshold - base.subtotal),
      deliveryFee,
      payableTotal: Math.max(0, netAfterCoupon - activeLoyaltyDiscount) + deliveryFee,
    };
  }, [
    summary,
    fulfillmentType,
    couponDiscount,
    appliedCoupon,
    loyaltyDiscount,
    appliedLoyaltyPoints,
  ]);

  const handleDateSelect = (isoDate: string) => {
    const meta = summary?.deliveryDates.find((d) => d.date === isoDate);
    if (!meta?.isOpen) return;

    setSubmitError(null);
    setSelectedDate(isoDate);

    const currentSlotObj = summary?.deliverySlots.find((s) => s.id === selectedSlot);
    if (currentSlotObj?.sameDayOnly && !meta.isToday) {
      const nextValid =
        summary?.deliverySlots.find((s) => s.isActive !== false && !s.sameDayOnly)?.id ?? "";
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
      pincode: summary?.deliveryConfig.servicePincodes[0] ?? "",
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
    setDeliveryInstructions((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return chip;
      if (trimmed.toLowerCase().includes(chip.toLowerCase())) return prev;
      return `${trimmed}; ${chip}`.slice(0, 300);
    });
  };

  const handleApplyCoupon = async (overrideCode?: string) => {
    const rawCode = (overrideCode ?? couponInput).trim().toUpperCase();
    if (!rawCode) {
      setCouponError("Please enter a promotional coupon code.");
      return;
    }

    setApplyingCoupon(true);
    setCouponError(null);
    setSubmitError(null);
    try {
      const res = await validateCheckoutCoupon({
        couponCode: rawCode,
        currentCouponCode: appliedCoupon?.code ?? null,
        fulfillmentType,
      });
      setAppliedCoupon(res.appliedCoupon);
      setCouponDiscount(res.couponDiscount);
      setCouponInput(res.appliedCoupon?.code ?? rawCode);
      setAppliedLoyaltyPoints(res.pricing.loyaltyPointsRedeemed ?? 0);
      setLoyaltyDiscount(res.pricing.loyaltyDiscount ?? 0);
      toast.success(res.message);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not apply coupon code.";
      setCouponError(msg);
      toast.error(msg);
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = async () => {
    setApplyingCoupon(true);
    setCouponError(null);
    try {
      await removeCheckoutCoupon(fulfillmentType);
      setAppliedCoupon(null);
      setCouponDiscount(0);
      setCouponInput("");
      toast.info("Promotional coupon removed.");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not remove coupon.";
      setCouponError(msg);
      toast.error(msg);
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleApplyLoyalty = async (overridePoints?: number) => {
    const requested =
      overridePoints !== undefined ? overridePoints : Number.parseInt(loyaltyInput.trim(), 10);
    if (!Number.isFinite(requested) || requested <= 0) {
      setLoyaltyError("Enter a whole number of loyalty points to redeem.");
      return;
    }

    setApplyingLoyalty(true);
    setLoyaltyError(null);
    setSubmitError(null);
    try {
      const res = await validateCheckoutLoyalty({
        redeemPoints: Math.floor(requested),
        fulfillmentType,
        couponCode: appliedCoupon?.code ?? null,
      });
      setAppliedLoyaltyPoints(res.redeemPoints);
      setLoyaltyDiscount(res.loyaltyDiscount);
      setLoyaltyInput(res.redeemPoints > 0 ? String(res.redeemPoints) : "");
      toast.success(res.message);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not apply loyalty points.";
      setLoyaltyError(msg);
      toast.error(msg);
    } finally {
      setApplyingLoyalty(false);
    }
  };

  const handleRemoveLoyalty = async () => {
    setApplyingLoyalty(true);
    setLoyaltyError(null);
    try {
      await removeCheckoutLoyalty(fulfillmentType);
      setAppliedLoyaltyPoints(0);
      setLoyaltyDiscount(0);
      setLoyaltyInput("");
      toast.info("Loyalty points removed from this order.");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not remove loyalty points.";
      setLoyaltyError(msg);
      toast.error(msg);
    } finally {
      setApplyingLoyalty(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!summary || !livePricing || placingOrder) return;
    setSubmitError(null);

    if (fulfillmentType === "DELIVERY") {
      if (!selectedAddressId || !selectedAddress) {
        const msg = "Please select or add a delivery address.";
        setSubmitError(msg);
        toast.error(msg);
        return;
      }
      if (!selectedAddress.isServiceable) {
        const msg =
          selectedAddress.serviceabilityReason ??
          "Selected address PIN code is outside our delivery zone.";
        setSubmitError(msg);
        toast.error(msg);
        return;
      }
    }

    if (!selectedDate || !selectedDateMeta?.isOpen || !selectedSlot) {
      const msg = "Please select an open delivery date and active time slot.";
      setSubmitError(msg);
      toast.error(msg);
      return;
    }

    if (!livePricing.meetsMinOrder) {
      const msg = `Minimum order amount is ₹${livePricing.minOrderAmount}. Add ₹${livePricing.amountToMinOrder} more to continue.`;
      setSubmitError(msg);
      toast.error(msg);
      return;
    }

    setPlacingOrder(true);
    try {
      const result = await placeOrder({
        fulfillmentType,
        addressId: fulfillmentType === "DELIVERY" ? selectedAddressId : null,
        deliveryDate: selectedDate,
        deliverySlot: selectedSlot,
        deliveryInstructions: deliveryInstructions.trim() || null,
        couponCode: appliedCoupon?.code ?? null,
        redeemPoints: appliedLoyaltyPoints > 0 ? appliedLoyaltyPoints : 0,
        paymentMethod,
        idempotencyKey: idempotencyKeyRef.current,
      });

      await refreshCart();
      toast.success(`Order ${result.order.orderNumber} placed!`);
      navigate(`/orders/${encodeURIComponent(result.order.orderNumber)}/confirmation`, {
        replace: true,
        state: {
          order: result.order,
          paymentInstructions: result.paymentInstructions,
        },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not place your order.";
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

  if (error || !summary || !livePricing) {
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

  const { cart, addresses, deliveryConfig, fulfillmentOptions, deliveryDates, deliverySlots } =
    summary;

  const canSubmit =
    deliveryConfig.isAcceptingOrders &&
    !cart.hasUnavailableItems &&
    livePricing.meetsMinOrder &&
    (fulfillmentType === "PICKUP"
      ? fulfillmentOptions.pickupEnabled
      : fulfillmentOptions.deliveryEnabled && Boolean(selectedAddress?.isServiceable)) &&
    Boolean(selectedDateMeta?.isOpen) &&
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
              Choose delivery or self-pickup, check serviceable PIN codes, and pick your slot.
            </p>
          </div>

          <div className="rounded-2xl border border-forest/15 bg-white px-4 py-2.5 text-xs">
            <p className="font-semibold text-forest">
              Hours: {deliveryConfig.operatingHours} ({deliveryConfig.operatingDays.join(", ")})
            </p>
            <p className="text-ink-muted">
              PIN Codes:{" "}
              {deliveryConfig.servicePincodes.length > 0
                ? deliveryConfig.servicePincodes.join(", ")
                : deliveryConfig.serviceAreas.join(", ")}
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
              <p className="font-bold">Temporary Order Closure Active</p>
              <p className="text-xs">
                {deliveryConfig.closureReason ??
                  "Akshav Healthy Cafe is not accepting new orders right now. Please check back shortly."}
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
          {/* Left Column */}
          <div className="space-y-6 lg:col-span-7">
            {/* Fulfillment Toggle: Home Delivery vs Kitchen Self-Pickup */}
            <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-forest text-xs font-bold text-oat">
                  1
                </span>
                <div>
                  <h2 className="font-display text-xl font-semibold text-ink">
                    Order Fulfillment &amp; Location
                  </h2>
                  <p className="text-xs text-ink-muted">
                    Select doorstep delivery or pick up directly from our home kitchen
                  </p>
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={!fulfillmentOptions.deliveryEnabled}
                  onClick={() => {
                    setFulfillmentType("DELIVERY");
                    setSubmitError(null);
                  }}
                  className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
                    !fulfillmentOptions.deliveryEnabled
                      ? "cursor-not-allowed border-gray-200 bg-gray-100 text-gray-400"
                      : fulfillmentType === "DELIVERY"
                        ? "border-forest bg-forest/5 ring-2 ring-forest/20"
                        : "border-forest/15 bg-white hover:border-forest/40"
                  }`}
                >
                  <Truck className="mt-0.5 h-5 w-5 shrink-0 text-terracotta" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-bold text-ink">Home Delivery</p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {fulfillmentOptions.deliveryEnabled
                        ? `₹${livePricing.standardDeliveryFee} (Free ₹${livePricing.freeDeliveryThreshold}+)`
                        : "Currently disabled"}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={!fulfillmentOptions.pickupEnabled}
                  onClick={() => {
                    setFulfillmentType("PICKUP");
                    setSubmitError(null);
                  }}
                  className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
                    !fulfillmentOptions.pickupEnabled
                      ? "cursor-not-allowed border-gray-200 bg-gray-100 text-gray-400"
                      : fulfillmentType === "PICKUP"
                        ? "border-forest bg-forest/5 ring-2 ring-forest/20"
                        : "border-forest/15 bg-white hover:border-forest/40"
                  }`}
                >
                  <Store className="mt-0.5 h-5 w-5 shrink-0 text-forest" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-bold text-ink">Kitchen Self-Pickup</p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {fulfillmentOptions.pickupEnabled
                        ? "Zero delivery fee · Pick up fresh"
                        : "Currently unavailable"}
                    </p>
                  </div>
                </button>
              </div>

              {fulfillmentType === "PICKUP" ? (
                <div className="mt-5 rounded-2xl border border-forest/20 bg-oat/70 p-4 text-sm">
                  <p className="font-bold text-forest">Pickup Kitchen Location</p>
                  <p className="mt-1 text-xs leading-relaxed text-ink">
                    {fulfillmentOptions.pickupAddress ??
                      "Akshav Healthy Cafe Home Kitchen, Indiranagar, Bengaluru"}
                  </p>
                  <p className="mt-1.5 text-[11px] text-ink-muted">
                    Operating Hours: {deliveryConfig.operatingHours}
                  </p>
                </div>
              ) : (
                <div className="mt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-forest">
                      Saved Delivery Addresses
                    </span>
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
                    <div className="mt-3 rounded-2xl border border-dashed border-forest/25 bg-oat/50 p-6 text-center">
                      <MapPin className="mx-auto h-6 w-6 text-terracotta" aria-hidden="true" />
                      <p className="mt-2 text-sm font-semibold text-ink">
                        No delivery addresses saved
                      </p>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        className="mt-3"
                        leftIcon={<Plus className="h-4 w-4" />}
                        onClick={openNewAddressModal}
                      >
                        Add Delivery Address
                      </Button>
                    </div>
                  ) : (
                    <div
                      className="mt-3 grid gap-3 sm:grid-cols-2"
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
                              setSubmitError(null);
                            }}
                            className={`flex flex-col items-start rounded-2xl border p-4 text-left transition ${
                              !addr.isServiceable
                                ? selected
                                  ? "border-red-400 bg-red-50/60 ring-2 ring-red-200"
                                  : "border-red-200 bg-red-50/30 opacity-85 hover:border-red-300"
                                : selected
                                  ? "border-forest bg-forest/5 ring-2 ring-forest/20"
                                  : "border-forest/15 bg-white hover:border-forest/40"
                            }`}
                          >
                            <div className="flex w-full items-center justify-between gap-2">
                              <span className="font-semibold text-ink">{addr.label}</span>
                              {!addr.isServiceable ? (
                                <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-800">
                                  Outside Zone
                                </span>
                              ) : (
                                addr.isDefault && (
                                  <span className="rounded-full bg-forest px-2 py-0.5 text-[10px] font-bold uppercase text-oat">
                                    Default
                                  </span>
                                )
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
                              {addr.city}, {addr.state} –{" "}
                              <strong className="text-ink">{addr.pincode}</strong>
                            </p>
                            {!addr.isServiceable && addr.serviceabilityReason && (
                              <p className="mt-2 text-[11px] font-medium text-red-700">
                                {addr.serviceabilityReason}
                              </p>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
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
                    Preferred Date &amp; Time Slot
                  </h2>
                  <p className="text-xs text-ink-muted">
                    Schedule based on our open kitchen days (
                    {deliveryConfig.operatingDays.join(", ")})
                  </p>
                </div>
              </div>

              <div className="mt-5">
                <label className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-forest">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  Select Date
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
                        disabled={!d.isOpen}
                        onClick={() => handleDateSelect(d.date)}
                        className={`rounded-xl border px-3 py-2.5 text-center text-xs font-semibold transition ${
                          !d.isOpen
                            ? "cursor-not-allowed border-gray-200 bg-gray-100 text-gray-400"
                            : active
                              ? "border-forest bg-forest text-oat shadow-sm"
                              : "border-forest/15 bg-oat/50 text-ink hover:border-forest/40"
                        }`}
                      >
                        <span className="block">{d.label}</span>
                        {!d.isOpen && (
                          <span className="mt-0.5 block text-[10px] font-normal">Closed</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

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
                    const disabled =
                      slot.isActive === false || (slot.sameDayOnly && !selectedDateMeta?.isToday);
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
                          {disabled && slot.sameDayOnly
                            ? "Available for today's orders only"
                            : slot.windowText}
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
                    Special Instructions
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
                  placeholder="E.g., Keep pizza hot box upright, ring gate bell 302"
                  value={deliveryInstructions}
                  onChange={(e) => {
                    setDeliveryInstructions(e.target.value);
                  }}
                />
                <p className="mt-1 text-right text-[11px] text-ink-muted">
                  {deliveryInstructions.length}/300 characters
                </p>
              </div>
            </section>

            {/* 4. Payment Method Selection */}
            <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-forest text-xs font-bold text-oat">
                  4
                </span>
                <div>
                  <h2 className="font-display text-xl font-semibold text-ink">Payment Method</h2>
                  <p className="text-xs text-ink-muted">
                    Select how you wish to settle payment upon delivery or pickup
                  </p>
                </div>
              </div>

              <div
                className="mt-4 space-y-2.5"
                role="radiogroup"
                aria-label="Payment method options"
              >
                {(summary.paymentOptions ?? FALLBACK_PAYMENT_OPTIONS).map((opt) => {
                  const selected = paymentMethod === opt.method;
                  return (
                    <button
                      key={opt.method}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={!opt.enabled}
                      onClick={() => {
                        if (opt.enabled) {
                          setPaymentMethod(opt.method);
                          setSubmitError(null);
                        }
                      }}
                      className={`flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition ${
                        !opt.enabled
                          ? "cursor-not-allowed border-gray-200 bg-gray-100/80 text-gray-400"
                          : selected
                            ? "border-forest bg-forest/5 ring-2 ring-forest/20"
                            : "border-forest/15 bg-white hover:border-forest/40"
                      }`}
                    >
                      <CreditCard
                        className={`mt-0.5 h-5 w-5 shrink-0 ${
                          !opt.enabled ? "text-gray-400" : "text-terracotta"
                        }`}
                        aria-hidden="true"
                      />
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-bold text-ink">{opt.label}</span>
                          {!opt.enabled && (
                            <span className="rounded-full bg-gray-200 px-2 py-0.5 text-[10px] font-bold uppercase text-gray-600">
                              Coming Next
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-ink-muted">{opt.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Right Column: Order Summary, Min Order, Delivery Fee & Place Order */}
          <aside className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm lg:col-span-5 lg:sticky lg:top-24">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-semibold text-ink">Order Summary</h2>
              <Link to="/cart" className="text-xs font-semibold text-forest hover:text-terracotta">
                Edit Cart
              </Link>
            </div>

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

            {/* Minimum Order & Free Delivery Status */}
            <div className="mt-4 space-y-2.5">
              {!livePricing.meetsMinOrder ? (
                <div
                  role="status"
                  className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950"
                >
                  <p className="font-bold">
                    Minimum order requirement: ₹{livePricing.minOrderAmount}
                  </p>
                  <p className="mt-0.5 text-amber-900">
                    Add ₹{livePricing.amountToMinOrder} more from the menu to place your order.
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
                  <span>Minimum order of ₹{livePricing.minOrderAmount} met</span>
                </div>
              )}

              {fulfillmentType === "DELIVERY" && (
                <div className="flex items-center gap-2 rounded-xl bg-oat/75 px-3.5 py-2 text-xs text-ink-muted">
                  <Truck className="h-4 w-4 shrink-0 text-terracotta" aria-hidden="true" />
                  {livePricing.isFreeDelivery ? (
                    <span className="font-semibold text-emerald-800">
                      Free home delivery unlocked (orders ₹{livePricing.freeDeliveryThreshold}+)!
                    </span>
                  ) : (
                    <span>
                      Add ₹{livePricing.amountToFreeDelivery} more for{" "}
                      <strong className="text-ink">FREE delivery</strong> (orders ₹
                      {livePricing.freeDeliveryThreshold}+).
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Promotional Coupon Code Section */}
            <div className="mt-5 rounded-2xl border border-forest/15 bg-oat/50 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-forest">
                  <Ticket className="h-3.5 w-3.5 text-terracotta" aria-hidden="true" />
                  Apply Promo Coupon
                </span>
                {(summary.availableCoupons?.length ?? 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowOffersList((prev) => !prev)}
                    className="text-[11px] font-semibold text-forest underline hover:text-terracotta"
                  >
                    {showOffersList
                      ? "Hide offers"
                      : `View offers (${summary.availableCoupons?.length ?? 0})`}
                  </button>
                )}
              </div>

              {appliedCoupon ? (
                <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="inline-flex items-center gap-1.5 font-bold text-emerald-900">
                        <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                        {appliedCoupon.code} Applied (-₹{appliedCoupon.discountAmount})
                      </p>
                      <p className="mt-0.5 text-[11px] text-emerald-800">{appliedCoupon.title}</p>
                      <p className="mt-0.5 text-[10px] text-emerald-700">
                        Single promo per order · Remove to switch coupons
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={applyingCoupon}
                      onClick={() => void handleRemoveCoupon()}
                      aria-label={`Remove coupon ${appliedCoupon.code}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2 py-1 text-[11px] font-bold text-emerald-900 hover:bg-emerald-100"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                      Remove
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    aria-label="Promotional coupon code"
                    placeholder="Enter code (e.g. AKSHAV15)"
                    value={couponInput}
                    onChange={(e) => {
                      setCouponInput(e.target.value.toUpperCase());
                      setCouponError(null);
                    }}
                    className="min-w-0 flex-1 rounded-xl border border-forest/20 bg-white px-3 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-ink focus:border-forest focus:outline-none"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    loading={applyingCoupon}
                    onClick={() => void handleApplyCoupon()}
                  >
                    Apply
                  </Button>
                </div>
              )}

              {couponError && (
                <p role="alert" className="mt-2 text-xs font-medium text-red-700">
                  {couponError}
                </p>
              )}

              {showOffersList && (summary.availableCoupons?.length ?? 0) > 0 && (
                <div className="mt-3 space-y-2 border-t border-forest/10 pt-3">
                  {summary.availableCoupons!.map((offer) => {
                    const isApplied = appliedCoupon?.code === offer.code;
                    return (
                      <div
                        key={offer.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                          isApplied
                            ? "border-emerald-300 bg-emerald-50/70"
                            : offer.isEligible
                              ? "border-forest/15 bg-white"
                              : "border-forest/10 bg-white/60 opacity-80"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-bold text-forest">{offer.code}</span>
                            {offer.isFirstOrderOnly && (
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                                1st Order
                              </span>
                            )}
                            {offer.productSpecific && (
                              <span className="rounded bg-forest/10 px-1.5 py-0.5 text-[10px] font-semibold text-forest">
                                Selected Dishes
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-[11px] font-medium text-ink">
                            {offer.title}
                          </p>
                          {!offer.isEligible && offer.ineligibleReason && (
                            <p className="text-[10px] text-terracotta">{offer.ineligibleReason}</p>
                          )}
                        </div>
                        {isApplied ? (
                          <span className="shrink-0 text-[11px] font-bold text-emerald-700">
                            Applied
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!offer.isEligible || applyingCoupon}
                            onClick={() => void handleApplyCoupon(offer.code)}
                            className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                              offer.isEligible
                                ? "bg-forest text-oat hover:bg-forest/90"
                                : "cursor-not-allowed bg-gray-100 text-gray-400"
                            }`}
                          >
                            {offer.isEligible ? `Save ₹${offer.estimatedDiscount}` : "Ineligible"}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Loyalty Points Redemption Section */}
            {summary.loyaltySummary && summary.loyaltySummary.isLoyaltyEnabled && (
              <div className="mt-4 rounded-2xl border border-forest/15 bg-oat/50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-forest">
                    <Award className="h-3.5 w-3.5 text-terracotta" aria-hidden="true" />
                    Akshav Loyalty Points
                  </span>
                  <span className="rounded-full bg-forest/10 px-2.5 py-0.5 text-[11px] font-bold text-forest">
                    {summary.loyaltySummary.pointsBalance} pts available
                  </span>
                </div>

                {appliedLoyaltyPoints > 0 ? (
                  <div className="mt-3 flex items-start justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs">
                    <div>
                      <p className="font-bold text-emerald-900">
                        {appliedLoyaltyPoints} Points Redeemed (-₹{loyaltyDiscount})
                      </p>
                      <p className="mt-0.5 text-[11px] text-emerald-800">
                        Remaining balance after order:{" "}
                        {Math.max(0, summary.loyaltySummary.pointsBalance - appliedLoyaltyPoints)}{" "}
                        pts
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={applyingLoyalty}
                      onClick={() => void handleRemoveLoyalty()}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2 py-1 text-[11px] font-bold text-emerald-900 hover:bg-emerald-100"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                      Remove
                    </button>
                  </div>
                ) : summary.loyaltySummary.maxPointsAllowed > 0 ? (
                  <div className="mt-3 space-y-2.5">
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={summary.loyaltySummary.minPointsToRedeem}
                        max={summary.loyaltySummary.maxPointsAllowed}
                        aria-label="Loyalty points to redeem"
                        placeholder={`Min ${summary.loyaltySummary.minPointsToRedeem} – Max ${summary.loyaltySummary.maxPointsAllowed} pts`}
                        value={loyaltyInput}
                        onChange={(e) => {
                          setLoyaltyInput(e.target.value);
                          setLoyaltyError(null);
                        }}
                        className="min-w-0 flex-1 rounded-xl border border-forest/20 bg-white px-3 py-2 text-xs font-semibold text-ink focus:border-forest focus:outline-none"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        loading={applyingLoyalty}
                        onClick={() => void handleApplyLoyalty()}
                      >
                        Redeem
                      </Button>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-ink-muted">
                      <span>
                        1 pt = ₹{summary.loyaltySummary.pointValueInr} · Up to{" "}
                        {summary.loyaltySummary.maxRedemptionPct}% of net subtotal
                      </span>
                      <button
                        type="button"
                        disabled={applyingLoyalty}
                        onClick={() =>
                          void handleApplyLoyalty(summary.loyaltySummary!.maxPointsAllowed)
                        }
                        className="font-bold text-forest underline hover:text-terracotta"
                      >
                        Use Max ({summary.loyaltySummary.maxPointsAllowed} pts)
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-ink-muted">
                    {summary.loyaltySummary.pointsBalance < summary.loyaltySummary.minPointsToRedeem
                      ? `Earn ${summary.loyaltySummary.minPointsToRedeem - summary.loyaltySummary.pointsBalance} more pts to reach the ${summary.loyaltySummary.minPointsToRedeem} pts redemption minimum.`
                      : "Redemption unavailable for this net order total."}
                  </p>
                )}

                {loyaltyError && (
                  <p role="alert" className="mt-2 text-xs font-medium text-red-700">
                    {loyaltyError}
                  </p>
                )}
              </div>
            )}

            {/* Pricing Breakdown */}
            <div className="mt-5 space-y-2.5 border-b border-forest/10 pb-4 text-sm">
              <div className="flex items-center justify-between text-ink-muted">
                <span>Items Subtotal ({cart.totalQuantity} qty)</span>
                <span className="font-semibold text-ink">₹{livePricing.subtotal}</span>
              </div>

              {livePricing.totalSavings > 0 && (
                <div className="flex items-center justify-between text-emerald-700">
                  <span className="inline-flex items-center gap-1">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Menu Savings Included
                  </span>
                  <span className="font-semibold">-₹{livePricing.totalSavings}</span>
                </div>
              )}

              {livePricing.couponDiscount > 0 && (
                <div className="flex items-center justify-between text-emerald-700">
                  <span className="inline-flex items-center gap-1">
                    <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                    Coupon ({appliedCoupon?.code})
                  </span>
                  <span className="font-semibold">-₹{livePricing.couponDiscount}</span>
                </div>
              )}

              {(livePricing.loyaltyDiscount ?? 0) > 0 && (
                <div className="flex items-center justify-between text-emerald-700">
                  <span className="inline-flex items-center gap-1">
                    <Award className="h-3.5 w-3.5" aria-hidden="true" />
                    Loyalty Points ({livePricing.loyaltyPointsRedeemed ?? 0} pts)
                  </span>
                  <span className="font-semibold">-₹{livePricing.loyaltyDiscount}</span>
                </div>
              )}

              <div className="flex items-center justify-between text-ink-muted">
                <span>{fulfillmentType === "PICKUP" ? "Pickup Charge" : "Delivery Fee"}</span>
                {livePricing.deliveryFee === 0 ? (
                  <span className="font-bold text-emerald-700">FREE</span>
                ) : (
                  <span className="font-semibold text-ink">₹{livePricing.deliveryFee}</span>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-forest/10 pt-3 text-base font-bold text-ink">
                <span>Final Payable Amount</span>
                <span className="text-2xl text-forest">₹{livePricing.payableTotal}</span>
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
                Place Order · ₹{livePricing.payableTotal}
              </Button>
              <p className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-ink-muted">
                <ShieldCheck className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                Order, totals, and cart clearing happen atomically on the server
              </p>
            </div>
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
