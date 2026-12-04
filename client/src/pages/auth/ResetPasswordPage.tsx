import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, Lock } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Button, Container, Input } from "../../components/ui";
import { useToast } from "../../hooks/useToast";
import { resetPassword } from "../../lib/authApi";

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [token, setToken] = useState(searchParams.get("token") ?? "");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [errors, setErrors] = useState<{
    token?: string;
    newPassword?: string;
    confirmPassword?: string;
  }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const validate = (): boolean => {
    const next: { token?: string; newPassword?: string; confirmPassword?: string } = {};
    if (token.trim().length < 16) {
      next.token = "Please enter a valid reset token from your reset link.";
    }
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      next.newPassword = "New password must be 8+ characters and include letters and numbers.";
    }
    if (confirmPassword !== newPassword) {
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
      const res = await resetPassword({
        token: token.trim(),
        newPassword,
      });
      toast.success(res.message);
      navigate("/login", { replace: true });
    } catch (err: unknown) {
      setServerError(err instanceof Error ? err.message : "Could not reset password.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-oat py-12 sm:py-16">
      <Container size="sm">
        <div className="mx-auto max-w-md rounded-3xl border border-forest/15 bg-white p-6 shadow-sm sm:p-8">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest hover:text-terracotta"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Sign In
          </Link>

          <div className="mt-4 flex h-11 w-11 items-center justify-center rounded-xl bg-oat-warm text-forest">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </div>

          <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-ink">
            Choose a New Password
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Set a strong new password. All prior sessions will be signed out automatically.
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
              label="Reset Token"
              type="text"
              required
              placeholder="Paste your password reset token"
              value={token}
              onChange={(e) => {
                setToken(e.target.value);
                if (errors.token) setErrors((prev) => ({ ...prev, token: undefined }));
              }}
              error={errors.token}
            />

            <Input
              label="New Password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              placeholder="At least 8 chars with letters & numbers"
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                if (errors.newPassword) setErrors((prev) => ({ ...prev, newPassword: undefined }));
              }}
              error={errors.newPassword}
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
              label="Confirm New Password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              placeholder="Re-enter your new password"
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

            <Button
              type="submit"
              size="lg"
              fullWidth
              loading={submitting}
              leftIcon={<CheckCircle2 className="h-4 w-4" />}
            >
              Update Password &amp; Sign In
            </Button>
          </form>
        </div>
      </Container>
    </div>
  );
}
