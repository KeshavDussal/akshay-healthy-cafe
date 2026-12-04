import { api } from "./api";
import type { AdminDashboardResponse, DashboardQueryParams } from "../types/adminDashboard";

export function fetchAdminDashboard(
  params?: DashboardQueryParams
): Promise<AdminDashboardResponse> {
  const qs = new URLSearchParams();
  if (params?.preset) qs.set("preset", params.preset);
  if (params?.startDate) qs.set("startDate", params.startDate);
  if (params?.endDate) qs.set("endDate", params.endDate);
  if (params?.month) qs.set("month", params.month);
  const query = qs.toString();
  return api.get<AdminDashboardResponse>(`/admin/dashboard${query ? `?${query}` : ""}`);
}
