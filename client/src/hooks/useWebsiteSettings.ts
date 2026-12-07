import { createContext, useContext } from "react";
import type { PublicWebsiteSettings } from "../types/websiteSettings";

export const DEFAULT_PUBLIC_WEBSITE_SETTINGS: PublicWebsiteSettings = {
  cafeName: "Akshav Healthy Cafe",
  brandSubtitle: "Home Cloud Kitchen",
  tagline: "Home-based cloud kitchen crafting zero-maida, zero-refined-sugar nourishment.",
  logoUrl: null,
  faviconUrl: null,
  heroBadgeText: "Small-Batch Home Cloud Kitchen",
  heroHeadline: "Honest, wholesome food crafted fresh every morning.",
  heroSubheadline:
    "Zero maida, zero refined sugar, and zero shortcuts. From smashed avocado sourdough and millet-crust pizzas to A2 ghee-roasted makhana—prepared in our home kitchen and delivered warm to your door.",
  contactPhone: "+91 79724 13759",
  contactEmail: "hello@akshavhealthycafe.com",
  contactAddress: "12th Main, HAL 2nd Stage, Indiranagar, Bengaluru 560038",
  whatsappNumber: "+91 79724 13759",
  socialLinks: {
    instagramUrl: "https://instagram.com",
    facebookUrl: "https://facebook.com",
    youtubeUrl: "https://youtube.com",
  },
  operatingDays: ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"],
  operatingHours: "7:30 AM – 10:30 PM Daily",
  isDeliveryEnabled: true,
  isPickupEnabled: true,
  pickupAddress:
    "Akshav Home Kitchen, 12th Main Road, HAL 2nd Stage, Indiranagar, Bengaluru 560038",
  estimatedDeliveryMins: "30–40 mins",
  serviceAreas: ["Indiranagar", "Koramangala", "HSR Layout", "Jayanagar", "MG Road"],
  isAcceptingOrders: true,
  closureReason: null,
  announcement: {
    enabled: false,
    type: "INFO",
    text: null,
    linkLabel: null,
    linkUrl: null,
  },
  promotionalBanners: [],
  updatedAt: new Date(0).toISOString(),
};

export interface WebsiteSettingsContextValue {
  settings: PublicWebsiteSettings;
  loading: boolean;
  refreshSettings: () => Promise<void>;
}

export const WebsiteSettingsContext = createContext<WebsiteSettingsContextValue>({
  settings: DEFAULT_PUBLIC_WEBSITE_SETTINGS,
  loading: false,
  refreshSettings: async () => undefined,
});

export function useWebsiteSettings() {
  return useContext(WebsiteSettingsContext);
}
