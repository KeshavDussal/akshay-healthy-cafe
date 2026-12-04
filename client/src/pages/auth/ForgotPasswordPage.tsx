import { ArrowLeft, KeyRound, Mail, Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Button, Container, Input } from "../../components/ui";
import { forgotPassword } from "../../lib/authApi";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [serverError, setServerError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    message: string;
    devResetToken?: string;
    expiresInMinutes?: number;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setServerError(null);
    setFieldError(undefined);

    const trimmed = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setFieldError("Please enter a valid registered email address.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await forgotPassword(trimmed);
      setResult(response);
    } catch (err: unknown) {
      setServerError(err instanceof Error ? err.message : "Could not process reset request.");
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
            Reset Your Password
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Enter your account email address and we will generate a secure password reset link.
          </p>

          {serverError && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
            >
              {serverError}
            </div>
          )}

          {result ? (
            <div className="mt-6 space-y-4">
              <div
                role="status"
                className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"
              >
                <p className="font-semibold">{result.message}</p>
                {result.expiresInMinutes && (
                  <p className="mt-1 text-xs">
                    Reset link expires in {result.expiresInMinutes} minutes.
                  </p>
                )}
              </div>

              {result.devResetToken && (
                <div className="rounded-2xl border border-forest/20 bg-oat p-4 text-xs text-ink">
                  <p className="font-bold uppercase tracking-wider text-forest">
                    Local Development Reset Link
                  </p>
                  <p className="mt-1 text-ink-muted">
                    Email delivery is disabled in local mode. Continue directly with this secure
                    one-time token:
                  </p>
                  <Link
                    to={`/reset-password?token=${encodeURIComponent(result.devResetToken)}`}
                    className="mt-3 inline-flex items-center justify-center rounded-lg bg-forest px-4 py-2 text-xs font-semibold text-oat transition hover:bg-forest-dark"
                  >
                    Open Reset Password Form
                  </Link>
                </div>
              )}

              <Link
                to="/reset-password"
                className="block text-center text-xs font-semibold text-forest hover:text-terracotta"
              >
                Already have a reset token? Enter it manually →
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
              <Input
                label="Email Address"
                type="email"
                autoComplete="email"
                required
                placeholder="priya@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldError) setFieldError(undefined);
                }}
                error={fieldError}
                leftAddon={<Mail className="h-4 w-4" aria-hidden="true" />}
              />

              <Button
                type="submit"
                size="lg"
                fullWidth
                loading={submitting}
                leftIcon={<Send className="h-4 w-4" />}
              >
                Send Reset Link
              </Button>
            </form>
          )}
        </div>
      </Container>
    </div>
  );
}
