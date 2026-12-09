import { Lock, ShieldAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import type { RoleCode } from "../../types/auth";
import { Button, Container, LoadingState } from "../ui";

export interface ProtectedRouteProps {
  allowedRoles?: RoleCode[];
  requiredPermissions?: string[];
  redirectTo?: string;
  children: ReactNode;
}

export function ProtectedRoute({
  allowedRoles,
  requiredPermissions,
  redirectTo,
  children,
}: ProtectedRouteProps) {
  const { user, loading, isAuthenticated, hasRole, hasPermission } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <Container size="md" className="py-16">
        <LoadingState message="Verifying your session..." />
      </Container>
    );
  }

  if (!isAuthenticated || !user) {
    const redirectParam = encodeURIComponent(`${location.pathname}${location.search}`);

    if (redirectTo) {
      const separator = redirectTo.includes("?") ? "&" : "?";
      return (
        <Navigate
          to={`${redirectTo}${separator}redirect=${redirectParam}`}
          replace
          state={{ from: location }}
        />
      );
    }

    return (
      <Container size="sm" className="py-16">
        <div className="flex flex-col items-center rounded-2xl border border-forest/15 bg-white px-6 py-12 text-center shadow-sm">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-oat-warm text-forest">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </span>
          <h1 className="mt-4 font-display text-2xl font-semibold text-ink">Sign In Required</h1>
          <p className="mt-2 max-w-md text-sm text-ink-muted">
            Please sign in with your Akshav Healthy Cafe account or register as a customer to view
            this page.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to={`/login?redirect=${redirectParam}`}>
              <Button variant="primary">Sign In</Button>
            </Link>
            <Link to={`/register?redirect=${redirectParam}`}>
              <Button variant="outline">Create Customer Account</Button>
            </Link>
          </div>
        </div>
      </Container>
    );
  }

  const roleOk = !allowedRoles?.length || hasRole(...allowedRoles);
  const permsOk = !requiredPermissions?.length || hasPermission(...requiredPermissions);

  if (!roleOk || !permsOk) {
    return (
      <Container size="sm" className="py-16">
        <div
          role="alert"
          className="flex flex-col items-center rounded-2xl border border-red-200 bg-red-50/70 px-6 py-12 text-center"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-700">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </span>
          <h1 className="mt-4 font-display text-2xl font-semibold text-red-950">
            Access Restricted
          </h1>
          <p className="mt-2 max-w-md text-sm text-red-800">
            Your current role ({user.role}) does not have permission to access this area.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {hasRole("ADMIN") ? (
              <Link to="/admin">
                <Button variant="outline">Back to Admin Dashboard</Button>
              </Link>
            ) : (
              <Link to="/">
                <Button variant="outline">Return Home</Button>
              </Link>
            )}
            {allowedRoles?.includes("ADMIN") && !hasRole("ADMIN") && (
              <Link to="/admin/login">
                <Button variant="primary">Admin Sign In</Button>
              </Link>
            )}
          </div>
        </div>
      </Container>
    );
  }

  return <>{children}</>;
}
