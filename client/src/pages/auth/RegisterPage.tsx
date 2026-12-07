import { ArrowRight, Eye, EyeOff, Gift, Leaf, Lock, Mail, Phone, User } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Button, Container, Input } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";

function getSafeRedirectPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/account";
  }
  return raw;
}

function normalizePhoneInput(raw: string): string {
  const cleaned = raw.replace(/[\s\-()]/g, "");
  if (cleaned.startsWith("+91") && cleaned.length === 13) return cleaned.slice(3);
  if (cleaned.startsWith("91") && cleaned.length === 12) return cleaned.slice(2);
  return cleaned;
}

interface RegisterErrors {
  fullName?: string;
  email?: string;
  phone?: string;
  password?: string;
  confirmPassword?: string;
}

export default function RegisterPage() {
  const { isAuthenticated, loading, register } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const redirectTarget = getSafeRedirectPath(searchParams.get("redirect"));
  const initialReferral = (searchParams.get("ref") ?? "").trim().toUpperCase();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [referralCode, setReferralCode] = useState(initialReferral);
  const [showPassword, setShowPassword] = useState(false);

  const [errors, setErrors] = useState<RegisterErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!loading && isAuthenticated) {
    return <Navigate to={redirectTarget} replace />;
  }

  const validate = (): boolean => {
    const next: RegisterErrors = {};
    if (fullName.trim().length < 2) {
      next.fullName = "Please enter your full name (at least 2 characters).";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = "Please enter a valid email address.";
    }
    if (!/^[6-9]\d{9}$/.test(normalizePhoneInput(phone))) {
      next.phone = "Please enter a valid 10-digit Indian mobile number.";
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      next.password = "Password must be 8+ characters and include letters and numbers.";
    }
    if (confirmPassword !== password) {
      next.confirmPassword = "Passwords do not match.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setServerError(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      const createdUser = await register({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: normalizePhoneInput(phone),
        password,
        ...(referralCode.trim() ? { referralCode: referralCode.trim().toUpperCase() } : {}),
      });
      toast.success(`Welcome to Akshav Healthy Cafe, ${createdUser.fullName.split(" ")[0]}!`);
      navigate(redirectTarget, { replace: true });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Registration failed. Please check your details.";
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
            Create Customer Account
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Join for fresh kitchen batch alerts, faster ordering, and personalized meal history.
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
              label="Full Name"
              type="text"
              autoComplete="name"
              required
              placeholder="Priya Nair"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: undefined }));
              }}
              error={errors.fullName}
              leftAddon={<User className="h-4 w-4" aria-hidden="true" />}
            />

            <Input
              label="Email Address"
              type="email"
              autoComplete="email"
              required
              placeholder="priya@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
              }}
              error={errors.email}
              leftAddon={<Mail className="h-4 w-4" aria-hidden="true" />}
            />

            <Input
              label="Mobile Number"
              type="tel"
              autoComplete="tel"
              required
              placeholder="9876543210"
              hint="10-digit Indian mobile number (also works for sign-in)"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                if (errors.phone) setErrors((prev) => ({ ...prev, phone: undefined }));
              }}
              error={errors.phone}
              leftAddon={<Phone className="h-4 w-4" aria-hidden="true" />}
            />

            <Input
              label="Password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              placeholder="At least 8 chars with letters & numbers"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
              }}
              error={errors.password}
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

            <Input
              label="Confirm Password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              placeholder="Re-enter your password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (errors.confirmPassword) {
                  setErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                }
              }}
              error={errors.confirmPassword}
              leftAddon={<Lock className="h-4 w-4" aria-hidden="true" />}
            />

            <Input
              label="Referral Code (Optional)"
              type="text"
              placeholder="e.g. AKVPRIYA9"
              hint="Have a friend's invite code? Bonus points unlock after your first delivered order."
              value={referralCode}
              onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
              leftAddon={<Gift className="h-4 w-4" aria-hidden="true" />}
            />

            <Button
              type="submit"
              size="lg"
              fullWidth
              loading={submitting}
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              Create Account
            </Button>
          </form>

          <p className="mt-6 border-t border-forest/10 pt-5 text-center text-sm text-ink-muted">
            Already have an account?{" "}
            <Link
              to={`/login${redirectTarget !== "/account" ? `?redirect=${encodeURIComponent(redirectTarget)}` : ""}`}
              className="font-semibold text-forest hover:text-terracotta"
            >
              Sign In
            </Link>
          </p>
        </div>
      </Container>
    </div>
  );
}
