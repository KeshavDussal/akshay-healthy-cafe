import { api } from "./api";
import type { DeliveryConfig } from "../types/storefront";

export type UpdateDeliverySettingsPayload = Omit<DeliveryConfig, "id">;

export function fetchAdminDeliverySettings(): Promise<{ settings: DeliveryConfig }> {
  return api.get<{ settings: DeliveryConfig }>("/admin/delivery-settings");
}

export function updateAdminDeliverySettings(
  payload: UpdateDeliverySettingsPayload
): Promise<{ message: string; settings: DeliveryConfig }> {
  return api.put<{ message: string; settings: DeliveryConfig }>(
    "/admin/delivery-settings",
    payload
  );
}

export function toggleAdminOrderAcceptance(
  isAcceptingOrders: boolean,
  closureReason: string | null = null
): Promise<{ message: string; settings: DeliveryConfig }> {
  return api.patch<{ message: string; settings: DeliveryConfig }>(
    "/admin/delivery-settings/toggle-orders",
    { isAcceptingOrders, closureReason }
  );
}
