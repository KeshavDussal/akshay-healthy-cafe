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
    if (redirectTo) {
      return <Navigate to={redirectTo} replace state={{ from: location }} />;
    }

    return (
      <Container size="sm" className="py-16">
        <div className="flex flex-col items-center rounded-2xl border border-forest/15 bg-white px-6 py-12 text-center shadow-sm">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-oat-warm text-forest">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </span>
          <h1 className="mt-4 font-display text-2xl font-semibold text-ink">
            Authentication Required
          </h1>
          <p className="mt-2 max-w-md text-sm text-ink-muted">
            Please sign in to access this page. Customer &amp; Owner login screens will be enabled
            in the next feature branch.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/">
              <Button variant="primary">Return to Storefront</Button>
            </Link>
            <Link to="/menu">
              <Button variant="outline">Browse Menu</Button>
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
          <div className="mt-6">
            <Link to="/">
              <Button variant="outline">Return Home</Button>
            </Link>
          </div>
        </div>
      </Container>
    );
  }

  return <>{children}</>;
}
