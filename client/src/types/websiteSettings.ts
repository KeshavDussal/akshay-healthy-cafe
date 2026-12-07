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
  isActive?: boolean;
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

export interface AdminOfferBannerRecord extends PublicPromoBanner {
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminWebsiteSettingsResponse {
  settings: AdminWebsiteSettings;
  banners: AdminOfferBannerRecord[];
  uploadConfig: {
    cloudinaryConfigured: boolean;
  };
}

export interface UpdateWebsiteSettingsPayload {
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
  instagramUrl: string | null;
  facebookUrl: string | null;
  youtubeUrl: string | null;
  operatingDays: string[];
  operatingHours: string;
  isDeliveryEnabled: boolean;
  isPickupEnabled: boolean;
  estimatedDeliveryMins: string;
  isAcceptingOrders: boolean;
  closureReason: string | null;
  announcementEnabled: boolean;
  announcementType: AnnouncementType;
  announcementText: string | null;
  announcementLinkLabel: string | null;
  announcementLinkUrl: string | null;
  internalAdminNotes: string | null;
}

export interface PromoBannerPayload {
  code: string;
  title: string;
  subtitle: string;
  discountLabel: string;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
  imageUrl?: string | null;
  isActive: boolean;
  sortOrder: number;
}
