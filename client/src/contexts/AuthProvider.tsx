import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { AuthContext } from "../hooks/useAuth";
import { fetchCurrentSession, logoutAllSessions, logoutCurrentSession } from "../lib/authApi";
import type { AuthUser, RoleCode } from "../types/auth";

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

  const logout = useCallback(async () => {
    try {
      await logoutCurrentSession();
    } finally {
      setUser(null);
    }
  }, []);

  const logoutAll = useCallback(async () => {
    try {
      await logoutAllSessions();
    } finally {
      setUser(null);
    }
  }, []);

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
      logout,
      logoutAll,
    }),
    [user, loading, hasRole, hasPermission, refreshAuth, logout, logoutAll]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
