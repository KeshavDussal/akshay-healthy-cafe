import { ArrowRight, Eye, EyeOff, Lock, Mail, ShieldAlert, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Button, Container, Input, LoadingState } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";

function getSafeAdminRedirect(raw: string | null): string {
  if (!raw || !raw.startsWith("/admin") || raw.startsWith("/admin/login")) {
    return "/admin";
  }
  return raw;
}

export default function AdminLoginPage() {
  const { user, isAuthenticated, loading, hasRole, hasPermission, adminLogin, logout } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const location = useLocation();

  const fromState = (location.state as { from?: { pathname?: string; search?: string } } | null)
    ?.from;
  const fallbackFrom = fromState?.pathname
    ? `${fromState.pathname}${fromState.search ?? ""}`
    : null;
  const redirectTarget = getSafeAdminRedirect(searchParams.get("redirect") ?? fallbackFrom);

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ identifier?: string; password?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [switchingAccount, setSwitchingAccount] = useState(false);

  if (loading) {
    return (
      <Container size="sm" className="py-16">
        <LoadingState message="Checking administrator session..." />
      </Container>
    );
  }

  // Redirect already-authenticated admins cleanly to the dashboard (or intended admin route)
  if (isAuthenticated && user && hasRole("ADMIN") && hasPermission("admin:access")) {
    return <Navigate to={redirectTarget} replace />;
  }

  // Unauthorized handling when a non-admin customer opens the admin login portal
  if (isAuthenticated && user) {
    const handleSwitchAccount = async () => {
      setSwitchingAccount(true);
      try {
        await logout();
        toast.info("Signed out of customer account. Please sign in with admin credentials.");
      } finally {
        setSwitchingAccount(false);
      }
    };

    return (
      <div className="bg-oat py-14 sm:py-20">
        <Container size="sm">
          <div
            role="alert"
            className="mx-auto max-w-md rounded-3xl border border-red-200 bg-white p-6 text-center shadow-sm sm:p-8"
          >
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-700">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </span>
            <h1 className="mt-4 font-display text-2xl font-bold text-ink">
              Administrator Access Only
            </h1>
            <p className="mt-2 text-sm text-ink-muted">
              You are currently signed in as <strong className="text-ink">{user.fullName}</strong> (
              {user.role}). Customer accounts cannot access the Akshav Healthy Cafe owner portal.
            </p>
            <div className="mt-6 flex flex-col gap-3">
              <Button
                type="button"
                variant="primary"
                loading={switchingAccount}
                onClick={() => void handleSwitchAccount()}
              >
                Sign Out &amp; Sign In as Admin
              </Button>
              <Link to="/">
                <Button type="button" variant="outline" fullWidth>
                  Return to Storefront
                </Button>
              </Link>
            </div>
          </div>
        </Container>
      </div>
    );
  }

  const validate = (): boolean => {
    const next: { identifier?: string; password?: string } = {};
    if (!identifier.trim()) {
      next.identifier = "Please enter your administrator email or mobile number.";
    }
    if (!password) {
      next.password = "Please enter your administrator password.";
    }
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setServerError(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      const signedInAdmin = await adminLogin({
        identifier: identifier.trim(),
        password,
      });
      toast.success(`Signed in to Owner Portal (${signedInAdmin.fullName.split(" ")[0]}).`);
      navigate(redirectTarget, { replace: true });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Could not verify administrator credentials.";
      setServerError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-oat py-12 sm:py-16">
      <Container size="sm">
        <div className="mx-auto max-w-md rounded-3xl border border-forest/15 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center gap-2.5 text-forest">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-forest text-oat shadow-sm">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <span className="block text-[11px] font-bold uppercase tracking-wider text-terracotta">
                Akshav Healthy Cafe
              </span>
              <span className="block text-xs font-semibold text-forest">
                Owner &amp; Admin Portal
              </span>
            </div>
          </div>

          <h1 className="mt-5 font-display text-3xl font-bold tracking-tight text-ink">
            Admin Sign In
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Sign in with your provisioned owner credentials to manage menu categories and kitchen
            delivery settings.
          </p>

          {serverError && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
            >
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
            <Input
              label="Admin Email or Mobile"
              type="text"
              autoComplete="username"
              required
              placeholder="owner@akshavcafe.com"
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
                if (fieldErrors.identifier) {
                  setFieldErrors((prev) => ({ ...prev, identifier: undefined }));
                }
              }}
              error={fieldErrors.identifier}
              leftAddon={<Mail className="h-4 w-4" aria-hidden="true" />}
            />

            <Input
              label="Password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              placeholder="Enter administrator password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) {
                  setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }
              }}
              error={fieldErrors.password}
              leftAddon={<Lock className="h-4 w-4" aria-hidden="true" />}
              rightAddon={
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="text-ink-muted hover:text-forest"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              }
            />

            <Button
              type="submit"
              size="lg"
              fullWidth
              loading={submitting}
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              Sign In to Admin Dashboard
            </Button>
          </form>

          <div className="mt-6 space-y-2 border-t border-forest/10 pt-5 text-center text-xs text-ink-muted">
            <p>
              Administrator accounts are provisioned securely by the system owner and cannot be
              created via public registration.
            </p>
            <p className="pt-1">
              Looking to order food?{" "}
              <Link to="/login" className="font-semibold text-forest hover:text-terracotta">
                Customer Sign In
              </Link>
            </p>
          </div>
        </div>
      </Container>
    </div>
  );
}
