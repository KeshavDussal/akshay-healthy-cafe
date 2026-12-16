import {
  ArrowRight,
  BarChart3,
  Boxes,
  Eye,
  EyeOff,
  Leaf,
  Lock,
  Mail,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import SeoHead from "../../components/SeoHead";
import { Button, Input, LoadingState } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";
import { useWebsiteSettings } from "../../hooks/useWebsiteSettings";

function getSafeAdminRedirect(raw: string | null): string {
  if (!raw || !raw.startsWith("/admin") || raw.startsWith("/admin/login")) {
    return "/admin";
  }
  return raw;
}

export default function AdminLoginPage() {
  const { user, isAuthenticated, loading, hasRole, hasPermission, adminLogin, logout } = useAuth();
  const { settings } = useWebsiteSettings();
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
      <div className="flex min-h-screen items-center justify-center bg-oat px-4">
        <LoadingState message="Checking administrator session..." />
      </div>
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
      <div className="flex min-h-screen items-center justify-center bg-forest-dark px-4 py-12">
        <div
          role="alert"
          className="w-full max-w-md rounded-3xl border border-red-200 bg-white p-7 text-center shadow-2xl sm:p-8"
        >
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-700">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </span>
          <h1 className="mt-4 font-display text-2xl font-bold text-ink">
            Administrator Access Only
          </h1>
          <p className="mt-2 text-sm text-ink-muted">
            You are currently signed in as <strong className="text-ink">{user.fullName}</strong> (
            {user.role}). Only provisioned administrator accounts can enter the {settings.cafeName}{" "}
            Admin Console.
          </p>
          <div className="mt-6">
            <Button
              type="button"
              variant="primary"
              fullWidth
              loading={switchingAccount}
              onClick={() => void handleSwitchAccount()}
            >
              Sign Out &amp; Sign In as Admin
            </Button>
          </div>
        </div>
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
    <div className="flex min-h-screen flex-col lg:grid lg:grid-cols-12">
      <SeoHead
        noIndex
        title={`Admin Sign In | ${settings.cafeName}`}
        description="Administrator sign-in portal."
        canonicalPath="/admin/login"
      />
      {/* Left Executive Console Panel */}
      <div className="flex flex-col justify-between bg-forest-dark px-6 py-10 text-oat sm:px-10 lg:col-span-5 lg:px-12 lg:py-14">
        <div>
          <div className="flex items-center gap-3">
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={settings.cafeName}
                className="h-11 w-11 rounded-xl border border-white/20 bg-white object-cover"
              />
            ) : (
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-terracotta text-white shadow-sm">
                <Leaf className="h-5 w-5" aria-hidden="true" />
              </span>
            )}
            <div>
              <span className="block font-display text-xl font-semibold tracking-tight text-white">
                {settings.cafeName}
              </span>
              <span className="block text-[11px] font-bold uppercase tracking-widest text-terracotta">
                Owner &amp; Admin Console
              </span>
            </div>
          </div>

          <h2 className="mt-10 font-display text-3xl font-semibold leading-tight text-white sm:text-4xl">
            Dedicated kitchen &amp; operations workspace.
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-oat/75">
            Sign in to an isolated management console for live order fulfillment, menu curation,
            pantry stock, subscriptions, and financial reporting.
          </p>

          <ul className="mt-8 space-y-4 text-sm text-oat/85">
            <li className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-terracotta">
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="font-semibold text-white">Orders, Party Catering &amp; Alerts</p>
                <p className="text-xs text-oat/65">
                  Real-time order dispatch, status updates, and subscription delivery schedules.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-terracotta">
                <Boxes className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="font-semibold text-white">Menu, Categories &amp; Inventory</p>
                <p className="text-xs text-oat/65">
                  Control dishes, variants, daily stock limits, and pantry ingredients.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-terracotta">
                <BarChart3 className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="font-semibold text-white">Expenses, Margins &amp; Analytics</p>
                <p className="text-xs text-oat/65">
                  Track daily P&amp;L, customer growth, coupons, and delivery configuration.
                </p>
              </div>
            </li>
          </ul>
        </div>

        <div className="mt-10 flex items-center gap-2 border-t border-white/10 pt-6 text-xs text-oat/60">
          <ShieldCheck className="h-4 w-4 shrink-0 text-terracotta" aria-hidden="true" />
          <span>Protected by role-based access control &amp; HTTP-only session tokens.</span>
        </div>
      </div>

      {/* Right Sign-In Form Window */}
      <div className="flex flex-1 items-center justify-center bg-oat px-4 py-12 sm:px-8 lg:col-span-7">
        <div className="w-full max-w-md rounded-3xl border border-forest/15 bg-white p-7 shadow-sm sm:p-9">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-terracotta/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-terracotta">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Authorized Personnel Only
          </div>

          <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-ink">
            Admin Sign In
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Enter your provisioned owner or administrator credentials to open the dashboard.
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
              Sign In to Admin Console
            </Button>
          </form>

          <p className="mt-6 border-t border-forest/10 pt-5 text-center text-xs text-ink-muted">
            Administrator accounts are provisioned securely by the system owner and cannot be
            created via public registration.
          </p>
        </div>
      </div>
    </div>
  );
}
