import { api } from "./api";
import type {
  AdminPartyConvertPayload,
  AdminPartyOrdersResponse,
  AdminPartyQuotePayload,
  CreatePartyOrderPayload,
  MyPartyOrdersResponse,
  PartyCatalogResponse,
  PartyOrderRequestRecord,
  PartyOrderStatus,
} from "../types/partyOrders";

export function fetchPartyOrderCatalog(): Promise<PartyCatalogResponse> {
  return api.get<PartyCatalogResponse>("/party-orders/catalog");
}

export function fetchMyPartyOrders(): Promise<MyPartyOrdersResponse> {
  return api.get<MyPartyOrdersResponse>("/party-orders/my");
}

export function createPartyOrderRequest(
  payload: CreatePartyOrderPayload
): Promise<{ message: string; perGuestEstimate: number; request: PartyOrderRequestRecord }> {
  return api.post<{ message: string; perGuestEstimate: number; request: PartyOrderRequestRecord }>(
    "/party-orders",
    payload
  );
}

export function cancelMyPartyOrderRequest(
  id: string
): Promise<{ message: string; request: PartyOrderRequestRecord }> {
  return api.post<{ message: string; request: PartyOrderRequestRecord }>(
    `/party-orders/${encodeURIComponent(id)}/cancel`,
    {}
  );
}

// ============================================================================
// Admin Party Order Management APIs
// ============================================================================

export function fetchAdminPartyOrders(params?: {
  search?: string;
  status?: "ALL" | PartyOrderStatus;
}): Promise<AdminPartyOrdersResponse> {
  const qs = new URLSearchParams();
  if (params?.search?.trim()) qs.set("search", params.search.trim());
  if (params?.status && params.status !== "ALL") qs.set("status", params.status);
  const query = qs.toString();
  return api.get<AdminPartyOrdersResponse>(`/admin/party-orders${query ? `?${query}` : ""}`);
}

export function adminQuotePartyOrder(
  id: string,
  payload: AdminPartyQuotePayload
): Promise<{ message: string; request: PartyOrderRequestRecord }> {
  return api.patch<{ message: string; request: PartyOrderRequestRecord }>(
    `/admin/party-orders/${encodeURIComponent(id)}/quote`,
    payload
  );
}

export function adminApprovePartyOrder(
  id: string,
  payload?: Partial<AdminPartyQuotePayload>
): Promise<{ message: string; request: PartyOrderRequestRecord }> {
  return api.post<{ message: string; request: PartyOrderRequestRecord }>(
    `/admin/party-orders/${encodeURIComponent(id)}/approve`,
    payload ?? {}
  );
}

export function adminRejectPartyOrder(
  id: string,
  rejectionReason: string
): Promise<{ message: string; request: PartyOrderRequestRecord }> {
  return api.post<{ message: string; request: PartyOrderRequestRecord }>(
    `/admin/party-orders/${encodeURIComponent(id)}/reject`,
    { rejectionReason }
  );
}

export function adminConvertPartyOrder(
  id: string,
  payload: AdminPartyConvertPayload
): Promise<{
  message: string;
  request: PartyOrderRequestRecord;
  order: { id: string; orderNumber: string };
}> {
  return api.post<{
    message: string;
    request: PartyOrderRequestRecord;
    order: { id: string; orderNumber: string };
  }>(`/admin/party-orders/${encodeURIComponent(id)}/convert-to-order`, payload);
}
