import { ApiError, api } from "./api";
import type { AuthUser } from "../types/auth";

export async function fetchCurrentSession(): Promise<AuthUser | null> {
  try {
    const res = await api.get<{ user: AuthUser }>("/auth/me");
    return res.user;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      return null;
    }
    throw err;
  }
}

export function logoutCurrentSession(): Promise<{ message: string }> {
  return api.post<{ message: string }>("/auth/logout");
}

export function logoutAllSessions(): Promise<{ message: string }> {
  return api.post<{ message: string }>("/auth/logout-all");
}
