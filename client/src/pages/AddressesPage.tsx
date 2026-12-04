import { Briefcase, Check, Edit2, Home, MapPin, Phone, Plus, Star, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import CustomerAccountHeader from "../components/CustomerAccountHeader";
import {
  Button,
  ConfirmDialog,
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
import {
  createCustomerAddress,
  deleteCustomerAddress,
  fetchCustomerAddresses,
  setDefaultCustomerAddress,
  updateCustomerAddress,
} from "../lib/authApi";
import type { AddressPayload, CustomerAddress } from "../types/auth";

const LABEL_PRESETS = ["Home", "Work", "Other"] as const;

interface AddressFormState {
  label: string;
  recipientName: string;
  contactPhone: string;
  addressLine1: string;
  addressLine2: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
  deliveryNotes: string;
  isDefault: boolean;
}

type AddressErrors = Partial<Record<keyof AddressFormState, string>>;

function normalizePhoneInput(raw: string): string {
  const cleaned = raw.replace(/[\s\-()]/g, "");
  if (cleaned.startsWith("+91") && cleaned.length === 13) return cleaned.slice(3);
  if (cleaned.startsWith("91") && cleaned.length === 12) return cleaned.slice(2);
  return cleaned;
}

function renderLabelIcon(label: string) {
  const lower = label.trim().toLowerCase();
  if (lower === "home") return <Home className="h-4 w-4 text-forest" aria-hidden="true" />;
  if (lower === "work" || lower === "office")
    return <Briefcase className="h-4 w-4 text-forest" aria-hidden="true" />;
  return <MapPin className="h-4 w-4 text-forest" aria-hidden="true" />;
}

export default function AddressesPage() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<CustomerAddress | null>(null);
  const [form, setForm] = useState<AddressFormState>({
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
    isDefault: false,
  });
  const [formErrors, setFormErrors] = useState<AddressErrors>({});
  const [saving, setSaving] = useState(false);

  const [settingDefaultId, setSettingDefaultId] = useState<string | null>(null);
  const [deletingTarget, setDeletingTarget] = useState<CustomerAddress | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAddresses = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchCustomerAddresses()
      .then((res) => setAddresses(res.addresses))
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to load saved addresses.");
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadAddresses();
  }, [loadAddresses]);

  const openAddModal = () => {
    setEditingAddress(null);
    setFormErrors({});
    setForm({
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
      isDefault: addresses.length === 0,
    });
    setModalOpen(true);
  };

  const openEditModal = (addr: CustomerAddress) => {
    setEditingAddress(addr);
    setFormErrors({});
    setForm({
      label: addr.label,
      recipientName: addr.recipientName,
      contactPhone: addr.contactPhone,
      addressLine1: addr.addressLine1,
      addressLine2: addr.addressLine2 ?? "",
      landmark: addr.landmark ?? "",
      city: addr.city,
      state: addr.state,
      pincode: addr.pincode,
      deliveryNotes: addr.deliveryNotes ?? "",
      isDefault: addr.isDefault,
    });
    setModalOpen(true);
  };

  const validateForm = (): boolean => {
    const next: AddressErrors = {};
    if (form.label.trim().length < 2) next.label = "Enter an address label (e.g. Home, Work).";
    if (form.recipientName.trim().length < 2) next.recipientName = "Recipient name is required.";
    if (!/^[6-9]\d{9}$/.test(normalizePhoneInput(form.contactPhone))) {
      next.contactPhone = "Enter a valid 10-digit Indian mobile number.";
    }
    if (form.addressLine1.trim().length < 5) {
      next.addressLine1 = "Enter flat/house no. and building/street (min 5 characters).";
    }
    if (form.city.trim().length < 2) next.city = "City is required.";
    if (form.state.trim().length < 2) next.state = "State is required.";
    if (!/^[1-9]\d{5}$/.test(form.pincode.trim())) {
      next.pincode = "Enter a valid 6-digit Indian pincode.";
    }
    setFormErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmitAddress = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!validateForm()) return;

    const payload: AddressPayload = {
      label: form.label.trim(),
      recipientName: form.recipientName.trim(),
      contactPhone: normalizePhoneInput(form.contactPhone),
      addressLine1: form.addressLine1.trim(),
      addressLine2: form.addressLine2.trim() || null,
      landmark: form.landmark.trim() || null,
      city: form.city.trim(),
      state: form.state.trim(),
      pincode: form.pincode.trim(),
      deliveryNotes: form.deliveryNotes.trim() || null,
      isDefault: form.isDefault,
    };

    setSaving(true);
    try {
      if (editingAddress) {
        const res = await updateCustomerAddress(editingAddress.id, payload);
        toast.success(res.message);
      } else {
        const res = await createCustomerAddress(payload);
        toast.success(res.message);
      }
      setModalOpen(false);
      loadAddresses();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not save delivery address.");
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (addressId: string) => {
    setSettingDefaultId(addressId);
    try {
      const res = await setDefaultCustomerAddress(addressId);
      toast.success(res.message);
      loadAddresses();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not update default address.");
    } finally {
      setSettingDefaultId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingTarget) return;
    setDeleting(true);
    try {
      const res = await deleteCustomerAddress(deletingTarget.id);
      toast.success(res.message);
      setDeletingTarget(null);
      loadAddresses();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not delete address.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="bg-oat py-10 sm:py-14">
      <Container size="lg">
        <CustomerAccountHeader addressCount={addresses.length} />

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-ink">
              Saved Delivery Addresses
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Add multiple locations for home, workplace, or family deliveries and pick your
              default.
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={openAddModal}
          >
            Add New Address
          </Button>
        </div>

        {loading ? (
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            <Skeleton className="h-48 rounded-2xl" />
            <Skeleton className="h-48 rounded-2xl" />
          </div>
        ) : error ? (
          <div className="mt-6">
            <ErrorState message={error} onRetry={loadAddresses} />
          </div>
        ) : addresses.length === 0 ? (
          <div className="mt-8">
            <EmptyState
              icon={<MapPin className="h-7 w-7" aria-hidden="true" />}
              title="No Delivery Addresses Saved"
              description="Save your first delivery address with building, landmark, and pincode details for faster future orders."
              action={
                <Button
                  type="button"
                  variant="primary"
                  leftIcon={<Plus className="h-4 w-4" />}
                  onClick={openAddModal}
                >
                  Add Delivery Address
                </Button>
              }
            />
          </div>
        ) : (
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            {addresses.map((addr) => (
              <article
                key={addr.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-sm transition ${
                  addr.isDefault ? "border-forest ring-1 ring-forest/20" : "border-forest/15"
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-oat-warm">
                        {renderLabelIcon(addr.label)}
                      </span>
                      <span className="font-display text-lg font-semibold text-ink">
                        {addr.label}
                      </span>
                    </div>

                    {addr.isDefault ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-forest px-2.5 py-1 text-xs font-semibold text-oat">
                        <Star className="h-3 w-3" aria-hidden="true" />
                        Default Address
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={settingDefaultId === addr.id}
                        onClick={() => handleSetDefault(addr.id)}
                        className="inline-flex items-center gap-1 rounded-full border border-forest/25 bg-oat px-3 py-1 text-xs font-semibold text-forest transition hover:bg-forest hover:text-oat disabled:opacity-50"
                      >
                        <Check className="h-3 w-3" aria-hidden="true" />
                        {settingDefaultId === addr.id ? "Updating..." : "Set as Default"}
                      </button>
                    )}
                  </div>

                  <p className="mt-3 text-sm font-semibold text-ink">{addr.recipientName}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                    <Phone className="h-3.5 w-3.5 text-terracotta" aria-hidden="true" />
                    {addr.contactPhone}
                  </p>

                  <p className="mt-2.5 text-sm leading-relaxed text-ink-muted">
                    {addr.addressLine1}
                    {addr.addressLine2 ? `, ${addr.addressLine2}` : ""}
                    {addr.landmark ? (
                      <>
                        <br />
                        <span className="text-xs text-ink-muted">Landmark: {addr.landmark}</span>
                      </>
                    ) : null}
                    <br />
                    <span className="font-medium text-ink">
                      {addr.city}, {addr.state} – {addr.pincode}
                    </span>
                  </p>

                  {addr.deliveryNotes && (
                    <p className="mt-2 rounded-lg bg-oat/70 px-3 py-1.5 text-xs text-ink-muted">
                      Note: {addr.deliveryNotes}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-end gap-2 border-t border-forest/10 pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    leftIcon={<Edit2 className="h-3.5 w-3.5" />}
                    onClick={() => openEditModal(addr)}
                  >
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-red-700 hover:bg-red-50 hover:text-red-800"
                    leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                    onClick={() => setDeletingTarget(addr)}
                  >
                    Delete
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </Container>

      {/* Add / Edit Address Modal */}
      <Modal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editingAddress ? `Edit "${editingAddress.label}" Address` : "Add Delivery Address"}
        description="Provide complete flat, street, and pincode details for smooth doorstep delivery."
        size="lg"
      >
        <form onSubmit={handleSubmitAddress} noValidate className="space-y-4">
          <div>
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink">
              Address Label
            </span>
            <div className="mb-2 flex flex-wrap gap-2">
              {LABEL_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, label: preset }))}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    form.label.trim().toLowerCase() === preset.toLowerCase()
                      ? "bg-forest text-oat"
                      : "border border-forest/20 bg-oat text-ink-muted hover:text-forest"
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <Input
              aria-label="Custom Address Label"
              required
              placeholder="e.g. Home, Work, Parents"
              value={form.label}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, label: e.target.value }));
                if (formErrors.label) setFormErrors((prev) => ({ ...prev, label: undefined }));
              }}
              error={formErrors.label}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Recipient Name"
              required
              placeholder="Priya Nair"
              value={form.recipientName}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, recipientName: e.target.value }));
                if (formErrors.recipientName) {
                  setFormErrors((prev) => ({ ...prev, recipientName: undefined }));
                }
              }}
              error={formErrors.recipientName}
            />
            <Input
              label="Contact Mobile Number"
              type="tel"
              required
              placeholder="9876543210"
              value={form.contactPhone}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, contactPhone: e.target.value }));
                if (formErrors.contactPhone) {
                  setFormErrors((prev) => ({ ...prev, contactPhone: undefined }));
                }
              }}
              error={formErrors.contactPhone}
            />
          </div>

          <Input
            label="Flat / House No., Building & Street"
            required
            placeholder="Flat 302, Greenleaf Residency, 12th Main Road"
            value={form.addressLine1}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, addressLine1: e.target.value }));
              if (formErrors.addressLine1) {
                setFormErrors((prev) => ({ ...prev, addressLine1: undefined }));
              }
            }}
            error={formErrors.addressLine1}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Area / Sector / Colony (Optional)"
              placeholder="HAL 2nd Stage, Indiranagar"
              value={form.addressLine2}
              onChange={(e) => setForm((prev) => ({ ...prev, addressLine2: e.target.value }))}
            />
            <Input
              label="Landmark (Optional)"
              placeholder="Opposite BDA Complex"
              value={form.landmark}
              onChange={(e) => setForm((prev) => ({ ...prev, landmark: e.target.value }))}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="City"
              required
              value={form.city}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, city: e.target.value }));
                if (formErrors.city) setFormErrors((prev) => ({ ...prev, city: undefined }));
              }}
              error={formErrors.city}
            />
            <Input
              label="State"
              required
              value={form.state}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, state: e.target.value }));
                if (formErrors.state) setFormErrors((prev) => ({ ...prev, state: undefined }));
              }}
              error={formErrors.state}
            />
            <Input
              label="Pincode"
              required
              maxLength={6}
              placeholder="560038"
              value={form.pincode}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, pincode: e.target.value }));
                if (formErrors.pincode) setFormErrors((prev) => ({ ...prev, pincode: undefined }));
              }}
              error={formErrors.pincode}
            />
          </div>

          <Textarea
            label="Delivery Instructions (Optional)"
            rows={2}
            maxLength={200}
            placeholder="Leave with security guard if unavailable"
            value={form.deliveryNotes}
            onChange={(e) => setForm((prev) => ({ ...prev, deliveryNotes: e.target.value }))}
          />

          <label className="flex items-center gap-2.5 rounded-xl border border-forest/15 bg-oat/50 px-3.5 py-2.5 text-sm text-ink">
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={(e) => setForm((prev) => ({ ...prev, isDefault: e.target.checked }))}
              className="h-4 w-4 rounded border-forest/30 text-forest focus:ring-forest"
            />
            <span>Make this my default delivery address</span>
          </label>

          <div className="flex justify-end gap-3 border-t border-forest/10 pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {editingAddress ? "Save Address Changes" : "Save Address"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deletingTarget)}
        onClose={() => !deleting && setDeletingTarget(null)}
        onConfirm={handleConfirmDelete}
        tone="danger"
        loading={deleting}
        title="Delete Delivery Address?"
        description={
          deletingTarget
            ? `Are you sure you want to remove "${deletingTarget.label}" (${deletingTarget.addressLine1})?`
            : ""
        }
        confirmLabel="Delete Address"
      />
    </div>
  );
}
