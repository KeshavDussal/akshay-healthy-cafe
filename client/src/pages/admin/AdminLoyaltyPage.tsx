import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Gift,
  History,
  Save,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import AdminHeader from "../../components/AdminHeader";
import {
  Button,
  Container,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Skeleton,
} from "../../components/ui";
import { useToast } from "../../hooks/useToast";
import {
  adjustAdminLoyaltyPoints,
  fetchAdminLoyaltyOverview,
  updateAdminLoyaltyConfig,
} from "../../lib/loyaltyApi";
import type {
  AdminLoyaltyAccountRow,
  AdminLoyaltyOverviewResponse,
  LoyaltyConfig,
  ReferralStatus,
} from "../../types/loyalty";

type AdminLoyaltyTab = "CONFIG" | "ACCOUNTS" | "REFERRALS" | "TRANSACTIONS";

const REFERRAL_STATUS_BADGE: Record<ReferralStatus, { label: string; className: string }> = {
  PENDING: { label: "Pending", className: "bg-amber-50 text-amber-800 border-amber-200" },
  QUALIFIED_REWARDED: {
    label: "Rewarded",
    className: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  BLOCKED_FRAUD: {
    label: "Fraud Blocked",
    className: "bg-red-50 text-red-700 border-red-200",
  },
};

export default function AdminLoyaltyPage() {
  const { toast } = useToast();
  const [data, setData] = useState<AdminLoyaltyOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AdminLoyaltyTab>("CONFIG");

  // Config form state
  const [configDraft, setConfigDraft] = useState<Omit<LoyaltyConfig, "id"> | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);

  // Adjustment modal state
  const [adjustTarget, setAdjustTarget] = useState<AdminLoyaltyAccountRow | null>(null);
  const [adjustDelta, setAdjustDelta] = useState("");
  const [adjustReason, setAdjustReason] = useState("");
  const [submittingAdjust, setSubmittingAdjust] = useState(false);

  // Referral filter
  const [referralFilter, setReferralFilter] = useState<"ALL" | ReferralStatus>("ALL");

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminLoyaltyOverview();
      setData(res);
      setConfigDraft({
        isLoyaltyEnabled: res.config.isLoyaltyEnabled,
        isReferralsEnabled: res.config.isReferralsEnabled,
        pointsPerHundredInr: res.config.pointsPerHundredInr,
        pointValueInr: res.config.pointValueInr,
        minOrderForEarning: res.config.minOrderForEarning,
        minPointsToRedeem: res.config.minPointsToRedeem,
        maxRedemptionPct: res.config.maxRedemptionPct,
        maxRedeemPointsPerOrder: res.config.maxRedeemPointsPerOrder,
        referrerBonusPoints: res.config.referrerBonusPoints,
        refereeBonusPoints: res.config.refereeBonusPoints,
        minRefereeOrderAmount: res.config.minRefereeOrderAmount,
        maxReferralsPerUser: res.config.maxReferralsPerUser,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not load loyalty & referral console.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleSaveConfig = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!configDraft) return;
    setSavingConfig(true);
    try {
      const res = await updateAdminLoyaltyConfig(configDraft);
      toast.success(res.message);
      await loadOverview();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save configuration.");
    } finally {
      setSavingConfig(false);
    }
  };

  const handleAdjustPoints = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!adjustTarget) return;
    const parsedDelta = Number.parseInt(adjustDelta.trim(), 10);
    if (!Number.isFinite(parsedDelta) || parsedDelta === 0) {
      toast.error("Enter a non-zero integer delta (positive or negative).");
      return;
    }
    if (adjustReason.trim().length < 3) {
      toast.error("Provide a clear audit reason (min 3 characters).");
      return;
    }

    setSubmittingAdjust(true);
    try {
      const res = await adjustAdminLoyaltyPoints({
        userId: adjustTarget.userId,
        pointsDelta: parsedDelta,
        reason: adjustReason.trim(),
      });
      toast.success(res.message);
      setAdjustTarget(null);
      setAdjustDelta("");
      setAdjustReason("");
      await loadOverview();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Point adjustment failed.");
    } finally {
      setSubmittingAdjust(false);
    }
  };

  const filteredReferrals =
    data?.referrals.filter((r) => referralFilter === "ALL" || r.status === referralFilter) ?? [];

  return (
    <div className="bg-oat py-10 sm:py-14">
      <Container size="xl">
        <AdminHeader />

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 font-display text-2xl font-bold text-ink">
              <Award className="h-6 w-6 text-terracotta" aria-hidden="true" />
              Loyalty &amp; Referrals Administration
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Configure earning/redemption caps, referral bonuses, anti-fraud protections, and audit
              ledgers.
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => void loadOverview()}>
            Refresh Data
          </Button>
        </div>

        {loading && (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-28 rounded-2xl" />
          </div>
        )}

        {!loading && error && (
          <div className="mt-8">
            <ErrorState message={error} onRetry={() => void loadOverview()} />
          </div>
        )}

        {!loading && !error && data && configDraft && (
          <div className="mt-8 space-y-8">
            {/* Summary KPI Strip */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-forest/15 bg-white p-5 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Active Points Pool
                </p>
                <p className="mt-2 font-display text-3xl font-extrabold text-forest">
                  {data.summary.totalActivePoints} pts
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  Liability ~₹{data.summary.totalActiveValueInr} across {data.summary.totalAccounts}{" "}
                  accounts
                </p>
              </div>

              <div className="rounded-2xl border border-forest/15 bg-white p-5 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Earned vs Redeemed
                </p>
                <p className="mt-2 font-display text-3xl font-extrabold text-ink">
                  +{data.summary.totalLifetimeEarned}
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  {data.summary.totalLifetimeRedeemed} pts redeemed lifetime
                </p>
              </div>

              <div className="rounded-2xl border border-forest/15 bg-white p-5 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Referral Funnel
                </p>
                <p className="mt-2 font-display text-3xl font-extrabold text-emerald-700">
                  {data.summary.rewardedReferrals} / {data.summary.totalReferrals}
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  Rewarded · {data.summary.pendingReferrals} pending first order
                </p>
              </div>

              <div className="rounded-2xl border border-forest/15 bg-white p-5 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Fraud Blocks
                </p>
                <p className="mt-2 font-display text-3xl font-extrabold text-terracotta">
                  {data.summary.blockedFraudReferrals}
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  Duplicate contact / policy blocks intercepted
                </p>
              </div>
            </div>

            {/* Section Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-forest/10 pb-3">
              {[
                { key: "CONFIG" as const, label: "Program Configuration", icon: Settings },
                {
                  key: "ACCOUNTS" as const,
                  label: `Customer Balances (${data.accounts.length})`,
                  icon: Users,
                },
                {
                  key: "REFERRALS" as const,
                  label: `Referrals & Fraud (${data.referrals.length})`,
                  icon: Gift,
                },
                {
                  key: "TRANSACTIONS" as const,
                  label: `Audit Ledger (${data.transactions.length})`,
                  icon: History,
                },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                      active
                        ? "bg-forest text-oat shadow-sm"
                        : "border border-forest/15 bg-white text-ink-muted hover:text-forest"
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* TAB 1: Program Configuration */}
            {activeTab === "CONFIG" && (
              <form
                onSubmit={handleSaveConfig}
                className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm sm:p-8"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-forest/10 pb-4">
                  <div>
                    <h3 className="font-display text-xl font-bold text-ink">
                      Earning, Redemption &amp; Referral Rules
                    </h3>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      Changes take effect immediately across checkout validation and delivered order
                      settlements.
                    </p>
                  </div>
                  <Button
                    type="submit"
                    loading={savingConfig}
                    leftIcon={<Save className="h-4 w-4" />}
                  >
                    Save Configuration
                  </Button>
                </div>

                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  <label className="flex items-center justify-between rounded-2xl border border-forest/15 bg-oat/50 px-4 py-3 text-sm font-semibold text-ink">
                    <span>Enable Loyalty Point Earning &amp; Redemption</span>
                    <input
                      type="checkbox"
                      checked={configDraft.isLoyaltyEnabled}
                      onChange={(e) =>
                        setConfigDraft({ ...configDraft, isLoyaltyEnabled: e.target.checked })
                      }
                      className="h-4 w-4 accent-forest"
                    />
                  </label>
                  <label className="flex items-center justify-between rounded-2xl border border-forest/15 bg-oat/50 px-4 py-3 text-sm font-semibold text-ink">
                    <span>Enable Referral Invite Program</span>
                    <input
                      type="checkbox"
                      checked={configDraft.isReferralsEnabled}
                      onChange={(e) =>
                        setConfigDraft({ ...configDraft, isReferralsEnabled: e.target.checked })
                      }
                      className="h-4 w-4 accent-forest"
                    />
                  </label>
                </div>

                <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  <Input
                    label="Points Earned per ₹100 Spent"
                    type="number"
                    min={0}
                    max={50}
                    value={String(configDraft.pointsPerHundredInr)}
                    onChange={(e) =>
                      setConfigDraft({
                        ...configDraft,
                        pointsPerHundredInr: Number(e.target.value) || 0,
                      })
                    }
                  />
                  <Input
                    label="Point Value (₹ per 1 pt)"
                    type="number"
                    step="0.25"
                    min={0.25}
                    max={10}
                    value={String(configDraft.pointValueInr)}
                    onChange={(e) =>
                      setConfigDraft({
                        ...configDraft,
                        pointValueInr: Number(e.target.value) || 1,
                      })
                    }
                  />
                  <Input
                    label="Min Order Amount for Earning (₹)"
                    type="number"
                    min={0}
                    value={String(configDraft.minOrderForEarning)}
                    onChange={(e) =>
                      setConfigDraft({
                        ...configDraft,
                        minOrderForEarning: Number(e.target.value) || 0,
                      })
                    }
                  />

                  <Input
                    label="Min Points to Redeem"
                    type="number"
                    min={1}
                    value={String(configDraft.minPointsToRedeem)}
                    onChange={(e) =>
                      setConfigDraft({
                        ...configDraft,
                        minPointsToRedeem: Number(e.target.value) || 1,
                      })
                    }
                  />
                  <Input
                    label="Max Order Discount Cap (%)"
                    type="number"
                    min={1}
                    max={100}
                    value={String(configDraft.maxRedemptionPct)}
                    onChange={(e) =>
                      setConfigDraft({
                        ...configDraft,
                        maxRedemptionPct: Number(e.target.value) || 1,
                      })
                    }
                  />
                  <Input
                    label="Max Points per Order"
                    type="number"
                    min={1}
                    value={String(configDraft.maxRedeemPointsPerOrder)}
                    onChange={(e) =>
                      setConfigDraft({
                        ...configDraft,
                        maxRedeemPointsPerOrder: Number(e.target.value) || 1,
                      })
                    }
                  />

                  <Input
                    label="Referrer Bonus (pts)"
                    type="number"
                    min={0}
                    value={String(configDraft.referrerBonusPoints)}
                    onChange={(e) =>
                      setConfigDraft({
                        ...configDraft,
                        referrerBonusPoints: Number(e.target.value) || 0,
                      })
                    }
                  />
                  <Input
                    label="Referee Welcome Bonus (pts)"
                    type="number"
                    min={0}
                    value={String(configDraft.refereeBonusPoints)}
                    onChange={(e) =>
                      setConfigDraft({
                        ...configDraft,
                        refereeBonusPoints: Number(e.target.value) || 0,
                      })
                    }
                  />
                  <Input
                    label="Min Qualifying Referral Order (₹)"
                    type="number"
                    min={0}
                    value={String(configDraft.minRefereeOrderAmount)}
                    onChange={(e) =>
                      setConfigDraft({
                        ...configDraft,
                        minRefereeOrderAmount: Number(e.target.value) || 0,
                      })
                    }
                  />
                  <Input
                    label="Max Successful Referrals per User"
                    type="number"
                    min={1}
                    value={String(configDraft.maxReferralsPerUser)}
                    onChange={(e) =>
                      setConfigDraft({
                        ...configDraft,
                        maxReferralsPerUser: Number(e.target.value) || 1,
                      })
                    }
                  />
                </div>
              </form>
            )}

            {/* TAB 2: Customer Balances */}
            {activeTab === "ACCOUNTS" && (
              <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm sm:p-8">
                {data.accounts.length === 0 ? (
                  <EmptyState
                    icon={<Users className="h-6 w-6" />}
                    title="No loyalty accounts yet"
                    description="Accounts are automatically created as customers register or view rewards."
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-forest/10 text-xs uppercase tracking-wider text-ink-muted">
                          <th className="py-2.5 pr-4">Customer</th>
                          <th className="py-2.5 pr-4">Referral Code</th>
                          <th className="py-2.5 pr-4 text-right">Balance</th>
                          <th className="py-2.5 pr-4 text-right">Earned</th>
                          <th className="py-2.5 pr-4 text-right">Redeemed</th>
                          <th className="py-2.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-forest/10">
                        {data.accounts.map((acc) => (
                          <tr key={acc.id}>
                            <td className="py-3 pr-4">
                              <p className="font-semibold text-ink">{acc.user.fullName}</p>
                              <p className="text-xs text-ink-muted">{acc.user.email}</p>
                            </td>
                            <td className="py-3 pr-4 font-mono text-xs font-bold text-forest">
                              {acc.referralCode}
                            </td>
                            <td className="py-3 pr-4 text-right font-bold text-ink">
                              {acc.pointsBalance} pts
                            </td>
                            <td className="py-3 pr-4 text-right text-xs text-emerald-700">
                              +{acc.lifetimeEarned}
                            </td>
                            <td className="py-3 pr-4 text-right text-xs text-amber-700">
                              {acc.lifetimeRedeemed}
                            </td>
                            <td className="py-3 text-right">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                leftIcon={<SlidersHorizontal className="h-3.5 w-3.5" />}
                                onClick={() => {
                                  setAdjustTarget(acc);
                                  setAdjustDelta("");
                                  setAdjustReason("");
                                }}
                              >
                                Adjust Points
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* TAB 3: Referrals & Fraud */}
            {activeTab === "REFERRALS" && (
              <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm sm:p-8">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-2">
                    {(["ALL", "PENDING", "QUALIFIED_REWARDED", "BLOCKED_FRAUD"] as const).map(
                      (statusKey) => (
                        <button
                          key={statusKey}
                          type="button"
                          onClick={() => setReferralFilter(statusKey)}
                          className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                            referralFilter === statusKey
                              ? "border-forest bg-forest text-oat"
                              : "border-forest/15 bg-oat/50 text-ink-muted hover:text-ink"
                          }`}
                        >
                          {statusKey === "ALL"
                            ? "All Referrals"
                            : REFERRAL_STATUS_BADGE[statusKey].label}
                        </button>
                      )
                    )}
                  </div>
                </div>

                {filteredReferrals.length === 0 ? (
                  <EmptyState
                    icon={<Gift className="h-6 w-6" />}
                    title="No referrals match this filter"
                    description="Referral invites and anti-fraud audit outcomes will appear here."
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-forest/10 text-xs uppercase tracking-wider text-ink-muted">
                          <th className="py-2.5 pr-4">Referrer</th>
                          <th className="py-2.5 pr-4">Referred Customer</th>
                          <th className="py-2.5 pr-4">Code</th>
                          <th className="py-2.5 pr-4">Status</th>
                          <th className="py-2.5 pr-4">Qualifying Order</th>
                          <th className="py-2.5 text-right">Rewards Paid</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-forest/10">
                        {filteredReferrals.map((ref) => {
                          const badge = REFERRAL_STATUS_BADGE[ref.status];
                          return (
                            <tr key={ref.id}>
                              <td className="py-3 pr-4">
                                <p className="font-semibold text-ink">{ref.referrer.fullName}</p>
                                <p className="text-xs text-ink-muted">{ref.referrer.email}</p>
                              </td>
                              <td className="py-3 pr-4">
                                <p className="font-semibold text-ink">{ref.referred.fullName}</p>
                                <p className="text-xs text-ink-muted">{ref.referred.email}</p>
                              </td>
                              <td className="py-3 pr-4 font-mono text-xs font-bold text-forest">
                                {ref.referralCodeUsed}
                              </td>
                              <td className="py-3 pr-4">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}
                                >
                                  {ref.status === "QUALIFIED_REWARDED" && (
                                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                  )}
                                  {ref.status === "PENDING" && (
                                    <Clock className="h-3 w-3" aria-hidden="true" />
                                  )}
                                  {ref.status === "BLOCKED_FRAUD" && (
                                    <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                                  )}
                                  {badge.label}
                                </span>
                                {ref.fraudReason && (
                                  <p className="mt-1 flex items-center gap-1 text-[11px] text-red-700">
                                    <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                    {ref.fraudReason}
                                  </p>
                                )}
                              </td>
                              <td className="py-3 pr-4 font-mono text-xs text-ink-muted">
                                {ref.qualifyingOrderNumber ?? "—"}
                              </td>
                              <td className="py-3 text-right text-xs font-bold text-forest">
                                {ref.referrerRewardPoints > 0 || ref.refereeRewardPoints > 0
                                  ? `${ref.referrerRewardPoints} + ${ref.refereeRewardPoints} pts`
                                  : "0 pts"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* TAB 4: Audit Ledger */}
            {activeTab === "TRANSACTIONS" && (
              <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm sm:p-8">
                {data.transactions.length === 0 ? (
                  <EmptyState
                    icon={<History className="h-6 w-6" />}
                    title="No loyalty transactions recorded"
                    description="Every earn, checkout redemption, refund reversal, and admin adjustment appears here."
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-forest/10 text-xs uppercase tracking-wider text-ink-muted">
                          <th className="py-2.5 pr-4">Date</th>
                          <th className="py-2.5 pr-4">Customer</th>
                          <th className="py-2.5 pr-4">Type</th>
                          <th className="py-2.5 pr-4">Description</th>
                          <th className="py-2.5 pr-4 text-right">Delta</th>
                          <th className="py-2.5 text-right">Balance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-forest/10">
                        {data.transactions.map((tx) => (
                          <tr key={tx.id}>
                            <td className="py-3 pr-4 text-xs text-ink-muted">
                              {new Date(tx.createdAt).toLocaleString("en-IN", {
                                dateStyle: "short",
                                timeStyle: "short",
                              })}
                            </td>
                            <td className="py-3 pr-4">
                              <p className="font-semibold text-ink">
                                {tx.user?.fullName ?? tx.userId}
                              </p>
                            </td>
                            <td className="py-3 pr-4 font-mono text-[11px] font-bold text-forest">
                              {tx.type}
                            </td>
                            <td className="py-3 pr-4 text-xs text-ink-muted">{tx.description}</td>
                            <td
                              className={`py-3 pr-4 text-right font-bold ${
                                tx.pointsDelta > 0 ? "text-emerald-700" : "text-amber-700"
                              }`}
                            >
                              {tx.pointsDelta > 0 ? `+${tx.pointsDelta}` : tx.pointsDelta}
                            </td>
                            <td className="py-3 text-right font-semibold text-ink">
                              {tx.balanceAfter}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {/* Admin Auditable Point Adjustment Modal */}
        <Modal
          open={Boolean(adjustTarget)}
          onClose={() => setAdjustTarget(null)}
          title={adjustTarget ? `Adjust Points · ${adjustTarget.user.fullName}` : "Adjust Points"}
        >
          {adjustTarget && (
            <form onSubmit={handleAdjustPoints} className="space-y-4">
              <p className="text-xs text-ink-muted">
                Current balance:{" "}
                <strong className="text-ink">{adjustTarget.pointsBalance} pts</strong>. Every manual
                adjustment creates an immutable audit record tagged with your admin ID.
              </p>

              <Input
                label="Points Delta (+ to credit, - to deduct)"
                type="number"
                required
                placeholder="e.g. 50 or -25"
                value={adjustDelta}
                onChange={(e) => setAdjustDelta(e.target.value)}
              />

              <Input
                label="Audit Reason"
                type="text"
                required
                placeholder="e.g. Goodwill credit for delayed delivery on AKV-..."
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
              />

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setAdjustTarget(null)}>
                  Cancel
                </Button>
                <Button type="submit" loading={submittingAdjust}>
                  Record Adjustment
                </Button>
              </div>
            </form>
          )}
        </Modal>
      </Container>
    </div>
  );
}
