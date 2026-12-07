import { api } from "./api";
import type {
  AdminLoyaltyOverviewResponse,
  LoyaltyConfig,
  LoyaltyDashboardResponse,
  LoyaltyTransactionRecord,
} from "../types/loyalty";

export function fetchLoyaltyDashboard(): Promise<LoyaltyDashboardResponse> {
  return api.get<LoyaltyDashboardResponse>("/loyalty/dashboard");
}

export function applyReferralCode(
  referralCode: string
): Promise<{ message: string; referral: { id: string; referralCodeUsed: string } }> {
  return api.post<{ message: string; referral: { id: string; referralCodeUsed: string } }>(
    "/loyalty/referral/apply",
    { referralCode }
  );
}

export function fetchAdminLoyaltyOverview(): Promise<AdminLoyaltyOverviewResponse> {
  return api.get<AdminLoyaltyOverviewResponse>("/admin/loyalty/overview");
}

export function updateAdminLoyaltyConfig(
  payload: Omit<LoyaltyConfig, "id">
): Promise<{ message: string; config: LoyaltyConfig }> {
  return api.put<{ message: string; config: LoyaltyConfig }>("/admin/loyalty/config", payload);
}

export function adjustAdminLoyaltyPoints(payload: {
  userId: string;
  pointsDelta: number;
  reason: string;
}): Promise<{ message: string; transaction: LoyaltyTransactionRecord }> {
  return api.post<{ message: string; transaction: LoyaltyTransactionRecord }>(
    "/admin/loyalty/adjust",
    payload
  );
}
