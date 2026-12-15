import { ApiError, api } from "./api";
import type {
  AddressPayload,
  AuthSessionResponse,
  AuthUser,
  ChangePasswordPayload,
  CustomerAddress,
  CustomerProfile,
  ForgotPasswordResponse,
  LoginPayload,
  RegisterPayload,
  ResetPasswordPayload,
  UpdateProfilePayload,
} from "../types/auth";

export async function fetchCurrentSession(): Promise<AuthUser | null> {
  try {
    const res = await api.get<{ authenticated?: boolean; user: AuthUser | null }>("/auth/session");
    return res.user ?? null;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      return null;
    }
    throw err;
  }
}

export function registerCustomer(payload: RegisterPayload): Promise<AuthSessionResponse> {
  return api.post<AuthSessionResponse>("/auth/register", payload);
}

export function loginUser(payload: LoginPayload): Promise<AuthSessionResponse> {
  return api.post<AuthSessionResponse>("/auth/login", payload);
}

export function loginAdmin(payload: LoginPayload): Promise<AuthSessionResponse> {
  return api.post<AuthSessionResponse>("/auth/admin/login", payload);
}

export function fetchAdminSession(): Promise<{
  user: AuthUser;
  session: { jti: string; expiresAt: string };
}> {
  return api.get<{ user: AuthUser; session: { jti: string; expiresAt: string } }>(
    "/auth/admin/session"
  );
}

export function logoutAdminSession(): Promise<{ message: string }> {
  return api.post<{ message: string }>("/auth/admin/logout");
}

export function logoutAllAdminSessions(): Promise<{ message: string }> {
  return api.post<{ message: string }>("/auth/admin/logout-all");
}

export function changePassword(payload: ChangePasswordPayload): Promise<{ message: string }> {
  return api.post<{ message: string }>("/auth/change-password", payload);
}

export function forgotPassword(email: string): Promise<ForgotPasswordResponse> {
  return api.post<ForgotPasswordResponse>("/auth/forgot-password", { email });
}

export function resetPassword(payload: ResetPasswordPayload): Promise<{ message: string }> {
  return api.post<{ message: string }>("/auth/reset-password", payload);
}

export function logoutCurrentSession(): Promise<{ message: string }> {
  return api.post<{ message: string }>("/auth/logout");
}

export function logoutAllSessions(): Promise<{ message: string }> {
  return api.post<{ message: string }>("/auth/logout-all");
}

export function fetchCustomerProfile(): Promise<{ profile: CustomerProfile }> {
  return api.get<{ profile: CustomerProfile }>("/customer/profile");
}

export function updateCustomerProfile(
  payload: UpdateProfilePayload
): Promise<{ message: string; profile: CustomerProfile }> {
  return api.patch<{ message: string; profile: CustomerProfile }>("/customer/profile", payload);
}

export function fetchCustomerAddresses(): Promise<{ addresses: CustomerAddress[] }> {
  return api.get<{ addresses: CustomerAddress[] }>("/customer/addresses");
}

export function createCustomerAddress(
  payload: AddressPayload
): Promise<{ message: string; address: CustomerAddress }> {
  return api.post<{ message: string; address: CustomerAddress }>("/customer/addresses", payload);
}

export function updateCustomerAddress(
  id: string,
  payload: Partial<AddressPayload>
): Promise<{ message: string; address: CustomerAddress }> {
  return api.patch<{ message: string; address: CustomerAddress }>(
    `/customer/addresses/${encodeURIComponent(id)}`,
    payload
  );
}

export function setDefaultCustomerAddress(
  id: string
): Promise<{ message: string; address: CustomerAddress }> {
  return api.patch<{ message: string; address: CustomerAddress }>(
    `/customer/addresses/${encodeURIComponent(id)}/default`
  );
}

export function deleteCustomerAddress(id: string): Promise<{ message: string }> {
  return api.delete<{ message: string }>(`/customer/addresses/${encodeURIComponent(id)}`);
}
