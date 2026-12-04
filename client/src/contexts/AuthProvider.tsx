import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { AuthContext } from "../hooks/useAuth";
import {
  fetchCurrentSession,
  loginAdmin,
  loginUser,
  logoutAdminSession,
  logoutAllAdminSessions,
  logoutAllSessions,
  logoutCurrentSession,
  registerCustomer,
} from "../lib/authApi";
import type { AuthUser, LoginPayload, RegisterPayload, RoleCode } from "../types/auth";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const refreshAuth = useCallback(async () => {
    setLoading(true);
    try {
      const current = await fetchCurrentSession();
      setUser(current);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  const login = useCallback(async (payload: LoginPayload) => {
    const res = await loginUser(payload);
    setUser(res.user);
    return res.user;
  }, []);

  const adminLogin = useCallback(async (payload: LoginPayload) => {
    const res = await loginAdmin(payload);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    const res = await registerCustomer(payload);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      if (user?.role === "ADMIN") {
        await logoutAdminSession();
      } else {
        await logoutCurrentSession();
      }
    } finally {
      setUser(null);
    }
  }, [user?.role]);

  const logoutAll = useCallback(async () => {
    try {
      if (user?.role === "ADMIN") {
        await logoutAllAdminSessions();
      } else {
        await logoutAllSessions();
      }
    } finally {
      setUser(null);
    }
  }, [user?.role]);

  const hasRole = useCallback(
    (...roles: RoleCode[]) => {
      if (!user) return false;
      return roles.includes(user.role);
    },
    [user]
  );

  const hasPermission = useCallback(
    (...permissions: string[]) => {
      if (!user) return false;
      return permissions.every((perm) => user.permissions.includes(perm));
    },
    [user]
  );

  const value = useMemo(
    () => ({
      user,
      loading,
      isAuthenticated: Boolean(user),
      hasRole,
      hasPermission,
      refreshAuth,
      login,
      adminLogin,
      register,
      logout,
      logoutAll,
    }),
    [
      user,
      loading,
      hasRole,
      hasPermission,
      refreshAuth,
      login,
      adminLogin,
      register,
      logout,
      logoutAll,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
