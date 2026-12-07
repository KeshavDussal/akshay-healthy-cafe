import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  DEFAULT_PUBLIC_WEBSITE_SETTINGS,
  WebsiteSettingsContext,
} from "../hooks/useWebsiteSettings";
import { fetchPublicWebsiteSettings } from "../lib/websiteSettingsApi";
import type { PublicWebsiteSettings } from "../types/websiteSettings";

function applyDocumentBranding(settings: PublicWebsiteSettings) {
  if (typeof document === "undefined") return;
  document.title = `${settings.cafeName} — ${settings.brandSubtitle}`;

  if (settings.faviconUrl) {
    let iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!iconLink) {
      iconLink = document.createElement("link");
      iconLink.rel = "icon";
      document.head.appendChild(iconLink);
    }
    iconLink.href = settings.faviconUrl;
  }
}

export function WebsiteSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<PublicWebsiteSettings>(DEFAULT_PUBLIC_WEBSITE_SETTINGS);
  const [loading, setLoading] = useState(true);

  const refreshSettings = useCallback(async () => {
    try {
      const res = await fetchPublicWebsiteSettings();
      setSettings(res.settings);
      applyDocumentBranding(res.settings);
    } catch {
      // Fall back gracefully to defaults if API temporarily unreachable
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSettings();
  }, [refreshSettings]);

  return (
    <WebsiteSettingsContext.Provider value={{ settings, loading, refreshSettings }}>
      {children}
    </WebsiteSettingsContext.Provider>
  );
}
