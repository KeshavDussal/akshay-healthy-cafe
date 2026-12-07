import { api } from "./api";
import type {
  AdminExpensesDashboardResponse,
  BusinessExpenseRecord,
  ExpenseCategory,
  ExpenseDatePreset,
  ExpenseFormPayload,
  ProductCostProfilePayload,
  ProductProfitabilityRow,
} from "../types/adminExpenses";

export function fetchAdminExpenses(params?: {
  preset?: ExpenseDatePreset;
  startDate?: string;
  endDate?: string;
  category?: "ALL" | ExpenseCategory;
  search?: string;
}): Promise<AdminExpensesDashboardResponse> {
  const qs = new URLSearchParams();
  if (params?.preset) qs.set("preset", params.preset);
  if (params?.startDate) qs.set("startDate", params.startDate);
  if (params?.endDate) qs.set("endDate", params.endDate);
  if (params?.category && params.category !== "ALL") qs.set("category", params.category);
  if (params?.search?.trim()) qs.set("search", params.search.trim());
  const query = qs.toString();
  return api.get<AdminExpensesDashboardResponse>(`/admin/expenses${query ? `?${query}` : ""}`);
}

export function createAdminExpense(
  payload: ExpenseFormPayload
): Promise<{ message: string; expense: BusinessExpenseRecord }> {
  return api.post<{ message: string; expense: BusinessExpenseRecord }>("/admin/expenses", payload);
}

export function updateAdminExpense(
  id: string,
  payload: Partial<ExpenseFormPayload>
): Promise<{ message: string; expense: BusinessExpenseRecord }> {
  return api.patch<{ message: string; expense: BusinessExpenseRecord }>(
    `/admin/expenses/${encodeURIComponent(id)}`,
    payload
  );
}

export function deleteAdminExpense(id: string): Promise<{ message: string; deletedId: string }> {
  return api.delete<{ message: string; deletedId: string }>(
    `/admin/expenses/${encodeURIComponent(id)}`
  );
}

export function uploadExpenseReceiptImage(
  dataUri: string
): Promise<{ message: string; receiptUrl: string }> {
  return api.post<{ message: string; receiptUrl: string }>("/admin/expenses/receipt-upload", {
    dataUri,
  });
}

export function upsertProductCostProfile(
  productId: string,
  payload: ProductCostProfilePayload
): Promise<{ message: string; profitability: ProductProfitabilityRow }> {
  return api.put<{ message: string; profitability: ProductProfitabilityRow }>(
    `/admin/expenses/product-costs/${encodeURIComponent(productId)}`,
    payload
  );
}
