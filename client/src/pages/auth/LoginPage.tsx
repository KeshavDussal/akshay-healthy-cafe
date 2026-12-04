import { ArrowRight, Eye, EyeOff, Leaf, Lock, Mail } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Button, Container, Input } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";

function getSafeRedirectPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/account";
  }
  return raw;
}

export default function LoginPage() {
  const { isAuthenticated, loading, user, hasPermission, login } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const location = useLocation();

  const fromState = (location.state as { from?: { pathname?: string; search?: string } } | null)
    ?.from;
  const fallbackFrom = fromState?.pathname
    ? `${fromState.pathname}${fromState.search ?? ""}`
    : null;
  const explicitRedirect = searchParams.get("redirect") ?? fallbackFrom;
  const redirectTarget = getSafeRedirectPath(explicitRedirect);

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ identifier?: string; password?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!loading && isAuthenticated) {
    const resolved =
      !explicitRedirect && user?.role === "ADMIN" && hasPermission("admin:access")
        ? "/admin"
        : redirectTarget;
    return <Navigate to={resolved} replace />;
  }

  const validate = (): boolean => {
    const next: { identifier?: string; password?: string } = {};
    if (!identifier.trim()) {
      next.identifier = "Please enter your email address or 10-digit mobile number.";
    }
    if (!password) {
      next.password = "Please enter your password.";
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
      const signedInUser = await login({
        identifier: identifier.trim(),
        password,
      });
      toast.success(`Welcome back, ${signedInUser.fullName.split(" ")[0]}!`);
      const nextRoute =
        !explicitRedirect &&
        signedInUser.role === "ADMIN" &&
        signedInUser.permissions.includes("admin:access")
          ? "/admin"
          : redirectTarget;
      navigate(nextRoute, { replace: true });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Could not sign in. Please try again.";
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
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-forest text-oat">
              <Leaf className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-xs font-bold uppercase tracking-wider text-terracotta">
              Akshav Healthy Cafe
            </span>
          </div>

          <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-ink">
            Welcome Back
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Sign in with your email address or 10-digit mobile number to access your account.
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
              label="Email or Mobile Number"
              type="text"
              autoComplete="username"
              required
              placeholder="priya@example.com or 9876543210"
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

            <div>
              <Input
                label="Password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                placeholder="Enter your password"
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
              <div className="mt-2 flex justify-end">
                <Link
                  to="/forgot-password"
                  className="text-xs font-semibold text-forest hover:text-terracotta"
                >
                  Forgot password?
                </Link>
              </div>
            </div>

            <Button
              type="submit"
              size="lg"
              fullWidth
              loading={submitting}
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              Sign In
            </Button>
          </form>

          <p className="mt-6 border-t border-forest/10 pt-5 text-center text-sm text-ink-muted">
            New to Akshav Healthy Cafe?{" "}
            <Link
              to={`/register${redirectTarget !== "/account" ? `?redirect=${encodeURIComponent(redirectTarget)}` : ""}`}
              className="font-semibold text-forest hover:text-terracotta"
            >
              Create Customer Account
            </Link>
          </p>
        </div>
      </Container>
    </div>
  );
}
