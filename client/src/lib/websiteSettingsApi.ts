import { api } from "./api";
import type {
  AdminOfferBannerRecord,
  AdminWebsiteSettingsResponse,
  PromoBannerPayload,
  PublicWebsiteSettings,
  UpdateWebsiteSettingsPayload,
} from "../types/websiteSettings";

export function fetchPublicWebsiteSettings(): Promise<{ settings: PublicWebsiteSettings }> {
  return api.get<{ settings: PublicWebsiteSettings }>("/website-settings");
}

export function fetchAdminWebsiteSettings(): Promise<AdminWebsiteSettingsResponse> {
  return api.get<AdminWebsiteSettingsResponse>("/admin/website-settings");
}

export function updateAdminWebsiteSettings(payload: UpdateWebsiteSettingsPayload): Promise<{
  message: string;
  settings: AdminWebsiteSettingsResponse["settings"];
  banners: AdminOfferBannerRecord[];
}> {
  return api.put<{
    message: string;
    settings: AdminWebsiteSettingsResponse["settings"];
    banners: AdminOfferBannerRecord[];
  }>("/admin/website-settings", payload);
}

export function toggleWebsiteClosure(payload: {
  isAcceptingOrders: boolean;
  closureReason?: string | null;
}): Promise<{ message: string; isAcceptingOrders: boolean; closureReason: string | null }> {
  return api.patch<{
    message: string;
    isAcceptingOrders: boolean;
    closureReason: string | null;
  }>("/admin/website-settings/closure", payload);
}

export function createPromoBanner(
  payload: PromoBannerPayload
): Promise<{ message: string; banner: AdminOfferBannerRecord }> {
  return api.post<{ message: string; banner: AdminOfferBannerRecord }>(
    "/admin/website-settings/banners",
    payload
  );
}

export function updatePromoBanner(
  id: string,
  payload: Partial<PromoBannerPayload>
): Promise<{ message: string; banner: AdminOfferBannerRecord }> {
  return api.patch<{ message: string; banner: AdminOfferBannerRecord }>(
    `/admin/website-settings/banners/${encodeURIComponent(id)}`,
    payload
  );
}

export function deletePromoBanner(id: string): Promise<{ message: string }> {
  return api.delete<{ message: string }>(
    `/admin/website-settings/banners/${encodeURIComponent(id)}`
  );
}

export function uploadBrandingAsset(
  dataUri: string
): Promise<{ message: string; imageUrl: string }> {
  return api.post<{ message: string; imageUrl: string }>("/admin/website-settings/upload-asset", {
    dataUri,
  });
}
