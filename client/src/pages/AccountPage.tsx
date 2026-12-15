import {
  ArrowRight,
  Award,
  Bell,
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  Heart,
  KeyRound,
  LogOut,
  Mail,
  MapPin,
  Package,
  Phone,
  ShieldAlert,
  Star,
  User as UserIcon,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import CustomerAccountHeader from "../components/CustomerAccountHeader";
import { Button, Container, ErrorState, Input, Select, Skeleton, Textarea } from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { useFavorites } from "../hooks/useFavorites";
import { useToast } from "../hooks/useToast";
import {
  changePassword,
  fetchCustomerAddresses,
  fetchCustomerProfile,
  updateCustomerProfile,
} from "../lib/authApi";
import type { CustomerAddress, CustomerProfile, DietPreference } from "../types/auth";

function normalizePhoneInput(raw: string): string {
  const cleaned = raw.replace(/[\s\-()]/g, "");
  if (cleaned.startsWith("+91") && cleaned.length === 13) return cleaned.slice(3);
  if (cleaned.startsWith("91") && cleaned.length === 12) return cleaned.slice(2);
  return cleaned;
}

export default function AccountPage() {
  const { user, refreshAuth, logout, logoutAll } = useAuth();
  const { totalCount: favoritesCount } = useFavorites();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const sectionParam = searchParams.get("section");
  const isMobileSettingsView = sectionParam === "settings" || sectionParam === "security";

  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [dietPreference, setDietPreference] = useState<string>("");
  const [deliveryInstructions, setDeliveryInstructions] = useState("");
  const [whatsappOptIn, setWhatsappOptIn] = useState(true);
  const [profileFormError, setProfileFormError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [changingPassword, setChangingPassword] = useState(false);

  const loadAccount = useCallback(() => {
    setLoadingProfile(true);
    setProfileError(null);

    Promise.all([fetchCustomerProfile(), fetchCustomerAddresses()])
      .then(([profileRes, addressRes]) => {
        const p = profileRes.profile;
        setProfile(p);
        setFullName(p.fullName);
        setEmail(p.email);
        setPhone(p.phone ?? "");
        setDietPreference(p.dietPreference ?? "");
        setDeliveryInstructions(p.deliveryInstructions ?? "");
        setWhatsappOptIn(p.whatsappOptIn);
        setAddresses(addressRes.addresses);
      })
      .catch((err: unknown) => {
        setProfileError(err instanceof Error ? err.message : "Failed to load account profile.");
      })
      .finally(() => setLoadingProfile(false));
  }, []);

  useEffect(() => {
    loadAccount();
  }, [loadAccount]);

  const handleSaveProfile = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setProfileFormError(null);

    const trimmedName = fullName.trim();
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhone = normalizePhoneInput(phone);

    if (trimmedName.length < 2) {
      setProfileFormError("Full name must be at least 2 characters.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setProfileFormError("Please enter a valid email address.");
      return;
    }
    if (phone.trim() && !/^[6-9]\d{9}$/.test(normalizedPhone)) {
      setProfileFormError("Please enter a valid 10-digit Indian mobile number.");
      return;
    }

    setSavingProfile(true);
    try {
      const res = await updateCustomerProfile({
        fullName: trimmedName,
        email: normalizedEmail,
        ...(normalizedPhone ? { phone: normalizedPhone } : {}),
        dietPreference: dietPreference ? (dietPreference as DietPreference) : null,
        deliveryInstructions: deliveryInstructions.trim() || null,
        whatsappOptIn,
      });
      setProfile(res.profile);
      setFullName(res.profile.fullName);
      setEmail(res.profile.email);
      setPhone(res.profile.phone ?? "");
      await refreshAuth();
      toast.success(res.message);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not update profile.";
      setProfileFormError(msg);
      toast.error(msg);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPasswordError(null);

    if (!currentPassword) {
      setPasswordError("Please enter your current password.");
      return;
    }
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setPasswordError("New password must be 8+ characters and include letters and numbers.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError("New password confirmation does not match.");
      return;
    }

    setChangingPassword(true);
    try {
      const res = await changePassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      toast.success(res.message);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not change password.";
      setPasswordError(msg);
      toast.error(msg);
    } finally {
      setChangingPassword(false);
    }
  };

  const defaultAddress = addresses.find((a) => a.isDefault) ?? addresses[0] ?? null;

  useEffect(() => {
    if (sectionParam === "security") {
      const el = document.getElementById("password-security");
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [sectionParam, loadingProfile]);

  const initials = (user?.fullName ?? fullName ?? "C")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  const handleMobileLogout = async () => {
    await logout();
    toast.success("You have been signed out.");
    navigate("/", { replace: true });
  };

  const handleMobileLogoutAll = async () => {
    await logoutAll();
    toast.success("Signed out from all active devices.");
    navigate("/login", { replace: true });
  };

  return (
    <div className="bg-oat py-6 sm:py-14">
      <Container size="lg">
        <CustomerAccountHeader
          addressCount={addresses.length}
          hideMobileHeader={!isMobileSettingsView}
        />

        {/* Mobile Zomato-Style Profile Hub */}
        {!isMobileSettingsView && (
          <div className="space-y-4 sm:hidden">
            {/* Profile Hero Card */}
            <section className="rounded-2xl border border-forest/15 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-3.5">
                <div
                  aria-hidden="true"
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-forest font-display text-lg font-bold text-oat"
                >
                  {initials || "C"}
                </div>
                <div className="min-w-0 flex-1">
                  <h1 className="truncate font-display text-xl font-bold text-ink">
                    {user?.fullName ?? (fullName || "Customer Account")}
                  </h1>
                  <p className="truncate text-xs text-ink-muted">{user?.email ?? email}</p>
                  {(user?.phone || phone) && (
                    <p className="mt-0.5 text-xs font-medium text-forest">
                      +91 {user?.phone ?? phone}
                    </p>
                  )}
                </div>
                <Link
                  to="/account?section=settings"
                  className="shrink-0 rounded-full border border-forest/20 bg-oat px-3 py-1.5 text-xs font-bold text-forest transition active:scale-95"
                >
                  Edit
                </Link>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <Link
                  to="/orders"
                  className="flex items-center gap-2.5 rounded-xl border border-forest/10 bg-oat/55 p-3 transition active:scale-[0.98]"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-forest/10 text-forest">
                    <Package className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-ink">My Orders</p>
                    <p className="truncate text-[11px] text-ink-muted">Track &amp; reorder</p>
                  </div>
                </Link>

                <Link
                  to="/account/favorites"
                  className="flex items-center gap-2.5 rounded-xl border border-forest/10 bg-oat/55 p-3 transition active:scale-[0.98]"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-terracotta/15 text-terracotta">
                    <Heart className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-ink">
                      <span>Favourites</span>
                      {favoritesCount > 0 && (
                        <span className="rounded-full bg-terracotta px-1.5 py-0.5 text-[10px] leading-none text-white">
                          {favoritesCount}
                        </span>
                      )}
                    </p>
                    <p className="truncate text-[11px] text-ink-muted">Saved items</p>
                  </div>
                </Link>
              </div>
            </section>

            {/* Food Orders & Addresses */}
            <section className="overflow-hidden rounded-2xl border border-forest/15 bg-white shadow-sm">
              <div className="border-b border-forest/10 bg-oat/40 px-4 py-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  Orders &amp; Saved
                </p>
              </div>
              <div className="divide-y divide-forest/10">
                <Link
                  to="/orders"
                  className="flex items-center justify-between gap-3 px-4 py-3.5 transition active:bg-oat/60"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-forest/10 text-forest">
                      <Package className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-ink">Your Orders</span>
                      <span className="block text-xs text-ink-muted">
                        Live status, history &amp; invoices
                      </span>
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                </Link>

                <Link
                  to="/account/favorites"
                  className="flex items-center justify-between gap-3 px-4 py-3.5 transition active:bg-oat/60"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-terracotta/15 text-terracotta">
                      <Heart className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-ink">Favourites</span>
                      <span className="block text-xs text-ink-muted">
                        Quickly reorder your go-to dishes
                      </span>
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    {favoritesCount > 0 && (
                      <span className="rounded-full bg-terracotta/15 px-2 py-0.5 text-xs font-bold text-terracotta">
                        {favoritesCount}
                      </span>
                    )}
                    <ChevronRight className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                  </span>
                </Link>

                <Link
                  to="/account/addresses"
                  className="flex items-center justify-between gap-3 px-4 py-3.5 transition active:bg-oat/60"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-forest/10 text-forest">
                      <MapPin className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-ink">
                        Delivery Addresses
                      </span>
                      <span className="block text-xs text-ink-muted">
                        Home, office &amp; saved locations
                      </span>
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="rounded-full bg-oat px-2 py-0.5 text-xs font-bold text-forest">
                      {addresses.length}
                    </span>
                    <ChevronRight className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                  </span>
                </Link>
              </div>
            </section>

            {/* Rewards & Alerts */}
            <section className="overflow-hidden rounded-2xl border border-forest/15 bg-white shadow-sm">
              <div className="border-b border-forest/10 bg-oat/40 px-4 py-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  Rewards &amp; Updates
                </p>
              </div>
              <div className="divide-y divide-forest/10">
                <Link
                  to="/account/loyalty"
                  className="flex items-center justify-between gap-3 px-4 py-3.5 transition active:bg-oat/60"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                      <Award className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-ink">
                        Rewards &amp; Referrals
                      </span>
                      <span className="block text-xs text-ink-muted">
                        Points balance &amp; referral code
                      </span>
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                </Link>

                <Link
                  to="/account/notifications"
                  className="flex items-center justify-between gap-3 px-4 py-3.5 transition active:bg-oat/60"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-forest/10 text-forest">
                      <Bell className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-ink">Notifications</span>
                      <span className="block text-xs text-ink-muted">
                        Order alerts &amp; WhatsApp preferences
                      </span>
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                </Link>
              </div>
            </section>

            {/* Settings & Security */}
            <section className="overflow-hidden rounded-2xl border border-forest/15 bg-white shadow-sm">
              <div className="border-b border-forest/10 bg-oat/40 px-4 py-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  Account Settings
                </p>
              </div>
              <div className="divide-y divide-forest/10">
                <Link
                  to="/account?section=settings"
                  className="flex items-center justify-between gap-3 px-4 py-3.5 transition active:bg-oat/60"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-forest/10 text-forest">
                      <UserIcon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-ink">
                        Profile &amp; Diet Preferences
                      </span>
                      <span className="block text-xs text-ink-muted">
                        Name, phone, kitchen notes &amp; WhatsApp
                      </span>
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                </Link>

                <Link
                  to="/account?section=security"
                  className="flex items-center justify-between gap-3 px-4 py-3.5 transition active:bg-oat/60"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-forest/10 text-forest">
                      <KeyRound className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-ink">
                        Password &amp; Security
                      </span>
                      <span className="block text-xs text-ink-muted">
                        Change password &amp; active sessions
                      </span>
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                </Link>
              </div>
            </section>

            {/* Sign Out Actions */}
            <section className="overflow-hidden rounded-2xl border border-forest/15 bg-white shadow-sm">
              <div className="divide-y divide-forest/10">
                <button
                  type="button"
                  onClick={handleMobileLogout}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition active:bg-red-50"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-red-700">
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="text-sm font-semibold text-red-700">Sign Out</span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-red-400" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={handleMobileLogoutAll}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition active:bg-red-50"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-red-700">
                      <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-red-700">
                        Sign Out All Devices
                      </span>
                      <span className="block text-xs text-ink-muted">
                        Log out from all browsers &amp; phones
                      </span>
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-red-400" aria-hidden="true" />
                </button>
              </div>
            </section>
          </div>
        )}

        <div className={isMobileSettingsView ? "block" : "hidden sm:block"}>
          {loadingProfile ? (
            <div className="mt-6 grid gap-6 sm:mt-8 lg:grid-cols-2">
              <Skeleton className="h-96 rounded-3xl" />
              <Skeleton className="h-96 rounded-3xl" />
            </div>
          ) : profileError ? (
            <div className="mt-6 sm:mt-8">
              <ErrorState message={profileError} onRetry={loadAccount} />
            </div>
          ) : (
            <div className="mt-6 grid gap-8 sm:mt-8 lg:grid-cols-12">
              {/* Profile Details & Preferences Card */}
              <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm sm:p-8 lg:col-span-7">
                <h2 className="font-display text-2xl font-semibold text-ink">
                  Profile &amp; Contact Information
                </h2>
                <p className="mt-1 text-sm text-ink-muted">
                  Keep your name, email address, mobile number, and kitchen preferences up to date.
                </p>

                {profileFormError && (
                  <div
                    role="alert"
                    className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
                  >
                    {profileFormError}
                  </div>
                )}

                <form onSubmit={handleSaveProfile} noValidate className="mt-6 space-y-4">
                  <Input
                    label="Full Name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    leftAddon={<UserIcon className="h-4 w-4" aria-hidden="true" />}
                  />

                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input
                      label="Email Address"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      leftAddon={<Mail className="h-4 w-4" aria-hidden="true" />}
                    />

                    <Input
                      label="Mobile Number"
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="9876543210"
                      hint="10-digit Indian mobile number"
                      leftAddon={<Phone className="h-4 w-4" aria-hidden="true" />}
                    />
                  </div>

                  <Select
                    label="Dietary Preference"
                    value={dietPreference}
                    onChange={(e) => setDietPreference(e.target.value)}
                    options={[
                      { value: "", label: "No preference (show both Veg & Non-Veg)" },
                      { value: "VEG", label: "Pure Vegetarian (VEG)" },
                      { value: "NON_VEG", label: "Includes High-Protein Chicken / Egg" },
                    ]}
                  />

                  <Textarea
                    label="Default Kitchen / Delivery Note"
                    rows={2}
                    maxLength={250}
                    placeholder="E.g., No chili flakes, ring bell softly, contactless doorstep drop"
                    value={deliveryInstructions}
                    onChange={(e) => setDeliveryInstructions(e.target.value)}
                  />

                  <label className="flex items-center gap-2.5 rounded-xl border border-forest/15 bg-oat/50 px-3.5 py-2.5 text-sm text-ink">
                    <input
                      type="checkbox"
                      checked={whatsappOptIn}
                      onChange={(e) => setWhatsappOptIn(e.target.checked)}
                      className="h-4 w-4 rounded border-forest/30 text-forest focus:ring-forest"
                    />
                    <span>Receive fresh batch &amp; delivery updates on WhatsApp</span>
                  </label>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-ink-muted">
                    <span>
                      Member since{" "}
                      {profile?.createdAt
                        ? new Date(profile.createdAt).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })
                        : "Today"}
                    </span>
                    <Button
                      type="submit"
                      variant="primary"
                      loading={savingProfile}
                      leftIcon={<CheckCircle2 className="h-4 w-4" />}
                    >
                      Save Profile
                    </Button>
                  </div>
                </form>
              </section>

              {/* Right Column: Default Address Snapshot & Change Password */}
              <div className="space-y-6 lg:col-span-5">
                {/* Saved Delivery Address Snapshot */}
                <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <MapPin className="h-5 w-5 text-terracotta" aria-hidden="true" />
                      <h2 className="font-display text-xl font-semibold text-ink">
                        Delivery Addresses
                      </h2>
                    </div>
                    <span className="rounded-full bg-oat px-2.5 py-0.5 text-xs font-bold text-forest">
                      {addresses.length} saved
                    </span>
                  </div>

                  {defaultAddress ? (
                    <div className="mt-4 rounded-2xl border border-forest/15 bg-oat/55 p-4 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-ink">{defaultAddress.label}</span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-forest px-2.5 py-0.5 text-[11px] font-semibold text-oat">
                          <Star className="h-3 w-3" aria-hidden="true" />
                          Default
                        </span>
                      </div>
                      <p className="mt-1.5 font-medium text-ink">
                        {defaultAddress.recipientName} · {defaultAddress.contactPhone}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                        {defaultAddress.addressLine1}
                        {defaultAddress.addressLine2 ? `, ${defaultAddress.addressLine2}` : ""}
                        {defaultAddress.landmark ? ` (Near ${defaultAddress.landmark})` : ""}
                        <br />
                        {defaultAddress.city}, {defaultAddress.state} – {defaultAddress.pincode}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-3 text-sm text-ink-muted">
                      No delivery addresses saved yet. Add your home or work address for faster
                      fresh-meal delivery.
                    </p>
                  )}

                  <div className="mt-4">
                    <Link to="/account/addresses">
                      <Button
                        variant="outline"
                        size="sm"
                        fullWidth
                        rightIcon={<ArrowRight className="h-4 w-4" />}
                      >
                        {defaultAddress ? "Manage Delivery Addresses" : "Add Delivery Address"}
                      </Button>
                    </Link>
                  </div>
                </section>

                {/* Change Password Card */}
                <section
                  id="password-security"
                  className="scroll-mt-24 rounded-3xl border border-forest/15 bg-white p-6 shadow-sm"
                >
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-5 w-5 text-terracotta" aria-hidden="true" />
                    <h2 className="font-display text-xl font-semibold text-ink">Change Password</h2>
                  </div>
                  <p className="mt-1 text-xs text-ink-muted">
                    Updating your password keeps this browser active and signs out other sessions.
                  </p>

                  {passwordError && (
                    <div
                      role="alert"
                      className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
                    >
                      {passwordError}
                    </div>
                  )}

                  <form onSubmit={handleChangePassword} noValidate className="mt-5 space-y-3.5">
                    <Input
                      label="Current Password"
                      type={showPasswords ? "text" : "password"}
                      autoComplete="current-password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      rightAddon={
                        <button
                          type="button"
                          onClick={() => setShowPasswords((prev) => !prev)}
                          aria-label={showPasswords ? "Hide passwords" : "Show passwords"}
                          className="text-ink-muted hover:text-forest"
                        >
                          {showPasswords ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      }
                    />

                    <Input
                      label="New Password"
                      type={showPasswords ? "text" : "password"}
                      autoComplete="new-password"
                      required
                      placeholder="8+ chars with letters & numbers"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />

                    <Input
                      label="Confirm New Password"
                      type={showPasswords ? "text" : "password"}
                      autoComplete="new-password"
                      required
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                    />

                    <div className="flex justify-end pt-1">
                      <Button
                        type="submit"
                        variant="secondary"
                        size="sm"
                        loading={changingPassword}
                      >
                        Update Password
                      </Button>
                    </div>
                  </form>
                </section>
              </div>
            </div>
          )}
        </div>
      </Container>
    </div>
  );
}
