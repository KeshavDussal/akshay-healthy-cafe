import type { DeliveryConfig, OfferBanner, WebsiteSettings } from "@prisma/client";
import { normalizeDeliveryConfig } from "./deliverySettings.js";

export type AnnouncementType = "INFO" | "PROMO" | "WARNING";

export interface PublicPromoBanner {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  discountLabel: string;
  ctaLabel: string | null;
  ctaUrl: string | null;
  imageUrl: string | null;
  sortOrder: number;
}

export interface PublicWebsiteSettings {
  cafeName: string;
  brandSubtitle: string;
  tagline: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  heroBadgeText: string;
  heroHeadline: string;
  heroSubheadline: string;
  contactPhone: string;
  contactEmail: string;
  contactAddress: string;
  whatsappNumber: string;
  socialLinks: {
    instagramUrl: string | null;
    facebookUrl: string | null;
    youtubeUrl: string | null;
  };
  operatingDays: string[];
  operatingHours: string;
  isDeliveryEnabled: boolean;
  isPickupEnabled: boolean;
  pickupAddress: string | null;
  estimatedDeliveryMins: string;
  serviceAreas: string[];
  isAcceptingOrders: boolean;
  closureReason: string | null;
  announcement: {
    enabled: boolean;
    type: AnnouncementType;
    text: string | null;
    linkLabel: string | null;
    linkUrl: string | null;
  };
  promotionalBanners: PublicPromoBanner[];
  updatedAt: string;
}

export interface AdminWebsiteSettings extends PublicWebsiteSettings {
  internalAdminNotes: string | null;
  updatedByAdminId: string | null;
}

export function isSafeHttpOrRelativeUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function normalizeAnnouncementType(raw?: string | null): AnnouncementType {
  const upper = (raw ?? "INFO").trim().toUpperCase();
  if (upper === "PROMO" || upper === "WARNING" || upper === "INFO") {
    return upper;
  }
  return "INFO";
}

export function buildPublicWebsiteSettings(params: {
  website?: Partial<WebsiteSettings> | null;
  delivery?: Partial<DeliveryConfig> | null;
  banners?: Array<Partial<OfferBanner>> | null;
}): PublicWebsiteSettings {
  const deliveryNorm = normalizeDeliveryConfig(
    params.delivery ? (params.delivery as DeliveryConfig) : null
  );
  const w = params.website;

  const activeBanners: PublicPromoBanner[] = (params.banners ?? [])
    .filter((b) => b.isActive !== false)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    .map((b) => ({
      id: b.id ?? "",
      code: b.code ?? "",
      title: b.title ?? "",
      subtitle: b.subtitle ?? "",
      discountLabel: b.discountLabel ?? "",
      ctaLabel: b.ctaLabel ?? null,
      ctaUrl: b.ctaUrl ?? null,
      imageUrl: b.imageUrl ?? null,
      sortOrder: b.sortOrder ?? 0,
    }));

  const announcementText = w?.announcementText?.trim() || null;

  return {
    cafeName: w?.cafeName ?? deliveryNorm.cafeName,
    brandSubtitle: w?.brandSubtitle ?? "Home Cloud Kitchen",
    tagline: w?.tagline ?? deliveryNorm.tagline,
    logoUrl: w?.logoUrl ?? null,
    faviconUrl: w?.faviconUrl ?? null,
    heroBadgeText: w?.heroBadgeText ?? "Small-Batch Home Cloud Kitchen",
    heroHeadline: w?.heroHeadline ?? "Honest, wholesome food crafted fresh every morning.",
    heroSubheadline:
      w?.heroSubheadline ??
      "Zero maida, zero refined sugar, and zero shortcuts. From smashed avocado sourdough and millet-crust pizzas to A2 ghee-roasted makhana—prepared in our home kitchen and delivered warm to your door.",
    contactPhone: w?.contactPhone ?? "+91 79724 13759",
    contactEmail: w?.contactEmail ?? "hello@akshavhealthycafe.com",
    contactAddress: w?.contactAddress ?? "12th Main, HAL 2nd Stage, Indiranagar, Bengaluru 560038",
    whatsappNumber: w?.whatsappNumber ?? deliveryNorm.whatsappNumber,
    socialLinks: {
      instagramUrl: w?.instagramUrl !== undefined ? w.instagramUrl : "https://instagram.com",
      facebookUrl: w?.facebookUrl !== undefined ? w.facebookUrl : "https://facebook.com",
      youtubeUrl: w?.youtubeUrl !== undefined ? w.youtubeUrl : "https://youtube.com",
    },
    operatingDays: deliveryNorm.operatingDays,
    operatingHours: deliveryNorm.operatingHours,
    isDeliveryEnabled: deliveryNorm.isDeliveryEnabled,
    isPickupEnabled: deliveryNorm.isPickupEnabled,
    pickupAddress: deliveryNorm.pickupAddress,
    estimatedDeliveryMins: deliveryNorm.estimatedDeliveryMins,
    serviceAreas: deliveryNorm.serviceAreas,
    isAcceptingOrders: deliveryNorm.isAcceptingOrders,
    closureReason: deliveryNorm.closureReason,
    announcement: {
      enabled: Boolean(w?.announcementEnabled && announcementText),
      type: normalizeAnnouncementType(w?.announcementType),
      text: announcementText,
      linkLabel: w?.announcementLinkLabel ?? null,
      linkUrl: w?.announcementLinkUrl ?? null,
    },
    promotionalBanners: activeBanners,
    updatedAt: w?.updatedAt ? new Date(w.updatedAt).toISOString() : new Date(0).toISOString(),
  };
}

export function buildAdminWebsiteSettings(params: {
  website?: Partial<WebsiteSettings> | null;
  delivery?: Partial<DeliveryConfig> | null;
  banners?: Array<Partial<OfferBanner>> | null;
}): AdminWebsiteSettings {
  const pub = buildPublicWebsiteSettings(params);
  return {
    ...pub,
    internalAdminNotes: params.website?.internalAdminNotes ?? null,
    updatedByAdminId: params.website?.updatedByAdminId ?? null,
  };
}
