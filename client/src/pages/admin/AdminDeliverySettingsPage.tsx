import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  IndianRupee,
  MapPin,
  Plus,
  Save,
  ShieldAlert,
  Store,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Button, Container, ErrorState, Input, LoadingState, Textarea } from "../../components/ui";
import { useToast } from "../../hooks/useToast";
import {
  fetchAdminDeliverySettings,
  toggleAdminOrderAcceptance,
  updateAdminDeliverySettings,
} from "../../lib/deliverySettingsApi";
import type { DeliveryConfig, DeliveryTimeSlotConfig } from "../../types/storefront";

const WEEKDAYS = [
  { code: "MON", label: "Mon" },
  { code: "TUE", label: "Tue" },
  { code: "WED", label: "Wed" },
  { code: "THU", label: "Thu" },
  { code: "FRI", label: "Fri" },
  { code: "SAT", label: "Sat" },
  { code: "SUN", label: "Sun" },
] as const;

export default function AdminDeliverySettingsPage() {
  const { toast } = useToast();

  const [settings, setSettings] = useState<DeliveryConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [newArea, setNewArea] = useState("");
  const [newPincode, setNewPincode] = useState("");

  const [newSlotLabel, setNewSlotLabel] = useState("");
  const [newSlotWindow, setNewSlotWindow] = useState("");
  const [newSlotSameDayOnly, setNewSlotSameDayOnly] = useState(false);

  const loadSettings = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchAdminDeliverySettings()
      .then((res) => setSettings(res.settings))
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to load delivery settings.");
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleQuickToggleOrders = async () => {
    if (!settings) return;
    setToggling(true);
    try {
      const nextState = !settings.isAcceptingOrders;
      const res = await toggleAdminOrderAcceptance(
        nextState,
        nextState ? null : (settings.closureReason ?? "Kitchen is temporarily closed for orders.")
      );
      setSettings(res.settings);
      toast.success(res.message);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not toggle kitchen status.");
    } finally {
      setToggling(false);
    }
  };

  const handleAddArea = () => {
    if (!settings) return;
    const trimmed = newArea.trim();
    if (trimmed.length < 2) {
      toast.error("Area name must be at least 2 characters.");
      return;
    }
    if (settings.serviceAreas.some((a) => a.toLowerCase() === trimmed.toLowerCase())) {
      toast.info(`${trimmed} is already in your service areas.`);
      return;
    }
    setSettings({ ...settings, serviceAreas: [...settings.serviceAreas, trimmed] });
    setNewArea("");
  };

  const handleRemoveArea = (area: string) => {
    if (!settings) return;
    setSettings({
      ...settings,
      serviceAreas: settings.serviceAreas.filter((a) => a !== area),
    });
  };

  const handleAddPincode = () => {
    if (!settings) return;
    const trimmed = newPincode.trim();
    if (!/^[1-9]\d{5}$/.test(trimmed)) {
      toast.error("Enter a valid 6-digit Indian PIN code.");
      return;
    }
    if (settings.servicePincodes.includes(trimmed)) {
      toast.info(`PIN code ${trimmed} is already added.`);
      return;
    }
    setSettings({ ...settings, servicePincodes: [...settings.servicePincodes, trimmed] });
    setNewPincode("");
  };

  const handleRemovePincode = (pin: string) => {
    if (!settings) return;
    setSettings({
      ...settings,
      servicePincodes: settings.servicePincodes.filter((p) => p !== pin),
    });
  };

  const toggleDay = (dayCode: string) => {
    if (!settings) return;
    const exists = settings.operatingDays.includes(dayCode);
    const nextDays = exists
      ? settings.operatingDays.filter((d) => d !== dayCode)
      : [...settings.operatingDays, dayCode];
    setSettings({ ...settings, operatingDays: nextDays });
  };

  const updateSlot = (id: string, patch: Partial<DeliveryTimeSlotConfig>) => {
    if (!settings) return;
    setSettings({
      ...settings,
      deliverySlots: settings.deliverySlots.map((slot) =>
        slot.id === id ? { ...slot, ...patch } : slot
      ),
    });
  };

  const removeSlot = (id: string) => {
    if (!settings) return;
    if (settings.deliverySlots.length <= 1) {
      toast.error("Keep at least one delivery time slot.");
      return;
    }
    setSettings({
      ...settings,
      deliverySlots: settings.deliverySlots.filter((s) => s.id !== id),
    });
  };

  const handleAddCustomSlot = () => {
    if (!settings) return;
    const label = newSlotLabel.trim();
    const windowText = newSlotWindow.trim();
    if (label.length < 2 || windowText.length < 2) {
      toast.error("Provide both a slot title and time window description.");
      return;
    }

    const generatedId = label
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 32);

    const uniqueId = settings.deliverySlots.some((s) => s.id === generatedId)
      ? `${generatedId}_${settings.deliverySlots.length + 1}`
      : generatedId || `SLOT_${settings.deliverySlots.length + 1}`;

    setSettings({
      ...settings,
      deliverySlots: [
        ...settings.deliverySlots,
        {
          id: uniqueId,
          label,
          windowText,
          sameDayOnly: newSlotSameDayOnly,
          isActive: true,
        },
      ],
    });
    setNewSlotLabel("");
    setNewSlotWindow("");
    setNewSlotSameDayOnly(false);
  };

  const handleSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!settings) return;
    setFormError(null);

    if (settings.isDeliveryEnabled && settings.servicePincodes.length === 0) {
      setFormError("Add at least one serviceable 6-digit PIN code when home delivery is enabled.");
      return;
    }
    if (settings.isPickupEnabled && !settings.pickupAddress?.trim()) {
      setFormError("Provide a pickup address when self-pickup is enabled.");
      return;
    }
    if (!settings.deliverySlots.some((s) => s.isActive)) {
      setFormError("Keep at least one delivery time slot active.");
      return;
    }

    setSaving(true);
    try {
      const res = await updateAdminDeliverySettings({
        cafeName: settings.cafeName,
        tagline: settings.tagline,
        isDeliveryEnabled: settings.isDeliveryEnabled,
        isPickupEnabled: settings.isPickupEnabled,
        pickupAddress: settings.pickupAddress?.trim() || null,
        serviceAreas: settings.serviceAreas,
        servicePincodes: settings.servicePincodes,
        minOrderAmount: Number(settings.minOrderAmount),
        deliveryFee: Number(settings.deliveryFee),
        freeDeliveryThreshold: Number(settings.freeDeliveryThreshold),
        operatingDays: settings.operatingDays,
        operatingHours: settings.operatingHours,
        deliverySlots: settings.deliverySlots,
        estimatedDeliveryMins: settings.estimatedDeliveryMins,
        whatsappNumber: settings.whatsappNumber,
        isAcceptingOrders: settings.isAcceptingOrders,
        closureReason: settings.isAcceptingOrders
          ? null
          : settings.closureReason?.trim() || "Kitchen is temporarily closed for orders.",
      });
      setSettings(res.settings);
      toast.success(res.message);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not save delivery settings.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Container size="lg" className="py-12">
        <LoadingState message="Loading kitchen delivery configuration..." />
      </Container>
    );
  }

  if (error || !settings) {
    return (
      <Container size="md" className="py-12">
        <ErrorState
          title="Could not load delivery settings"
          message={error ?? "Unable to fetch delivery settings."}
          onRetry={loadSettings}
        />
      </Container>
    );
  }

  return (
    <div className="bg-oat py-10 sm:py-14">
      <Container size="lg">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-forest/10 pb-6">
          <div>
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest hover:text-terracotta"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Admin Dashboard
            </Link>
            <h1 className="mt-2 font-display text-3xl font-bold text-ink">
              Delivery &amp; Kitchen Settings
            </h1>
            <p className="mt-1 text-sm text-ink-muted">
              Owner controls for serviceable zones, PIN codes, charges, slots, pickup, and order
              closures.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold ${
                settings.isAcceptingOrders
                  ? "bg-emerald-100 text-emerald-900"
                  : "bg-red-100 text-red-900"
              }`}
            >
              {settings.isAcceptingOrders ? (
                <>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Kitchen Open · Accepting Orders
                </>
              ) : (
                <>
                  <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                  Temporary Order Closure Active
                </>
              )}
            </span>

            <Button
              type="button"
              variant={settings.isAcceptingOrders ? "danger" : "primary"}
              size="sm"
              loading={toggling}
              onClick={() => void handleQuickToggleOrders()}
            >
              {settings.isAcceptingOrders ? "Pause All Orders" : "Resume Accepting Orders"}
            </Button>
          </div>
        </div>

        {formError && (
          <div
            role="alert"
            className="mt-6 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="mt-8 space-y-6">
          {/* 1. Temporary Order Closure & Fulfillment Modes */}
          <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2.5">
              <Store className="h-5 w-5 text-terracotta" aria-hidden="true" />
              <h2 className="font-display text-xl font-semibold text-ink">
                Availability &amp; Fulfillment Modes
              </h2>
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-3">
              <label className="flex items-start gap-3 rounded-2xl border border-forest/15 bg-oat/50 p-4 text-sm">
                <input
                  type="checkbox"
                  checked={settings.isAcceptingOrders}
                  onChange={(e) =>
                    setSettings({ ...settings, isAcceptingOrders: e.target.checked })
                  }
                  className="mt-1 h-4 w-4 rounded border-forest/30 text-forest focus:ring-forest"
                />
                <div>
                  <span className="block font-semibold text-ink">Accept Customer Orders</span>
                  <span className="text-xs text-ink-muted">
                    Uncheck to temporarily close checkout
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-3 rounded-2xl border border-forest/15 bg-oat/50 p-4 text-sm">
                <input
                  type="checkbox"
                  checked={settings.isDeliveryEnabled}
                  onChange={(e) =>
                    setSettings({ ...settings, isDeliveryEnabled: e.target.checked })
                  }
                  className="mt-1 h-4 w-4 rounded border-forest/30 text-forest focus:ring-forest"
                />
                <div>
                  <span className="block font-semibold text-ink">Home Delivery Enabled</span>
                  <span className="text-xs text-ink-muted">
                    Allow deliveries within configured PIN codes
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-3 rounded-2xl border border-forest/15 bg-oat/50 p-4 text-sm">
                <input
                  type="checkbox"
                  checked={settings.isPickupEnabled}
                  onChange={(e) => setSettings({ ...settings, isPickupEnabled: e.target.checked })}
                  className="mt-1 h-4 w-4 rounded border-forest/30 text-forest focus:ring-forest"
                />
                <div>
                  <span className="block font-semibold text-ink">Self-Pickup Enabled</span>
                  <span className="text-xs text-ink-muted">
                    Allow customers to pick up at your kitchen
                  </span>
                </div>
              </label>
            </div>

            {!settings.isAcceptingOrders && (
              <div className="mt-4">
                <Textarea
                  label="Temporary Closure Notice (Shown at Checkout)"
                  rows={2}
                  maxLength={200}
                  placeholder="E.g., Kitchen is closed today for maintenance and will reopen tomorrow at 7:30 AM."
                  value={settings.closureReason ?? ""}
                  onChange={(e) => setSettings({ ...settings, closureReason: e.target.value })}
                />
              </div>
            )}

            {settings.isPickupEnabled && (
              <div className="mt-4">
                <Input
                  label="Kitchen Pickup Address"
                  required
                  value={settings.pickupAddress ?? ""}
                  onChange={(e) => setSettings({ ...settings, pickupAddress: e.target.value })}
                  placeholder="Akshav Home Kitchen, Indiranagar, Bengaluru 560038"
                />
              </div>
            )}
          </section>

          {/* 2. Delivery Pricing & Minimum Order */}
          <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2.5">
              <IndianRupee className="h-5 w-5 text-terracotta" aria-hidden="true" />
              <h2 className="font-display text-xl font-semibold text-ink">
                Minimum Order &amp; Delivery Charges
              </h2>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                label="Minimum Order Amount (₹)"
                type="number"
                min={0}
                max={5000}
                required
                value={String(settings.minOrderAmount)}
                onChange={(e) =>
                  setSettings({ ...settings, minOrderAmount: Number(e.target.value) || 0 })
                }
              />
              <Input
                label="Standard Delivery Fee (₹)"
                type="number"
                min={0}
                max={500}
                required
                value={String(settings.deliveryFee)}
                onChange={(e) =>
                  setSettings({ ...settings, deliveryFee: Number(e.target.value) || 0 })
                }
              />
              <Input
                label="Free Delivery Above (₹)"
                type="number"
                min={0}
                max={10000}
                required
                value={String(settings.freeDeliveryThreshold)}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    freeDeliveryThreshold: Number(e.target.value) || 0,
                  })
                }
              />
              <Input
                label="Est. Delivery Time"
                required
                value={settings.estimatedDeliveryMins}
                onChange={(e) =>
                  setSettings({ ...settings, estimatedDeliveryMins: e.target.value })
                }
                placeholder="30–40 mins"
              />
            </div>
          </section>

          {/* 3. Delivery Locations & PIN Codes */}
          <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2.5">
              <MapPin className="h-5 w-5 text-terracotta" aria-hidden="true" />
              <h2 className="font-display text-xl font-semibold text-ink">
                Serviceable Locations &amp; PIN Codes
              </h2>
            </div>

            <div className="mt-5 grid gap-6 lg:grid-cols-2">
              {/* Areas */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-forest">
                  Delivery Neighborhoods / Areas
                </h3>
                <div className="mt-2.5 flex gap-2">
                  <Input
                    aria-label="Add delivery area"
                    placeholder="e.g., Domlur"
                    value={newArea}
                    onChange={(e) => setNewArea(e.target.value)}
                  />
                  <Button type="button" variant="outline" onClick={handleAddArea}>
                    Add
                  </Button>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {settings.serviceAreas.map((area) => (
                    <span
                      key={area}
                      className="inline-flex items-center gap-1.5 rounded-full border border-forest/20 bg-oat px-3 py-1 text-xs font-semibold text-ink"
                    >
                      {area}
                      <button
                        type="button"
                        onClick={() => handleRemoveArea(area)}
                        aria-label={`Remove ${area}`}
                        className="text-ink-muted hover:text-red-700"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* PIN Codes */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-forest">
                  Eligible 6-Digit PIN Codes (Enforced at Checkout)
                </h3>
                <div className="mt-2.5 flex gap-2">
                  <Input
                    aria-label="Add 6-digit PIN code"
                    maxLength={6}
                    placeholder="e.g., 560038"
                    value={newPincode}
                    onChange={(e) => setNewPincode(e.target.value)}
                  />
                  <Button type="button" variant="outline" onClick={handleAddPincode}>
                    Add PIN
                  </Button>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {settings.servicePincodes.map((pin) => (
                    <span
                      key={pin}
                      className="inline-flex items-center gap-1.5 rounded-full border border-forest/25 bg-forest/5 px-3 py-1 text-xs font-bold text-forest"
                    >
                      {pin}
                      <button
                        type="button"
                        onClick={() => handleRemovePincode(pin)}
                        aria-label={`Remove pincode ${pin}`}
                        className="text-forest/70 hover:text-red-700"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* 4. Operating Days, Hours & Delivery Time Slots */}
          <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2.5">
              <Calendar className="h-5 w-5 text-terracotta" aria-hidden="true" />
              <h2 className="font-display text-xl font-semibold text-ink">
                Operating Days, Hours &amp; Delivery Slots
              </h2>
            </div>

            <div className="mt-5 grid gap-5 lg:grid-cols-2">
              <div>
                <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-forest">
                  Open Days of the Week
                </span>
                <div className="flex flex-wrap gap-2">
                  {WEEKDAYS.map((day) => {
                    const active = settings.operatingDays.includes(day.code);
                    return (
                      <button
                        key={day.code}
                        type="button"
                        onClick={() => toggleDay(day.code)}
                        className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                          active
                            ? "bg-forest text-oat shadow-sm"
                            : "border border-forest/20 bg-oat text-ink-muted hover:text-ink"
                        }`}
                      >
                        {day.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Operating Hours Display"
                  required
                  value={settings.operatingHours}
                  onChange={(e) => setSettings({ ...settings, operatingHours: e.target.value })}
                  placeholder="7:30 AM – 10:30 PM Daily"
                />
                <Input
                  label="Kitchen WhatsApp Number"
                  required
                  value={settings.whatsappNumber}
                  onChange={(e) => setSettings({ ...settings, whatsappNumber: e.target.value })}
                  placeholder="+91 79724 13759"
                />
              </div>
            </div>

            {/* Slots Table/Cards */}
            <div className="mt-6 border-t border-forest/10 pt-5">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-terracotta" aria-hidden="true" />
                <h3 className="text-sm font-bold text-ink">Configured Delivery Time Slots</h3>
              </div>

              <div className="mt-3 space-y-2.5">
                {settings.deliverySlots.map((slot) => (
                  <div
                    key={slot.id}
                    className={`flex flex-wrap items-center gap-3 rounded-2xl border p-3.5 ${
                      slot.isActive
                        ? "border-forest/15 bg-oat/40"
                        : "border-gray-200 bg-gray-100/70 opacity-75"
                    }`}
                  >
                    <input
                      type="checkbox"
                      aria-label={`Enable ${slot.label}`}
                      checked={slot.isActive}
                      onChange={(e) => updateSlot(slot.id, { isActive: e.target.checked })}
                      className="h-4 w-4 rounded border-forest/30 text-forest focus:ring-forest"
                    />
                    <div className="grid flex-1 gap-2 sm:grid-cols-2">
                      <Input
                        aria-label={`Label for ${slot.id}`}
                        value={slot.label}
                        onChange={(e) => updateSlot(slot.id, { label: e.target.value })}
                      />
                      <Input
                        aria-label={`Window for ${slot.id}`}
                        value={slot.windowText}
                        onChange={(e) => updateSlot(slot.id, { windowText: e.target.value })}
                      />
                    </div>
                    <label className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                      <input
                        type="checkbox"
                        checked={slot.sameDayOnly}
                        onChange={(e) => updateSlot(slot.id, { sameDayOnly: e.target.checked })}
                        className="h-3.5 w-3.5 rounded border-forest/30 text-forest"
                      />
                      Same-day only
                    </label>
                    <button
                      type="button"
                      onClick={() => removeSlot(slot.id)}
                      aria-label={`Remove ${slot.label}`}
                      className="rounded-lg p-1.5 text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Add New Slot Row */}
              <div className="mt-4 rounded-2xl border border-dashed border-forest/25 bg-oat/30 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-forest">
                  Add Custom Time Slot
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-3">
                  <div className="min-w-[180px] flex-1">
                    <Input
                      aria-label="New slot label"
                      placeholder="Slot title (e.g., Late Morning)"
                      value={newSlotLabel}
                      onChange={(e) => setNewSlotLabel(e.target.value)}
                    />
                  </div>
                  <div className="min-w-[200px] flex-1">
                    <Input
                      aria-label="New slot window"
                      placeholder="Window (e.g., 10:30 AM – 12:00 PM)"
                      value={newSlotWindow}
                      onChange={(e) => setNewSlotWindow(e.target.value)}
                    />
                  </div>
                  <label className="flex items-center gap-1.5 text-xs font-medium text-ink">
                    <input
                      type="checkbox"
                      checked={newSlotSameDayOnly}
                      onChange={(e) => setNewSlotSameDayOnly(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-forest/30 text-forest"
                    />
                    Same-day only
                  </label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    leftIcon={<Plus className="h-4 w-4" />}
                    onClick={handleAddCustomSlot}
                  >
                    Add Slot
                  </Button>
                </div>
              </div>
            </div>
          </section>

          {/* Save Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-forest/15 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-xs text-ink-muted">
              <Truck className="h-4 w-4 text-forest" aria-hidden="true" />
              <span>Changes apply immediately to storefront info and customer checkout.</span>
            </div>
            <Button
              type="submit"
              size="lg"
              variant="primary"
              loading={saving}
              leftIcon={<Save className="h-4 w-4" />}
            >
              Save Delivery Settings
            </Button>
          </div>
        </form>
      </Container>
    </div>
  );
}
