import {
  AlertTriangle,
  Clock,
  Eye,
  Globe,
  Image as ImageIcon,
  Megaphone,
  MessageCircle,
  Plus,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import AdminHeader from "../../components/AdminHeader";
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
import { useWebsiteSettings } from "../../hooks/useWebsiteSettings";
import {
  createPromoBanner,
  deletePromoBanner,
  fetchAdminWebsiteSettings,
  toggleWebsiteClosure,
  updateAdminWebsiteSettings,
  updatePromoBanner,
  uploadBrandingAsset,
} from "../../lib/websiteSettingsApi";
import type {
  AdminOfferBannerRecord,
  AdminWebsiteSettingsResponse,
  AnnouncementType,
  UpdateWebsiteSettingsPayload,
} from "../../types/websiteSettings";

const DAYS_OF_WEEK = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const;

type SettingsTab = "BRANDING" | "CONTACT_HOURS" | "ANNOUNCEMENT" | "BANNERS";

export default function AdminWebsiteSettingsPage() {
  const { toast } = useToast();
  const { refreshSettings } = useWebsiteSettings();

  const [data, setData] = useState<AdminWebsiteSettingsResponse | null>(null);
  const [form, setForm] = useState<UpdateWebsiteSettingsPayload | null>(null);
  const [banners, setBanners] = useState<AdminOfferBannerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [togglingClosure, setTogglingClosure] = useState(false);
  const [activeTab, setActiveTab] = useState<SettingsTab>("BRANDING");
  const [uploadingTarget, setUploadingTarget] = useState<"LOGO" | "FAVICON" | "BANNER" | null>(
    null
  );

  // Banner Modal State
  const [bannerModalOpen, setBannerModalOpen] = useState(false);
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [savingBanner, setSavingBanner] = useState(false);
  const [bannerForm, setBannerForm] = useState({
    code: "",
    title: "",
    subtitle: "",
    discountLabel: "",
    ctaLabel: "",
    ctaUrl: "",
    imageUrl: "",
    isActive: true,
    sortOrder: 0,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminWebsiteSettings();
      setData(res);
      setBanners(res.banners);
      const s = res.settings;
      setForm({
        cafeName: s.cafeName,
        brandSubtitle: s.brandSubtitle,
        tagline: s.tagline,
        logoUrl: s.logoUrl,
        faviconUrl: s.faviconUrl,
        heroBadgeText: s.heroBadgeText,
        heroHeadline: s.heroHeadline,
        heroSubheadline: s.heroSubheadline,
        contactPhone: s.contactPhone,
        contactEmail: s.contactEmail,
        contactAddress: s.contactAddress,
        whatsappNumber: s.whatsappNumber,
        instagramUrl: s.socialLinks.instagramUrl,
        facebookUrl: s.socialLinks.facebookUrl,
        youtubeUrl: s.socialLinks.youtubeUrl,
        operatingDays: s.operatingDays,
        operatingHours: s.operatingHours,
        isDeliveryEnabled: s.isDeliveryEnabled,
        isPickupEnabled: s.isPickupEnabled,
        estimatedDeliveryMins: s.estimatedDeliveryMins,
        isAcceptingOrders: s.isAcceptingOrders,
        closureReason: s.closureReason,
        announcementEnabled: s.announcement.enabled,
        announcementType: s.announcement.type,
        announcementText: s.announcement.text,
        announcementLinkLabel: s.announcement.linkLabel,
        announcementLinkUrl: s.announcement.linkUrl,
        internalAdminNotes: s.internalAdminNotes,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not load website settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveSettings = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const res = await updateAdminWebsiteSettings(form);
      toast.success(res.message);
      setBanners(res.banners);
      await refreshSettings();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not save website settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleQuickClosureToggle = async () => {
    if (!form) return;
    const nextAccepting = !form.isAcceptingOrders;
    const nextReason = nextAccepting
      ? null
      : form.closureReason?.trim() ||
        "Kitchen temporarily closed for urgent maintenance. Back soon!";

    setTogglingClosure(true);
    try {
      const res = await toggleWebsiteClosure({
        isAcceptingOrders: nextAccepting,
        closureReason: nextReason,
      });
      setForm({
        ...form,
        isAcceptingOrders: res.isAcceptingOrders,
        closureReason: res.closureReason,
      });
      toast.success(res.message);
      await refreshSettings();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to toggle closure mode.");
    } finally {
      setTogglingClosure(false);
    }
  };

  const handleFileUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    target: "LOGO" | "FAVICON" | "BANNER"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingTarget(target);
    try {
      const dataUri = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Could not read file."));
        reader.readAsDataURL(file);
      });
      const res = await uploadBrandingAsset(dataUri);
      if (target === "LOGO" && form) {
        setForm({ ...form, logoUrl: res.imageUrl });
      } else if (target === "FAVICON" && form) {
        setForm({ ...form, faviconUrl: res.imageUrl });
      } else if (target === "BANNER") {
        setBannerForm((prev) => ({ ...prev, imageUrl: res.imageUrl }));
      }
      toast.success(res.message);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setUploadingTarget(null);
      e.target.value = "";
    }
  };

  const toggleDay = (day: string) => {
    if (!form) return;
    const exists = form.operatingDays.includes(day);
    const updated = exists
      ? form.operatingDays.filter((d) => d !== day)
      : [...form.operatingDays, day];
    setForm({ ...form, operatingDays: updated });
  };

  const openCreateBanner = () => {
    setEditingBannerId(null);
    setBannerForm({
      code: "",
      title: "",
      subtitle: "",
      discountLabel: "",
      ctaLabel: "Order Now",
      ctaUrl: "/menu",
      imageUrl: "",
      isActive: true,
      sortOrder: banners.length,
    });
    setBannerModalOpen(true);
  };

  const openEditBanner = (b: AdminOfferBannerRecord) => {
    setEditingBannerId(b.id);
    setBannerForm({
      code: b.code,
      title: b.title,
      subtitle: b.subtitle,
      discountLabel: b.discountLabel,
      ctaLabel: b.ctaLabel ?? "",
      ctaUrl: b.ctaUrl ?? "",
      imageUrl: b.imageUrl ?? "",
      isActive: b.isActive,
      sortOrder: b.sortOrder,
    });
    setBannerModalOpen(true);
  };

  const handleSaveBanner = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSavingBanner(true);
    try {
      const payload = {
        code: bannerForm.code.trim().toUpperCase(),
        title: bannerForm.title.trim(),
        subtitle: bannerForm.subtitle.trim(),
        discountLabel: bannerForm.discountLabel.trim(),
        ctaLabel: bannerForm.ctaLabel.trim() || null,
        ctaUrl: bannerForm.ctaUrl.trim() || null,
        imageUrl: bannerForm.imageUrl.trim() || null,
        isActive: bannerForm.isActive,
        sortOrder: Number(bannerForm.sortOrder) || 0,
      };
      if (editingBannerId) {
        const res = await updatePromoBanner(editingBannerId, payload);
        toast.success(res.message);
      } else {
        const res = await createPromoBanner(payload);
        toast.success(res.message);
      }
      setBannerModalOpen(false);
      await loadData();
      await refreshSettings();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not save promotional banner.");
    } finally {
      setSavingBanner(false);
    }
  };

  const handleToggleBannerActive = async (banner: AdminOfferBannerRecord) => {
    try {
      const res = await updatePromoBanner(banner.id, { isActive: !banner.isActive });
      toast.success(res.message);
      await loadData();
      await refreshSettings();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to toggle banner status.");
    }
  };

  const handleDeleteBanner = async (banner: AdminOfferBannerRecord) => {
    try {
      const res = await deletePromoBanner(banner.id);
      toast.success(res.message);
      await loadData();
      await refreshSettings();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to delete banner.");
    }
  };

  return (
    <div className="bg-oat py-10 sm:py-14">
      <Container size="xl">
        <AdminHeader />

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 font-display text-2xl font-bold text-ink">
              <Globe className="h-6 w-6 text-terracotta" aria-hidden="true" />
              Website &amp; Branding Settings
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Control cafe identity, logo &amp; favicon, contact &amp; WhatsApp links, operating
              hours, homepage promo banners, and emergency closure notices.
            </p>
          </div>
          {form && (
            <Button
              type="button"
              variant={form.isAcceptingOrders ? "outline" : "primary"}
              size="sm"
              loading={togglingClosure}
              leftIcon={<ShieldAlert className="h-4 w-4" />}
              onClick={() => void handleQuickClosureToggle()}
            >
              {form.isAcceptingOrders ? "Pause Website Ordering" : "Reopen Ordering"}
            </Button>
          )}
        </div>

        {loading && (
          <div className="mt-8 space-y-4">
            <Skeleton className="h-24 rounded-2xl" />
            <Skeleton className="h-96 rounded-3xl" />
          </div>
        )}

        {!loading && error && (
          <div className="mt-8">
            <ErrorState message={error} onRetry={() => void loadData()} />
          </div>
        )}

        {!loading && !error && data && form && (
          <div className="mt-8 space-y-6">
            {/* Temporary Closure Warning Callout */}
            {!form.isAcceptingOrders && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-900">
                <div className="flex items-center gap-2.5">
                  <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
                  <div>
                    <p className="font-bold">Website Ordering is Currently Temporarily Closed</p>
                    <p className="text-xs text-red-800">{form.closureReason}</p>
                  </div>
                </div>
                <Button size="sm" onClick={() => void handleQuickClosureToggle()}>
                  Reopen Now
                </Button>
              </div>
            )}

            {/* Section Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-forest/10 pb-3">
              {[
                { key: "BRANDING" as const, label: "Branding, Logo & Hero", icon: ImageIcon },
                {
                  key: "CONTACT_HOURS" as const,
                  label: "Contact, Hours, Delivery & Closure",
                  icon: Clock,
                },
                {
                  key: "ANNOUNCEMENT" as const,
                  label: "Customer Announcements",
                  icon: Megaphone,
                },
                {
                  key: "BANNERS" as const,
                  label: `Homepage Promo Banners (${banners.length})`,
                  icon: Sparkles,
                },
              ].map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setActiveTab(t.key)}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                      active
                        ? "bg-forest text-oat shadow-sm"
                        : "border border-forest/15 bg-white text-ink-muted hover:text-forest"
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            {activeTab !== "BANNERS" ? (
              <form
                onSubmit={handleSaveSettings}
                className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm sm:p-8"
              >
                {activeTab === "BRANDING" && (
                  <div className="space-y-6">
                    <div className="grid gap-5 md:grid-cols-2">
                      <Input
                        label="Cafe Name"
                        required
                        value={form.cafeName}
                        onChange={(e) => setForm({ ...form, cafeName: e.target.value })}
                      />
                      <Input
                        label="Brand Subtitle (Header Badge)"
                        required
                        value={form.brandSubtitle}
                        onChange={(e) => setForm({ ...form, brandSubtitle: e.target.value })}
                      />
                      <div className="md:col-span-2">
                        <Input
                          label="Footer Brand Tagline"
                          required
                          value={form.tagline}
                          onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                        />
                      </div>
                    </div>

                    {/* Logo & Favicon URL + Upload */}
                    <div className="grid gap-5 rounded-2xl border border-forest/15 bg-oat/50 p-5 md:grid-cols-2">
                      <div className="space-y-2.5">
                        <Input
                          label="Logo Image URL (Optional)"
                          placeholder="https://res.cloudinary.com/.../logo.png"
                          value={form.logoUrl ?? ""}
                          onChange={(e) => setForm({ ...form, logoUrl: e.target.value || null })}
                        />
                        <div className="flex flex-wrap items-center gap-3">
                          {form.logoUrl && (
                            <img
                              src={form.logoUrl}
                              alt="Logo preview"
                              className="h-10 w-10 rounded-lg border border-forest/15 bg-white object-cover"
                            />
                          )}
                          {data.uploadConfig.cloudinaryConfigured && (
                            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-forest/20 bg-white px-3 py-1.5 text-xs font-semibold text-forest hover:bg-forest hover:text-oat">
                              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                              {uploadingTarget === "LOGO" ? "Uploading..." : "Upload Logo"}
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) => void handleFileUpload(e, "LOGO")}
                              />
                            </label>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        <Input
                          label="Favicon Image URL (Optional)"
                          placeholder="https://res.cloudinary.com/.../favicon.png"
                          value={form.faviconUrl ?? ""}
                          onChange={(e) => setForm({ ...form, faviconUrl: e.target.value || null })}
                        />
                        <div className="flex flex-wrap items-center gap-3">
                          {form.faviconUrl && (
                            <img
                              src={form.faviconUrl}
                              alt="Favicon preview"
                              className="h-8 w-8 rounded border border-forest/15 bg-white object-cover"
                            />
                          )}
                          {data.uploadConfig.cloudinaryConfigured && (
                            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-forest/20 bg-white px-3 py-1.5 text-xs font-semibold text-forest hover:bg-forest hover:text-oat">
                              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                              {uploadingTarget === "FAVICON" ? "Uploading..." : "Upload Favicon"}
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) => void handleFileUpload(e, "FAVICON")}
                              />
                            </label>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <h3 className="font-display text-lg font-bold text-ink">
                        Homepage Hero Copy
                      </h3>
                      <Input
                        label="Hero Eyebrow Badge"
                        required
                        value={form.heroBadgeText}
                        onChange={(e) => setForm({ ...form, heroBadgeText: e.target.value })}
                      />
                      <Input
                        label="Hero Headline"
                        required
                        value={form.heroHeadline}
                        onChange={(e) => setForm({ ...form, heroHeadline: e.target.value })}
                      />
                      <Textarea
                        label="Hero Description"
                        required
                        rows={3}
                        value={form.heroSubheadline}
                        onChange={(e) => setForm({ ...form, heroSubheadline: e.target.value })}
                      />
                    </div>
                  </div>
                )}

                {activeTab === "CONTACT_HOURS" && (
                  <div className="space-y-6">
                    <div className="grid gap-5 md:grid-cols-2">
                      <Input
                        label="Customer Support Phone"
                        required
                        value={form.contactPhone}
                        onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                      />
                      <Input
                        label="Customer Contact Email"
                        type="email"
                        required
                        value={form.contactEmail}
                        onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                      />
                      <div className="md:col-span-2">
                        <Input
                          label="Public Business / Kitchen Address"
                          required
                          value={form.contactAddress}
                          onChange={(e) => setForm({ ...form, contactAddress: e.target.value })}
                        />
                      </div>
                      <Input
                        label="WhatsApp Contact Number"
                        required
                        hint="Used across WhatsApp support buttons and order help links"
                        value={form.whatsappNumber}
                        onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
                      />
                      <div className="flex items-end pb-1">
                        <a
                          href={`https://wa.me/${form.whatsappNumber.replace(/\D/g, "") || "917972413759"}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-forest/20 bg-oat/60 px-3.5 py-2 text-xs font-bold text-forest hover:bg-forest hover:text-oat"
                        >
                          <MessageCircle className="h-4 w-4" aria-hidden="true" />
                          Test WhatsApp Link
                        </a>
                      </div>
                    </div>

                    <div className="grid gap-5 border-t border-forest/10 pt-5 md:grid-cols-3">
                      <Input
                        label="Instagram URL (Optional)"
                        placeholder="https://instagram.com/akshavcafe"
                        value={form.instagramUrl ?? ""}
                        onChange={(e) => setForm({ ...form, instagramUrl: e.target.value || null })}
                      />
                      <Input
                        label="Facebook URL (Optional)"
                        placeholder="https://facebook.com/akshavcafe"
                        value={form.facebookUrl ?? ""}
                        onChange={(e) => setForm({ ...form, facebookUrl: e.target.value || null })}
                      />
                      <Input
                        label="YouTube URL (Optional)"
                        placeholder="https://youtube.com/@akshavcafe"
                        value={form.youtubeUrl ?? ""}
                        onChange={(e) => setForm({ ...form, youtubeUrl: e.target.value || null })}
                      />
                    </div>

                    <div className="space-y-4 border-t border-forest/10 pt-5">
                      <h3 className="font-display text-lg font-bold text-ink">
                        Operating Hours &amp; Delivery Availability
                      </h3>
                      <div>
                        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-muted">
                          Kitchen Operating Days
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {DAYS_OF_WEEK.map((day) => {
                            const active = form.operatingDays.includes(day);
                            return (
                              <button
                                key={day}
                                type="button"
                                onClick={() => toggleDay(day)}
                                className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                                  active
                                    ? "border-forest bg-forest text-oat"
                                    : "border-forest/15 bg-white text-ink-muted"
                                }`}
                              >
                                {day}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid gap-5 md:grid-cols-2">
                        <Input
                          label="Display Operating Hours"
                          required
                          value={form.operatingHours}
                          onChange={(e) => setForm({ ...form, operatingHours: e.target.value })}
                        />
                        <Input
                          label="Estimated Delivery Window"
                          required
                          value={form.estimatedDeliveryMins}
                          onChange={(e) =>
                            setForm({ ...form, estimatedDeliveryMins: e.target.value })
                          }
                        />
                      </div>

                      <div className="grid gap-4 md:grid-cols-3">
                        <label className="flex items-center justify-between rounded-2xl border border-forest/15 bg-oat/50 px-4 py-3 text-sm font-semibold text-ink">
                          <span>Home Delivery Enabled</span>
                          <input
                            type="checkbox"
                            checked={form.isDeliveryEnabled}
                            onChange={(e) =>
                              setForm({ ...form, isDeliveryEnabled: e.target.checked })
                            }
                            className="h-4 w-4 accent-forest"
                          />
                        </label>
                        <label className="flex items-center justify-between rounded-2xl border border-forest/15 bg-oat/50 px-4 py-3 text-sm font-semibold text-ink">
                          <span>Self-Pickup Enabled</span>
                          <input
                            type="checkbox"
                            checked={form.isPickupEnabled}
                            onChange={(e) =>
                              setForm({ ...form, isPickupEnabled: e.target.checked })
                            }
                            className="h-4 w-4 accent-forest"
                          />
                        </label>
                        <label className="flex items-center justify-between rounded-2xl border border-terracotta/30 bg-terracotta/5 px-4 py-3 text-sm font-semibold text-ink">
                          <span>Accepting Online Orders</span>
                          <input
                            type="checkbox"
                            checked={form.isAcceptingOrders}
                            onChange={(e) =>
                              setForm({ ...form, isAcceptingOrders: e.target.checked })
                            }
                            className="h-4 w-4 accent-terracotta"
                          />
                        </label>
                      </div>

                      {!form.isAcceptingOrders && (
                        <Input
                          label="Customer Closure Notice"
                          required
                          placeholder="e.g. Closed today for deep cleaning — reopening tomorrow at 7:30 AM."
                          value={form.closureReason ?? ""}
                          onChange={(e) => setForm({ ...form, closureReason: e.target.value })}
                        />
                      )}

                      <Textarea
                        label="Internal Admin Notes (Private — never exposed to customers)"
                        rows={2}
                        placeholder="Owner handover notes or temporary provider reminders..."
                        value={form.internalAdminNotes ?? ""}
                        onChange={(e) =>
                          setForm({ ...form, internalAdminNotes: e.target.value || null })
                        }
                      />
                    </div>
                  </div>
                )}

                {activeTab === "ANNOUNCEMENT" && (
                  <div className="space-y-5">
                    <label className="flex items-center justify-between rounded-2xl border border-forest/15 bg-oat/50 px-4 py-3 text-sm font-semibold text-ink">
                      <span>Show Top Customer Announcement Banner Across Storefront</span>
                      <input
                        type="checkbox"
                        checked={form.announcementEnabled}
                        onChange={(e) =>
                          setForm({ ...form, announcementEnabled: e.target.checked })
                        }
                        className="h-4 w-4 accent-forest"
                      />
                    </label>

                    <div className="grid gap-5 md:grid-cols-3">
                      <div>
                        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted">
                          Banner Style
                        </label>
                        <select
                          value={form.announcementType}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              announcementType: e.target.value as AnnouncementType,
                            })
                          }
                          className="w-full rounded-xl border border-forest/20 bg-white px-3 py-2.5 text-sm font-semibold text-ink"
                        >
                          <option value="INFO">Info (Forest Green)</option>
                          <option value="PROMO">Promo Highlight (Terracotta)</option>
                          <option value="WARNING">Notice / Delay Alert (Amber)</option>
                        </select>
                      </div>
                      <Input
                        label="CTA Link Text (Optional)"
                        placeholder="e.g. Explore Specials"
                        value={form.announcementLinkLabel ?? ""}
                        onChange={(e) =>
                          setForm({ ...form, announcementLinkLabel: e.target.value || null })
                        }
                      />
                      <Input
                        label="CTA URL (Optional)"
                        placeholder="/menu?special=true or https://..."
                        value={form.announcementLinkUrl ?? ""}
                        onChange={(e) =>
                          setForm({ ...form, announcementLinkUrl: e.target.value || null })
                        }
                      />
                    </div>

                    <Input
                      label="Announcement Banner Message"
                      placeholder="e.g. Fresh winter millet bowls are now live every morning!"
                      value={form.announcementText ?? ""}
                      onChange={(e) =>
                        setForm({ ...form, announcementText: e.target.value || null })
                      }
                    />

                    {form.announcementEnabled && form.announcementText && (
                      <div className="rounded-2xl border border-forest/15 bg-oat/40 p-4">
                        <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-muted">
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          Live Customer Preview
                        </p>
                        <div className="rounded-xl bg-forest px-4 py-2 text-center text-xs font-semibold text-oat">
                          {form.announcementText}{" "}
                          {form.announcementLinkLabel && (
                            <span className="ml-1 underline">{form.announcementLinkLabel}</span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-6 flex justify-end border-t border-forest/10 pt-5">
                  <Button type="submit" loading={saving} leftIcon={<Save className="h-4 w-4" />}>
                    Save Website Settings
                  </Button>
                </div>
              </form>
            ) : (
              /* TAB 4: Homepage Promotional Banners */
              <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-forest/10 pb-4">
                  <div>
                    <h3 className="font-display text-xl font-bold text-ink">
                      Homepage Promotional Banners
                    </h3>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      Active banners appear on the homepage storefront with one-click coupon copy
                      and optional campaign CTA.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    leftIcon={<Plus className="h-4 w-4" />}
                    onClick={openCreateBanner}
                  >
                    Add Promo Banner
                  </Button>
                </div>

                {banners.length === 0 ? (
                  <div className="mt-6">
                    <EmptyState
                      icon={<Sparkles className="h-6 w-6" />}
                      title="No promotional banners yet"
                      description="Create homepage promo banners to highlight seasonal dishes or coupon codes."
                    />
                  </div>
                ) : (
                  <div className="mt-5 grid gap-4 md:grid-cols-2">
                    {banners.map((b) => (
                      <div
                        key={b.id}
                        className="flex flex-col justify-between gap-4 rounded-2xl border border-forest/15 bg-oat/40 p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-md bg-terracotta/15 px-2 py-0.5 text-[11px] font-bold uppercase text-terracotta">
                                {b.discountLabel}
                              </span>
                              <span className="font-mono text-xs font-bold text-forest">
                                {b.code}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  b.isActive
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-gray-200 text-gray-700"
                                }`}
                              >
                                {b.isActive ? "Visible" : "Hidden"}
                              </span>
                            </div>
                            <h4 className="mt-2 font-bold text-ink">{b.title}</h4>
                            <p className="text-xs text-ink-muted">{b.subtitle}</p>
                            {b.ctaLabel && b.ctaUrl && (
                              <p className="mt-1 text-[11px] font-semibold text-forest">
                                CTA: {b.ctaLabel} → {b.ctaUrl}
                              </p>
                            )}
                          </div>
                          {b.imageUrl && (
                            <img
                              src={b.imageUrl}
                              alt={b.title}
                              className="h-14 w-20 shrink-0 rounded-lg border border-forest/15 object-cover"
                            />
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-forest/10 pt-3">
                          <span className="text-[11px] text-ink-muted">Sort #{b.sortOrder}</span>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => void handleToggleBannerActive(b)}
                            >
                              {b.isActive ? "Hide" : "Publish"}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => openEditBanner(b)}
                            >
                              Edit
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              leftIcon={<Trash2 className="h-3.5 w-3.5 text-red-600" />}
                              onClick={() => void handleDeleteBanner(b)}
                            >
                              Delete
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {/* Create / Edit Promo Banner Modal */}
        <Modal
          open={bannerModalOpen}
          onClose={() => setBannerModalOpen(false)}
          title={editingBannerId ? "Edit Promotional Banner" : "New Homepage Promo Banner"}
        >
          <form onSubmit={handleSaveBanner} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Coupon / Promo Code"
                required
                placeholder="AKSHAV15"
                value={bannerForm.code}
                onChange={(e) =>
                  setBannerForm({ ...bannerForm, code: e.target.value.toUpperCase() })
                }
              />
              <Input
                label="Discount Badge"
                required
                placeholder="15% OFF"
                value={bannerForm.discountLabel}
                onChange={(e) => setBannerForm({ ...bannerForm, discountLabel: e.target.value })}
              />
            </div>

            <Input
              label="Banner Title"
              required
              placeholder="First Healthy Order Offer"
              value={bannerForm.title}
              onChange={(e) => setBannerForm({ ...bannerForm, title: e.target.value })}
            />
            <Input
              label="Subtitle"
              required
              placeholder="Save 15% on bowls, sourdough toasts & healthy pizzas above ₹299"
              value={bannerForm.subtitle}
              onChange={(e) => setBannerForm({ ...bannerForm, subtitle: e.target.value })}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Optional CTA Button Label"
                placeholder="Order Now"
                value={bannerForm.ctaLabel}
                onChange={(e) => setBannerForm({ ...bannerForm, ctaLabel: e.target.value })}
              />
              <Input
                label="Optional CTA Link URL"
                placeholder="/menu"
                value={bannerForm.ctaUrl}
                onChange={(e) => setBannerForm({ ...bannerForm, ctaUrl: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Input
                label="Optional Banner Image URL"
                placeholder="https://res.cloudinary.com/..."
                value={bannerForm.imageUrl}
                onChange={(e) => setBannerForm({ ...bannerForm, imageUrl: e.target.value })}
              />
              {data?.uploadConfig.cloudinaryConfigured && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-forest/20 bg-oat/60 px-3 py-1.5 text-xs font-semibold text-forest">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  {uploadingTarget === "BANNER" ? "Uploading..." : "Upload Banner Image"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => void handleFileUpload(e, "BANNER")}
                  />
                </label>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Display Order"
                type="number"
                min={0}
                value={String(bannerForm.sortOrder)}
                onChange={(e) =>
                  setBannerForm({ ...bannerForm, sortOrder: Number(e.target.value) || 0 })
                }
              />
              <label className="mt-6 flex items-center gap-2 text-sm font-semibold text-ink">
                <input
                  type="checkbox"
                  checked={bannerForm.isActive}
                  onChange={(e) => setBannerForm({ ...bannerForm, isActive: e.target.checked })}
                  className="h-4 w-4 accent-forest"
                />
                Show on Homepage
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setBannerModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={savingBanner}>
                {editingBannerId ? "Update Banner" : "Create Banner"}
              </Button>
            </div>
          </form>
        </Modal>
      </Container>
    </div>
  );
}
