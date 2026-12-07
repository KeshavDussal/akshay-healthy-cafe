import { api } from "./api";
import type {
  AdminReportsResponse,
  ExportableReportType,
  ReportsRangePreset,
} from "../types/adminReports";

export function fetchAdminReports(params?: {
  preset?: ReportsRangePreset;
  startDate?: string;
  endDate?: string;
}): Promise<AdminReportsResponse> {
  const qs = new URLSearchParams();
  if (params?.preset) qs.set("preset", params.preset);
  if (params?.startDate) qs.set("startDate", params.startDate);
  if (params?.endDate) qs.set("endDate", params.endDate);
  const query = qs.toString();
  return api.get<AdminReportsResponse>(`/admin/reports${query ? `?${query}` : ""}`);
}

export function buildAdminReportExportUrl(params: {
  type: ExportableReportType;
  preset?: ReportsRangePreset;
  startDate?: string;
  endDate?: string;
}): string {
  const qs = new URLSearchParams();
  qs.set("type", params.type);
  if (params.preset) qs.set("preset", params.preset);
  if (params.startDate) qs.set("startDate", params.startDate);
  if (params.endDate) qs.set("endDate", params.endDate);
  return `/api/admin/reports/export?${qs.toString()}`;
}
