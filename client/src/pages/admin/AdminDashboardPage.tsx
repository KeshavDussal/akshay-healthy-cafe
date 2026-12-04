import {
  ArrowRight,
  Clock,
  FolderKanban,
  KeyRound,
  LogOut,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AdminHeader from "../../components/AdminHeader";
import { Button, Container, ErrorState, Skeleton } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";
import { fetchAdminSession } from "../../lib/authApi";

interface AdminSessionState {
  jti: string;
  expiresAt: string;
}

export default function AdminDashboardPage() {
  const { user, logoutAll } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [sessionInfo, setSessionInfo] = useState<AdminSessionState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revokingAll, setRevokingAll] = useState(false);

  const loadSession = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminSession();
      setSessionInfo(res.session);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not verify active administrator session."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  const handleInvalidateAllSessions = async () => {
    setRevokingAll(true);
    try {
      await logoutAll();
      toast.success("All administrator sessions rotated and signed out.");
      navigate("/admin/login", { replace: true });
    } finally {
      setRevokingAll(false);
    }
  };

  return (
    <div className="bg-oat py-10 sm:py-14">
      <Container size="lg">
        <AdminHeader />

        {loading ? (
          <div className="mt-8 space-y-4">
            <Skeleton className="h-36 w-full rounded-3xl" />
            <Skeleton className="h-44 w-full rounded-3xl" />
          </div>
        ) : error ? (
          <div className="mt-8">
            <ErrorState
              title="Session verification failed"
              message={error}
              onRetry={() => void loadSession()}
            />
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Management Modules */}
            <div className="space-y-6 lg:col-span-7">
              <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                <h2 className="font-display text-xl font-semibold text-ink">
                  Kitchen Operations &amp; Catalog
                </h2>
                <p className="mt-1 text-sm text-ink-muted">
                  Manage Akshav Healthy Cafe menu categories and owner-controlled delivery rules.
                </p>

                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Link
                    to="/admin/categories"
                    className="group rounded-2xl border border-forest/15 bg-oat/50 p-5 transition hover:border-forest hover:bg-white hover:shadow-sm"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-forest/10 text-forest">
                      <FolderKanban className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h3 className="mt-3 font-display text-lg font-semibold text-ink group-hover:text-forest">
                      Product Categories
                    </h3>
                    <p className="mt-1 text-xs text-ink-muted">
                      Create, reorder, edit, and toggle visibility of menu categories.
                    </p>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-forest">
                      Open Categories <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </Link>

                  <Link
                    to="/admin/delivery-settings"
                    className="group rounded-2xl border border-forest/15 bg-oat/50 p-5 transition hover:border-forest hover:bg-white hover:shadow-sm"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-terracotta/15 text-terracotta">
                      <Truck className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h3 className="mt-3 font-display text-lg font-semibold text-ink group-hover:text-forest">
                      Delivery &amp; Kitchen Settings
                    </h3>
                    <p className="mt-1 text-xs text-ink-muted">
                      Control serviceable PIN codes, fees, pickup availability, slots, and closures.
                    </p>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-forest">
                      Open Settings <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </Link>
                </div>
              </section>
            </div>

            {/* Admin Security & Session Management */}
            <div className="lg:col-span-5">
              <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
                <div className="flex items-center gap-2 border-b border-forest/10 pb-3">
                  <ShieldCheck className="h-5 w-5 text-forest" aria-hidden="true" />
                  <h2 className="font-display text-xl font-semibold text-ink">
                    Active Admin Session
                  </h2>
                </div>

                <dl className="mt-4 space-y-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-ink-muted">Cookie Security</dt>
                    <dd className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-900">
                      HTTP-Only JWT
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-ink-muted">Session ID</dt>
                    <dd className="font-mono text-xs text-ink">
                      {sessionInfo?.jti.slice(0, 12) ?? "verified"}...
                    </dd>
                  </div>
                  {sessionInfo?.expiresAt && (
                    <div className="flex items-center justify-between gap-2">
                      <dt className="inline-flex items-center gap-1 text-ink-muted">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        Expires
                      </dt>
                      <dd className="text-xs font-medium text-ink">
                        {new Date(sessionInfo.expiresAt).toLocaleString("en-IN", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </dd>
                    </div>
                  )}
                </dl>

                <div className="mt-5 border-t border-forest/10 pt-4">
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-muted">
                    <KeyRound className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                    Granted RBAC Permissions
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {(user?.permissions ?? []).map((perm) => (
                      <span
                        key={perm}
                        className="rounded-full border border-forest/15 bg-oat px-2.5 py-0.5 font-mono text-[11px] font-semibold text-forest"
                      >
                        {perm}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-6 border-t border-forest/10 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    fullWidth
                    loading={revokingAll}
                    leftIcon={<LogOut className="h-4 w-4" />}
                    onClick={() => void handleInvalidateAllSessions()}
                  >
                    Invalidate All Admin Sessions
                  </Button>
                </div>
              </section>
            </div>
          </div>
        )}
      </Container>
    </div>
  );
}
