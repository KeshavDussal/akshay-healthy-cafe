import {
  Calendar,
  CheckCircle2,
  ClipboardList,
  MapPin,
  Minus,
  PartyPopper,
  Plus,
  Search,
  ShieldCheck,
  Store,
  Trash2,
  Truck,
  Users,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import DietBadge from "../components/DietBadge";
import SeoHead from "../components/SeoHead";
import {
  Button,
  Container,
  EmptyState,
  ErrorState,
  Input,
  Skeleton,
  Textarea,
} from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";
import { useWebsiteSettings } from "../hooks/useWebsiteSettings";
import { buildBreadcrumbSchema, buildLocalAreaSummary } from "../lib/seo";
import {
  cancelMyPartyOrderRequest,
  createPartyOrderRequest,
  fetchMyPartyOrders,
  fetchPartyOrderCatalog,
} from "../lib/partyOrdersApi";
import type { CheckoutAddress } from "../types/checkout";
import type {
  PartyCatalogProduct,
  PartyCatalogResponse,
  PartyOrderRequestRecord,
  PartyOrderStatus,
} from "../types/partyOrders";

const EVENT_PRESETS = [
  "Birthday Celebration",
  "Office Team Lunch",
  "Family Get-Together",
  "House Party",
  "Wellness Workshop",
] as const;

const REQUIREMENT_CHIPS = [
  "Individually packed snack boxes",
  "Buffet / sharing tray setup",
  "Less oil & mild spice",
  "Include wooden cutlery & napkins",
  "Label VEG / NON-VEG boxes clearly",
] as const;

const STATUS_BADGE: Record<PartyOrderStatus, { label: string; className: string }> = {
  PENDING_REVIEW: { label: "Pending Owner Review", className: "bg-amber-100 text-amber-900" },
  QUOTED: { label: "Custom Quote Ready", className: "bg-blue-100 text-blue-900" },
  APPROVED: { label: "Owner Approved", className: "bg-emerald-100 text-emerald-900" },
  CONVERTED: { label: "Confirmed Regular Order", className: "bg-forest text-oat" },
  REJECTED: { label: "Declined", className: "bg-red-100 text-red-900" },
  CANCELLED: { label: "Cancelled", className: "bg-gray-200 text-gray-700" },
};

function getMinEventDateIso(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function getMaxEventDateIso(): string {
  const d = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

interface SelectedPartyItem {
  key: string;
  product: PartyCatalogProduct;
  variantId: string | null;
  variantLabel: string | null;
  unitPrice: number;
  quantity: number;
}

export default function PartyOrdersPage() {
  const { user, isAuthenticated } = useAuth();
  const { settings } = useWebsiteSettings();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = searchParams.get("tab") === "my" ? "my" : "plan";
  const [activeTab, setActiveTab] = useState<"plan" | "my">(initialTab);

  const [catalog, setCatalog] = useState<PartyCatalogResponse | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [myRequests, setMyRequests] = useState<PartyOrderRequestRecord[]>([]);
  const [savedAddresses, setSavedAddresses] = useState<CheckoutAddress[]>([]);
  const [loadingMy, setLoadingMy] = useState(false);

  // Builder State
  const [productSearch, setProductSearch] = useState("");
  const [selectedVariantByProduct, setSelectedVariantByProduct] = useState<Record<string, string>>(
    {}
  );
  const [selectedItems, setSelectedItems] = useState<SelectedPartyItem[]>([]);

  const [eventType, setEventType] = useState("Office Team Lunch");
  const [guestCount, setGuestCount] = useState("20");
  const [eventDate, setEventDate] = useState(getMinEventDateIso);
  const [eventTimeSlot, setEventTimeSlot] = useState("12:30 PM – 01:30 PM");
  const [fulfillmentType, setFulfillmentType] = useState<"DELIVERY" | "PICKUP">("DELIVERY");
  const [addressMode, setAddressMode] = useState<"SAVED" | "CUSTOM">("CUSTOM");
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [customAddr, setCustomAddr] = useState({
    label: "Event Venue",
    recipientName: "",
    contactPhone: "",
    addressLine1: "",
    addressLine2: "",
    landmark: "",
    city: "Pune",
    state: "Maharashtra",
    pincode: "",
  });
  const [customerPhone, setCustomerPhone] = useState("");
  const [specialRequirements, setSpecialRequirements] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const loadCatalog = useCallback(() => {
    setLoadingCatalog(true);
    setCatalogError(null);
    fetchPartyOrderCatalog()
      .then((res) => {
        setCatalog(res);
      })
      .catch((err: unknown) => {
        setCatalogError(err instanceof Error ? err.message : "Failed to load catering menu.");
      })
      .finally(() => setLoadingCatalog(false));
  }, []);

  const loadMyData = useCallback(() => {
    if (!isAuthenticated) {
      setMyRequests([]);
      return;
    }
    setLoadingMy(true);
    fetchMyPartyOrders()
      .then((res) => {
        setMyRequests(res.items);
        setSavedAddresses(res.addresses);
        if (res.addresses.length > 0) {
          const def = res.addresses.find((a) => a.isDefault) ?? res.addresses[0]!;
          setSelectedAddressId((prev) => prev || def.id);
          setAddressMode("SAVED");
        }
      })
      .catch(() => {
        // Ignore silent fetch error unless viewed
      })
      .finally(() => setLoadingMy(false));
  }, [isAuthenticated]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    loadMyData();
  }, [loadMyData]);

  useEffect(() => {
    if (user) {
      setCustomerPhone((prev) => prev || user.phone || "");
      setCustomAddr((prev) => ({
        ...prev,
        recipientName: prev.recipientName || user.fullName,
        contactPhone: prev.contactPhone || user.phone || "",
      }));
    }
  }, [user]);

  const switchTab = (tab: "plan" | "my") => {
    setActiveTab(tab);
    setSearchParams(tab === "my" ? { tab: "my" } : {});
  };

  const filteredProducts = useMemo(() => {
    if (!catalog) return [];
    const q = productSearch.trim().toLowerCase();
    if (!q) return catalog.products;
    return catalog.products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
    );
  }, [catalog, productSearch]);

  const getActiveVariant = (product: PartyCatalogProduct) => {
    if (product.variants.length === 0) return null;
    const pickedId = selectedVariantByProduct[product.id];
    return (
      product.variants.find((v) => v.id === pickedId) ??
      product.variants.find((v) => v.isAvailable) ??
      product.variants[0]!
    );
  };

  const addOrIncrementProduct = (product: PartyCatalogProduct, addQty = 10) => {
    const variant = getActiveVariant(product);
    const variantId = variant?.id ?? null;
    const key = `${product.id}::${variantId ?? "base"}`;
    const unitPrice = variant
      ? (variant.discountedPrice ?? variant.price)
      : (product.discountedPrice ?? product.basePrice);

    setSelectedItems((prev) => {
      const idx = prev.findIndex((i) => i.key === key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = {
          ...next[idx]!,
          quantity: Math.min(500, next[idx]!.quantity + addQty),
        };
        return next;
      }
      return [
        ...prev,
        {
          key,
          product,
          variantId,
          variantLabel: variant?.label ?? null,
          unitPrice,
          quantity: addQty,
        },
      ];
    });
    setFormError(null);
  };

  const setItemQuantity = (key: string, qty: number) => {
    if (Number.isNaN(qty)) return;
    if (qty <= 0) {
      setSelectedItems((prev) => prev.filter((i) => i.key !== key));
      return;
    }
    const clamped = Math.min(500, Math.max(1, Math.round(qty)));
    setSelectedItems((prev) => prev.map((i) => (i.key === key ? { ...i, quantity: clamped } : i)));
  };

  const removeItem = (key: string) => {
    setSelectedItems((prev) => prev.filter((i) => i.key !== key));
  };

  const indicativeSubtotal = useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [selectedItems]
  );

  const totalServings = useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.quantity, 0),
    [selectedItems]
  );

  const parsedGuests = Math.max(1, Number(guestCount) || 20);
  const perGuestEstimate = Math.round(indicativeSubtotal / parsedGuests);

  const appendRequirementChip = (chip: string) => {
    setSpecialRequirements((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return chip;
      if (trimmed.toLowerCase().includes(chip.toLowerCase())) return prev;
      return `${trimmed}; ${chip}`.slice(0, 1000);
    });
  };

  const handleSubmitRequest = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);

    if (!isAuthenticated) {
      toast.info("Please sign in to submit your party catering request.");
      navigate("/login?redirect=/party-orders");
      return;
    }

    const guests = Number(guestCount);
    if (!Number.isInteger(guests) || guests < 10 || guests > 50) {
      setFormError("Party orders support 10 to 50 guests as our initial catering batch.");
      return;
    }

    if (selectedItems.length === 0) {
      setFormError("Select at least one dish and set quantities for your party order.");
      return;
    }

    if (fulfillmentType === "DELIVERY") {
      if (addressMode === "SAVED" && !selectedAddressId) {
        setFormError("Select a saved delivery address or enter a custom event venue address.");
        return;
      }
      if (addressMode === "CUSTOM") {
        if (customAddr.addressLine1.trim().length < 5 || !/^[1-9]\d{5}$/.test(customAddr.pincode)) {
          setFormError("Enter a complete event street address and valid 6-digit PIN code.");
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      const res = await createPartyOrderRequest({
        eventType: eventType.trim() || null,
        guestCount: guests,
        eventDate,
        eventTimeSlot: eventTimeSlot.trim() || null,
        fulfillmentType,
        addressId:
          fulfillmentType === "DELIVERY" && addressMode === "SAVED" ? selectedAddressId : null,
        customAddress:
          fulfillmentType === "DELIVERY" && addressMode === "CUSTOM"
            ? {
                label: customAddr.label.trim() || "Event Venue",
                recipientName: customAddr.recipientName.trim() || user?.fullName || "Host",
                contactPhone: customAddr.contactPhone.trim() || customerPhone.trim(),
                addressLine1: customAddr.addressLine1.trim(),
                addressLine2: customAddr.addressLine2.trim() || null,
                landmark: customAddr.landmark.trim() || null,
                city: customAddr.city.trim() || "Pune",
                state: customAddr.state.trim() || "Maharashtra",
                pincode: customAddr.pincode.trim(),
              }
            : null,
        customerName: user?.fullName,
        customerPhone: customerPhone.trim() || user?.phone || undefined,
        specialRequirements: specialRequirements.trim() || null,
        items: selectedItems.map((item) => ({
          productId: item.product.id,
          variantId: item.variantId,
          quantity: item.quantity,
        })),
      });

      toast.success(res.message);
      setSelectedItems([]);
      setSpecialRequirements("");
      loadMyData();
      switchTab("my");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not submit party order request.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelRequest = async (id: string) => {
    setCancellingId(id);
    try {
      const res = await cancelMyPartyOrderRequest(id);
      toast.success(res.message);
      loadMyData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not cancel party order.");
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="bg-oat py-10 sm:py-14">
      <SeoHead
        title={`Healthy Party & Corporate Catering in Pune | ${settings.cafeName}`}
        description={`Order bulk zero-maida pizzas, fruit salads, avocado sourdough platters & protein smoothies for office lunches and birthdays across ${buildLocalAreaSummary(settings.serviceAreas)}.`}
        canonicalPath="/party-orders"
        keywords="healthy party catering Pune, corporate healthy lunch Pune, bulk healthy food Pune"
        structuredData={buildBreadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Party Orders", path: "/party-orders" },
        ])}
      />
      <Container size="lg">
        {/* Hero */}
        <div className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-terracotta/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-terracotta">
                <PartyPopper className="h-3.5 w-3.5" aria-hidden="true" />
                Bulk Catering · 10–50 Guests
              </span>
              <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
                Healthy Party &amp; Bulk Orders
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                Host nourishing office lunches, birthdays, and house gatherings with zero-maida
                whole-wheat pizzas, avocado sourdough platters, makhana jars, and protein shakes.
              </p>
            </div>

            <div className="max-w-xs rounded-2xl border border-forest/15 bg-oat/80 p-4 text-xs">
              <p className="inline-flex items-center gap-1.5 font-bold text-forest">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                Owner Confirmation Required
              </p>
              <p className="mt-1 leading-relaxed text-ink-muted">
                {catalog?.policy.notice ??
                  "Indicative pricing is calculated live from menu prices. Requests require manual owner confirmation & custom quote before acceptance."}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-2 border-t border-forest/10 pt-5">
            <button
              type="button"
              onClick={() => switchTab("plan")}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                activeTab === "plan"
                  ? "bg-forest text-oat shadow-sm"
                  : "border border-forest/15 bg-oat/50 text-ink-muted hover:text-forest"
              }`}
            >
              Request Bulk Order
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
              My Party Requests ({myRequests.length})
            </button>
          </div>
        </div>

        {/* Tab 1: Plan & Request Bulk Order */}
        {activeTab === "plan" && (
          <form
            onSubmit={(e) => void handleSubmitRequest(e)}
            className="mt-8 grid gap-8 lg:grid-cols-12 lg:items-start"
          >
            <div className="space-y-6 lg:col-span-7">
              {/* Step 1: Event & Guest Count */}
              <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-forest text-xs font-bold text-oat">
                    1
                  </span>
                  <div>
                    <h2 className="font-display text-xl font-semibold text-ink">
                      Event Details &amp; Guest Count (10–50)
                    </h2>
                    <p className="text-xs text-ink-muted">
                      Advance booking required (at least 1 day prior to event)
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {EVENT_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setEventType(preset)}
                      className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                        eventType === preset
                          ? "border-forest bg-forest text-oat"
                          : "border-forest/20 bg-oat/50 text-ink-muted hover:border-forest"
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Guest Count (10–50 people) *"
                    type="number"
                    min={10}
                    max={50}
                    required
                    value={guestCount}
                    onChange={(e) => setGuestCount(e.target.value)}
                    hint="Initial party kitchen capacity: 10–50 guests."
                  />
                  <Input
                    label="Preferred Event Date *"
                    type="date"
                    min={getMinEventDateIso()}
                    max={getMaxEventDateIso()}
                    required
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                  />
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Preferred Serving / Delivery Window"
                    placeholder="e.g. 12:30 PM – 01:30 PM"
                    value={eventTimeSlot}
                    onChange={(e) => setEventTimeSlot(e.target.value)}
                  />
                  <Input
                    label="Contact Phone *"
                    type="tel"
                    required
                    placeholder="10-digit mobile number"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                  />
                </div>
              </section>

              {/* Step 2: Select Dishes & Bulk Quantities */}
              <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-forest text-xs font-bold text-oat">
                      2
                    </span>
                    <div>
                      <h2 className="font-display text-xl font-semibold text-ink">
                        Select Dishes &amp; Quantities
                      </h2>
                      <p className="text-xs text-ink-muted">
                        Choose multiple kitchen items for your indicative catering estimate
                      </p>
                    </div>
                  </div>
                </div>

                <div className="relative mt-4">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Search pizzas, snacks, breakfast toasts, shakes..."
                    className="w-full rounded-xl border border-forest/20 bg-oat/40 py-2 pl-9 pr-3 text-sm text-ink focus:border-forest focus:outline-none"
                  />
                </div>

                {loadingCatalog ? (
                  <div className="mt-4 space-y-3">
                    <Skeleton className="h-20 rounded-2xl" />
                    <Skeleton className="h-20 rounded-2xl" />
                  </div>
                ) : catalogError ? (
                  <div className="mt-4">
                    <ErrorState
                      title="Could not load menu items"
                      message={catalogError}
                      onRetry={loadCatalog}
                    />
                  </div>
                ) : (
                  <div className="mt-4 grid max-h-96 gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
                    {filteredProducts.map((product) => {
                      const activeVariant = getActiveVariant(product);
                      const unitPrice = activeVariant
                        ? (activeVariant.discountedPrice ?? activeVariant.price)
                        : (product.discountedPrice ?? product.basePrice);

                      return (
                        <div
                          key={product.id}
                          className="flex flex-col justify-between rounded-2xl border border-forest/15 bg-oat/30 p-3.5 text-xs"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <DietBadge dietType={product.dietType} />
                                <span className="font-bold text-ink">{product.name}</span>
                              </div>
                              <span className="shrink-0 font-bold text-forest">₹{unitPrice}</span>
                            </div>
                            <p className="mt-1 text-[11px] text-ink-muted">
                              {product.category.name}
                            </p>

                            {product.variants.length > 0 && (
                              <select
                                aria-label={`Select portion for ${product.name}`}
                                value={activeVariant?.id ?? ""}
                                onChange={(e) =>
                                  setSelectedVariantByProduct((prev) => ({
                                    ...prev,
                                    [product.id]: e.target.value,
                                  }))
                                }
                                className="mt-2 w-full rounded-lg border border-forest/15 bg-white px-2 py-1 text-[11px] font-medium text-ink"
                              >
                                {product.variants.map((v) => (
                                  <option key={v.id} value={v.id}>
                                    {v.label} — ₹{v.discountedPrice ?? v.price}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>

                          <div className="mt-3 flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => addOrIncrementProduct(product, 10)}
                            >
                              +10
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => addOrIncrementProduct(product, 25)}
                            >
                              +25
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Step 3: Venue Address & Special Requirements */}
              <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-forest text-xs font-bold text-oat">
                    3
                  </span>
                  <div>
                    <h2 className="font-display text-xl font-semibold text-ink">
                      Delivery Venue &amp; Special Requirements
                    </h2>
                    <p className="text-xs text-ink-muted">
                      Specify where we should deliver your party spread and any dietary/packaging
                      notes
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setFulfillmentType("DELIVERY")}
                    className={`flex items-center gap-2.5 rounded-2xl border p-3.5 text-left text-xs ${
                      fulfillmentType === "DELIVERY"
                        ? "border-forest bg-forest/5 font-bold ring-2 ring-forest/20"
                        : "border-forest/15 bg-white"
                    }`}
                  >
                    <Truck className="h-4 w-4 text-terracotta" aria-hidden="true" />
                    Event Delivery
                  </button>
                  <button
                    type="button"
                    onClick={() => setFulfillmentType("PICKUP")}
                    className={`flex items-center gap-2.5 rounded-2xl border p-3.5 text-left text-xs ${
                      fulfillmentType === "PICKUP"
                        ? "border-forest bg-forest/5 font-bold ring-2 ring-forest/20"
                        : "border-forest/15 bg-white"
                    }`}
                  >
                    <Store className="h-4 w-4 text-forest" aria-hidden="true" />
                    Kitchen Self-Pickup
                  </button>
                </div>

                {fulfillmentType === "DELIVERY" && (
                  <div className="mt-4 space-y-3 rounded-2xl border border-forest/15 bg-oat/40 p-4">
                    {savedAddresses.length > 0 && (
                      <div className="flex flex-wrap gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => setAddressMode("SAVED")}
                          className={`rounded-lg px-3 py-1 font-bold ${
                            addressMode === "SAVED"
                              ? "bg-forest text-oat"
                              : "border border-forest/15 bg-white text-ink-muted"
                          }`}
                        >
                          Use Saved Address
                        </button>
                        <button
                          type="button"
                          onClick={() => setAddressMode("CUSTOM")}
                          className={`rounded-lg px-3 py-1 font-bold ${
                            addressMode === "CUSTOM"
                              ? "bg-forest text-oat"
                              : "border border-forest/15 bg-white text-ink-muted"
                          }`}
                        >
                          Enter Event Venue Address
                        </button>
                      </div>
                    )}

                    {addressMode === "SAVED" && savedAddresses.length > 0 ? (
                      <select
                        value={selectedAddressId}
                        onChange={(e) => setSelectedAddressId(e.target.value)}
                        className="w-full rounded-xl border border-forest/20 bg-white px-3 py-2.5 text-sm text-ink"
                      >
                        {savedAddresses.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.label} — {a.addressLine1}, {a.city} ({a.pincode})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Input
                          label="Contact Person *"
                          value={customAddr.recipientName}
                          onChange={(e) =>
                            setCustomAddr((p) => ({ ...p, recipientName: e.target.value }))
                          }
                        />
                        <Input
                          label="PIN Code *"
                          placeholder="e.g. 560038"
                          maxLength={6}
                          value={customAddr.pincode}
                          onChange={(e) =>
                            setCustomAddr((p) => ({ ...p, pincode: e.target.value }))
                          }
                        />
                        <div className="sm:col-span-2">
                          <Input
                            label="Venue / Building & Street Address *"
                            placeholder="Floor, office/apartment name, street details"
                            value={customAddr.addressLine1}
                            onChange={(e) =>
                              setCustomAddr((p) => ({ ...p, addressLine1: e.target.value }))
                            }
                          />
                        </div>
                        <Input
                          label="Landmark"
                          placeholder="Optional landmark"
                          value={customAddr.landmark}
                          onChange={(e) =>
                            setCustomAddr((p) => ({ ...p, landmark: e.target.value }))
                          }
                        />
                        <Input
                          label="City"
                          value={customAddr.city}
                          onChange={(e) => setCustomAddr((p) => ({ ...p, city: e.target.value }))}
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-ink-muted">
                    Special Requirements &amp; Packaging Preferences
                  </label>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {REQUIREMENT_CHIPS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => appendRequirementChip(chip)}
                        className="rounded-full border border-forest/20 bg-oat/70 px-3 py-1 text-xs font-medium text-forest transition hover:bg-forest hover:text-oat"
                      >
                        + {chip}
                      </button>
                    ))}
                  </div>
                  <div className="mt-3">
                    <Textarea
                      rows={3}
                      maxLength={1000}
                      placeholder="Jain / no-onion notes, allergy guidance, tray setup, serving schedule..."
                      value={specialRequirements}
                      onChange={(e) => setSpecialRequirements(e.target.value)}
                    />
                  </div>
                </div>
              </section>
            </div>

            {/* Right Sticky Summary */}
            <aside className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm lg:col-span-5 lg:sticky lg:top-24">
              <div className="flex items-center justify-between gap-2 border-b border-forest/10 pb-3">
                <h2 className="font-display text-2xl font-semibold text-ink">
                  Indicative Quote Summary
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-forest/10 px-2.5 py-1 text-xs font-bold text-forest">
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  {parsedGuests} Guests
                </span>
              </div>

              {selectedItems.length === 0 ? (
                <div className="py-8 text-center text-xs text-ink-muted">
                  <ClipboardList className="mx-auto h-7 w-7 text-forest/40" aria-hidden="true" />
                  <p className="mt-2 font-semibold text-ink">No party dishes added yet</p>
                  <p className="mt-0.5">
                    Click <strong>+10</strong> or <strong>+25</strong> next to menu items on the
                    left to build your catering spread.
                  </p>
                </div>
              ) : (
                <div className="mt-4 max-h-72 space-y-3 overflow-y-auto border-b border-forest/10 pb-4">
                  {selectedItems.map((item) => (
                    <div
                      key={item.key}
                      className="flex items-start justify-between gap-2 rounded-2xl bg-oat/50 p-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <DietBadge dietType={item.product.dietType} />
                          <span className="truncate font-bold text-ink">{item.product.name}</span>
                        </div>
                        {item.variantLabel && (
                          <p className="text-[11px] text-ink-muted">{item.variantLabel}</p>
                        )}
                        <div className="mt-2 flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={`Decrease quantity for ${item.product.name}`}
                            onClick={() => setItemQuantity(item.key, item.quantity - 1)}
                            className="flex h-6 w-6 items-center justify-center rounded-md border border-forest/20 bg-white text-forest"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            max={500}
                            aria-label={`Quantity for ${item.product.name}`}
                            value={item.quantity}
                            onChange={(e) => setItemQuantity(item.key, Number(e.target.value))}
                            className="w-14 rounded-md border border-forest/20 bg-white py-0.5 text-center font-bold text-ink"
                          />
                          <button
                            type="button"
                            aria-label={`Increase quantity for ${item.product.name}`}
                            onClick={() => setItemQuantity(item.key, item.quantity + 1)}
                            className="flex h-6 w-6 items-center justify-center rounded-md border border-forest/20 bg-white text-forest"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${item.product.name}`}
                            onClick={() => removeItem(item.key)}
                            className="ml-1 text-red-600 hover:text-red-800"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-forest">
                          ₹{(item.unitPrice * item.quantity).toLocaleString("en-IN")}
                        </p>
                        <p className="text-[11px] text-ink-muted">₹{item.unitPrice} / unit</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between text-ink-muted">
                  <span>Total Dish Servings</span>
                  <span className="font-semibold text-ink">{totalServings} units</span>
                </div>
                <div className="flex justify-between text-ink-muted">
                  <span>Indicative Per Guest</span>
                  <span className="font-semibold text-ink">
                    {indicativeSubtotal > 0 ? `~₹${perGuestEstimate}/guest` : "—"}
                  </span>
                </div>
                <div className="flex justify-between border-t border-forest/10 pt-3 text-base font-bold text-ink">
                  <span>Indicative Total</span>
                  <span className="text-2xl text-forest">
                    ₹{indicativeSubtotal.toLocaleString("en-IN")}
                  </span>
                </div>
              </div>

              <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
                Requests are reviewed personally by our owner before confirmation. Custom bulk
                pricing &amp; final delivery timing will be shared prior to order conversion.
              </div>

              {formError && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
                >
                  {formError}
                </div>
              )}

              <div className="mt-5">
                <Button type="submit" variant="primary" size="lg" fullWidth loading={submitting}>
                  {isAuthenticated ? "Submit Party Order Request" : "Sign In to Request Quote"}
                </Button>
              </div>
            </aside>
          </form>
        )}

        {/* Tab 2: My Party Requests */}
        {activeTab === "my" && (
          <div className="mt-8">
            {!isAuthenticated ? (
              <EmptyState
                icon={<PartyPopper className="h-7 w-7" aria-hidden="true" />}
                title="Sign in to track your party catering requests"
                description="View status updates, custom quotes from our owner, and converted kitchen orders."
                action={
                  <Link to="/login?redirect=/party-orders">
                    <Button variant="primary">Sign In</Button>
                  </Link>
                }
              />
            ) : loadingMy ? (
              <div className="space-y-4">
                <Skeleton className="h-40 rounded-3xl" />
                <Skeleton className="h-40 rounded-3xl" />
              </div>
            ) : myRequests.length === 0 ? (
              <EmptyState
                icon={<Calendar className="h-7 w-7" aria-hidden="true" />}
                title="No party or bulk requests submitted yet"
                description="Plan your next 10–50 guest celebration or team lunch to receive a custom kitchen quote."
                action={
                  <Button variant="primary" onClick={() => switchTab("plan")}>
                    Plan a Party Order
                  </Button>
                }
              />
            ) : (
              <div className="space-y-4">
                {myRequests.map((req) => {
                  const statusMeta = STATUS_BADGE[req.status];
                  const canCancel = req.status === "PENDING_REVIEW" || req.status === "QUOTED";

                  return (
                    <article
                      key={req.id}
                      className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-forest">
                              {req.requestNumber}
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${statusMeta.className}`}
                            >
                              {statusMeta.label}
                            </span>
                            <span className="rounded-full bg-oat px-2.5 py-0.5 text-xs font-semibold text-ink-muted">
                              {req.guestCount} Guests · {req.eventDate}
                            </span>
                          </div>
                          <h2 className="mt-2 font-display text-xl font-bold text-ink">
                            {req.eventType ?? "Bulk Party Catering Request"}
                          </h2>
                          <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-muted">
                            <MapPin className="h-3.5 w-3.5 text-terracotta" aria-hidden="true" />
                            {req.fulfillmentType === "PICKUP"
                              ? `Self-Pickup · ${req.pickupAddressSnapshot ?? "Pune Kitchen"}`
                              : req.deliveryAddressJson
                                ? `${req.deliveryAddressJson.addressLine1}, ${req.deliveryAddressJson.city} (${req.deliveryAddressJson.pincode})`
                                : "Delivery"}
                          </p>
                        </div>

                        <div className="text-right text-xs">
                          <p className="text-ink-muted">
                            Indicative: <strong>₹{req.indicativeTotal}</strong>
                          </p>
                          {req.finalQuotedTotal !== null && (
                            <p className="mt-0.5 text-base font-bold text-forest">
                              Owner Quote: ₹{req.finalQuotedTotal}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap gap-2 border-t border-forest/10 pt-3 text-xs">
                        {req.items.map((i) => (
                          <span
                            key={i.id}
                            className="rounded-xl border border-forest/15 bg-oat/50 px-2.5 py-1 font-medium text-ink"
                          >
                            {i.quantity}× {i.productName}
                            {i.variantLabel ? ` (${i.variantLabel})` : ""} · ₹
                            {i.indicativeLineTotal}
                          </span>
                        ))}
                      </div>

                      {req.pricingNotes && (
                        <p className="mt-3 rounded-xl bg-emerald-50 px-3.5 py-2 text-xs text-emerald-900">
                          <strong>Owner Quote Note:</strong> {req.pricingNotes}
                        </p>
                      )}

                      {req.rejectionReason && (
                        <p className="mt-3 rounded-xl bg-red-50 px-3.5 py-2 text-xs text-red-800">
                          <strong>Decline Note:</strong> {req.rejectionReason}
                        </p>
                      )}

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                        {req.convertedOrderNumber ? (
                          <Link to={`/orders/${encodeURIComponent(req.convertedOrderNumber)}`}>
                            <Button
                              variant="primary"
                              size="sm"
                              leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                            >
                              Track Confirmed Order ({req.convertedOrderNumber})
                            </Button>
                          </Link>
                        ) : (
                          <span className="text-xs text-ink-muted">
                            {req.status === "PENDING_REVIEW"
                              ? "Waiting for kitchen owner review — never auto-accepted."
                              : null}
                          </span>
                        )}

                        {canCancel && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            loading={cancellingId === req.id}
                            className="text-red-700 hover:bg-red-50"
                            leftIcon={<XCircle className="h-3.5 w-3.5" />}
                            onClick={() => void handleCancelRequest(req.id)}
                          >
                            Cancel Request
                          </Button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </Container>
    </div>
  );
}
