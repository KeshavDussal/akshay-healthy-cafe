import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Gift,
  History,
  Share2,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import CustomerAccountHeader from "../components/CustomerAccountHeader";
import { Button, Container, EmptyState, ErrorState, Input, Skeleton } from "../components/ui";
import { useToast } from "../hooks/useToast";
import { applyReferralCode, fetchLoyaltyDashboard } from "../lib/loyaltyApi";
import type {
  LoyaltyDashboardResponse,
  LoyaltyTransactionType,
  ReferralStatus,
} from "../types/loyalty";

const TX_BADGE_MAP: Record<LoyaltyTransactionType, { label: string; className: string }> = {
  EARN_ORDER: {
    label: "Order Earned",
    className: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  REDEEM_CHECKOUT: { label: "Redeemed", className: "bg-amber-50 text-amber-800 border-amber-200" },
  REFERRAL_BONUS_REFERRER: {
    label: "Referral Reward",
    className: "bg-forest/10 text-forest border-forest/20",
  },
  REFERRAL_BONUS_REFEREE: {
    label: "Welcome Referral",
    className: "bg-forest/10 text-forest border-forest/20",
  },
  REFUND_REVERSAL: {
    label: "Refund Reversal",
    className: "bg-sky-50 text-sky-800 border-sky-200",
  },
  ADMIN_ADJUSTMENT: {
    label: "Admin Adjustment",
    className: "bg-terracotta/10 text-terracotta border-terracotta/25",
  },
};

const REFERRAL_STATUS_STYLE: Record<ReferralStatus, { label: string; className: string }> = {
  PENDING: {
    label: "Pending First Order",
    className: "bg-amber-50 text-amber-800 border-amber-200",
  },
  QUALIFIED_REWARDED: {
    label: "Rewarded",
    className: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  BLOCKED_FRAUD: {
    label: "Blocked (Policy)",
    className: "bg-red-50 text-red-700 border-red-200",
  },
};

export default function LoyaltyPage() {
  const { toast } = useToast();
  const [data, setData] = useState<LoyaltyDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const [referralInput, setReferralInput] = useState("");
  const [applyingReferral, setApplyingReferral] = useState(false);
  const [referralError, setReferralError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchLoyaltyDashboard();
      setData(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not load your rewards dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleCopy = async (text: string, mode: "code" | "link") => {
    try {
      await navigator.clipboard.writeText(text);
      if (mode === "code") {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 1800);
      } else {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 1800);
      }
      toast.success(mode === "code" ? "Referral code copied!" : "Referral invite link copied!");
    } catch {
      toast.error("Copy failed. Please copy it manually.");
    }
  };

  const handleApplyReferral = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleaned = referralInput.trim().toUpperCase();
    if (cleaned.length < 4) {
      setReferralError("Enter a valid friend's referral code.");
      return;
    }

    setApplyingReferral(true);
    setReferralError(null);
    try {
      const res = await applyReferralCode(cleaned);
      toast.success(res.message);
      setReferralInput("");
      await loadDashboard();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not apply referral code.";
      setReferralError(msg);
      toast.error(msg);
    } finally {
      setApplyingReferral(false);
    }
  };

  const shareUrl = data
    ? `${window.location.origin}/register?ref=${encodeURIComponent(data.account.referralCode)}`
    : "";

  return (
    <div className="bg-oat py-10 sm:py-14">
      <Container size="lg">
        <CustomerAccountHeader />

        {loading && (
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            <Skeleton className="h-56 rounded-3xl" />
            <Skeleton className="h-56 rounded-3xl" />
            <Skeleton className="h-64 rounded-3xl md:col-span-2" />
          </div>
        )}

        {!loading && error && (
          <div className="mt-8">
            <ErrorState message={error} onRetry={() => void loadDashboard()} />
          </div>
        )}

        {!loading && !error && data && (
          <div className="mt-8 space-y-8">
            {/* Balance & Earning Rules */}
            <div className="grid gap-6 lg:grid-cols-12">
              <section className="rounded-3xl border border-forest/15 bg-forest p-6 text-oat shadow-sm lg:col-span-7 sm:p-8">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-oat">
                      <Award className="h-3.5 w-3.5 text-terracotta-light" aria-hidden="true" />
                      Akshav Rewards Balance
                    </span>
                    <div className="mt-4 flex items-baseline gap-3">
                      <span className="font-display text-5xl font-extrabold tracking-tight text-white">
                        {data.account.pointsBalance}
                      </span>
                      <span className="text-sm font-semibold text-oat/80">pts</span>
                    </div>
                    <p className="mt-1.5 text-sm text-oat/80">
                      Worth approx.{" "}
                      <strong className="text-white">₹{data.account.estimatedValueInr}</strong> at
                      checkout (1 pt = ₹{data.config.pointValueInr})
                    </p>
                  </div>

                  <Link
                    to="/menu"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-terracotta px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-terracotta/90"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Order &amp; Earn
                  </Link>
                </div>

                <div className="mt-6 grid grid-cols-2 gap-3 border-t border-white/15 pt-5 sm:grid-cols-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-oat/70">
                      Lifetime Earned
                    </p>
                    <p className="mt-1 text-lg font-bold text-white">
                      +{data.account.lifetimeEarned} pts
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-oat/70">
                      Lifetime Redeemed
                    </p>
                    <p className="mt-1 text-lg font-bold text-white">
                      {data.account.lifetimeRedeemed} pts
                    </p>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <p className="text-[11px] uppercase tracking-wider text-oat/70">
                      Program State
                    </p>
                    <p className="mt-1 text-sm font-bold text-white">
                      {data.config.isLoyaltyEnabled ? "Active" : "Paused"}
                    </p>
                  </div>
                </div>

                <div className="mt-5 rounded-2xl bg-white/10 p-4 text-xs text-oat/90">
                  <p className="font-bold text-white">How Points Work</p>
                  <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                    <li>
                      • Earn <strong>{data.config.pointsPerHundredInr} pts</strong> per ₹100 on
                      delivered orders (₹{data.config.minOrderForEarning}+ net)
                    </li>
                    <li>
                      • Redeem from <strong>{data.config.minPointsToRedeem} pts</strong> (up to{" "}
                      {data.config.maxRedemptionPct}% or {data.config.maxRedeemPointsPerOrder} pts
                      per order)
                    </li>
                  </ul>
                </div>
              </section>

              {/* Referral Code & Sharing Card */}
              <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm lg:col-span-5 sm:p-8">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 font-display text-xl font-bold text-ink">
                    <Gift className="h-5 w-5 text-terracotta" aria-hidden="true" />
                    Refer &amp; Earn
                  </h2>
                  <span className="rounded-full bg-terracotta/10 px-2.5 py-0.5 text-xs font-bold text-terracotta">
                    +{data.config.referrerBonusPoints} pts / invite
                  </span>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                  Share your code with friends. When they sign up and get their first qualifying
                  order delivered (₹{data.config.minRefereeOrderAmount}+), you earn{" "}
                  <strong>{data.config.referrerBonusPoints} pts</strong> and they receive{" "}
                  <strong>{data.config.refereeBonusPoints} pts</strong>!
                </p>

                <div className="mt-4 rounded-2xl border border-dashed border-forest/30 bg-oat/60 p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    Your Unique Referral Code
                  </p>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="font-mono text-2xl font-extrabold tracking-widest text-forest">
                      {data.account.referralCode}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void handleCopy(data.account.referralCode, "code")}
                        leftIcon={
                          copiedCode ? (
                            <Check className="h-3.5 w-3.5 text-emerald-700" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )
                        }
                      >
                        {copiedCode ? "Copied" : "Copy"}
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => void handleCopy(shareUrl, "link")}
                        leftIcon={
                          copiedLink ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Share2 className="h-3.5 w-3.5" />
                          )
                        }
                      >
                        {copiedLink ? "Copied" : "Link"}
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-oat/70 p-2.5">
                    <p className="text-lg font-extrabold text-ink">{data.referrals.totalInvited}</p>
                    <p className="text-[11px] text-ink-muted">Invited</p>
                  </div>
                  <div className="rounded-xl bg-emerald-50 p-2.5">
                    <p className="text-lg font-extrabold text-emerald-800">
                      {data.referrals.qualifiedCount}
                    </p>
                    <p className="text-[11px] text-emerald-700">Rewarded</p>
                  </div>
                  <div className="rounded-xl bg-amber-50 p-2.5">
                    <p className="text-lg font-extrabold text-amber-800">
                      +{data.referrals.totalBonusEarned}
                    </p>
                    <p className="text-[11px] text-amber-700">Bonus Pts</p>
                  </div>
                </div>

                {/* Referred-By Status or One-Time Apply Box */}
                <div className="mt-5 border-t border-forest/10 pt-4">
                  {data.referrals.referredBy ? (
                    <div className="rounded-xl border border-forest/15 bg-oat/50 p-3 text-xs">
                      <p className="font-bold text-ink">
                        Invited by {data.referrals.referredBy.referrerName} (
                        <span className="font-mono">
                          {data.referrals.referredBy.referralCodeUsed}
                        </span>
                        )
                      </p>
                      <p className="mt-1 text-ink-muted">
                        Status:{" "}
                        <span className="font-semibold text-forest">
                          {REFERRAL_STATUS_STYLE[data.referrals.referredBy.status].label}
                        </span>
                        {data.referrals.referredBy.refereeRewardPoints > 0 &&
                          ` (+${data.referrals.referredBy.refereeRewardPoints} pts credited)`}
                      </p>
                    </div>
                  ) : data.config.isReferralsEnabled ? (
                    <form onSubmit={handleApplyReferral} className="space-y-2">
                      <p className="text-xs font-bold text-ink">
                        Have a friend&apos;s referral code?
                      </p>
                      <div className="flex gap-2">
                        <Input
                          placeholder="Enter code (e.g. AKVPRIYA9)"
                          aria-label="Apply referral code"
                          value={referralInput}
                          onChange={(e) => {
                            setReferralInput(e.target.value.toUpperCase());
                            setReferralError(null);
                          }}
                        />
                        <Button type="submit" size="sm" loading={applyingReferral}>
                          Apply
                        </Button>
                      </div>
                      {referralError && (
                        <p role="alert" className="text-xs font-medium text-red-700">
                          {referralError}
                        </p>
                      )}
                      <p className="text-[11px] text-ink-muted">
                        Available only before placing your first order. Self-referrals and duplicate
                        accounts are blocked automatically.
                      </p>
                    </form>
                  ) : null}
                </div>
              </section>
            </div>

            {/* Referral Tracking Table */}
            <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm sm:p-8">
              <div className="flex items-center justify-between gap-3 border-b border-forest/10 pb-4">
                <div className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-forest" aria-hidden="true" />
                  <h2 className="font-display text-xl font-bold text-ink">Referral Tracking</h2>
                </div>
                <span className="text-xs font-semibold text-ink-muted">
                  {data.referrals.pendingCount} pending · {data.referrals.qualifiedCount} rewarded
                </span>
              </div>

              {data.referrals.items.length === 0 ? (
                <div className="mt-6">
                  <EmptyState
                    icon={<Gift className="h-6 w-6" />}
                    title="No referrals yet"
                    description="Share your referral code above with friends and family to unlock bonus points together."
                  />
                </div>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-forest/10 text-xs uppercase tracking-wider text-ink-muted">
                        <th className="py-2.5 pr-4">Friend</th>
                        <th className="py-2.5 pr-4">Joined</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5 pr-4">Qualifying Order</th>
                        <th className="py-2.5 text-right">Reward</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-forest/10">
                      {data.referrals.items.map((item) => {
                        const badge = REFERRAL_STATUS_STYLE[item.status];
                        return (
                          <tr key={item.id}>
                            <td className="py-3 pr-4 font-semibold text-ink">
                              {item.referredName}
                            </td>
                            <td className="py-3 pr-4 text-xs text-ink-muted">
                              {new Date(item.joinedAt).toLocaleDateString("en-IN", {
                                dateStyle: "medium",
                              })}
                            </td>
                            <td className="py-3 pr-4">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}
                              >
                                {item.status === "QUALIFIED_REWARDED" && (
                                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                )}
                                {item.status === "PENDING" && (
                                  <Clock className="h-3 w-3" aria-hidden="true" />
                                )}
                                {item.status === "BLOCKED_FRAUD" && (
                                  <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                                )}
                                {badge.label}
                              </span>
                              {item.fraudReason && (
                                <p className="mt-1 flex items-center gap-1 text-[11px] text-red-700">
                                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                  {item.fraudReason}
                                </p>
                              )}
                            </td>
                            <td className="py-3 pr-4 font-mono text-xs text-ink-muted">
                              {item.qualifyingOrderNumber ?? "Awaiting delivery"}
                            </td>
                            <td className="py-3 text-right font-bold text-forest">
                              {item.referrerRewardPoints > 0
                                ? `+${item.referrerRewardPoints} pts`
                                : "—"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Auditable Points Transaction History */}
            <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm sm:p-8">
              <div className="flex items-center justify-between gap-3 border-b border-forest/10 pb-4">
                <div className="flex items-center gap-2">
                  <History className="h-5 w-5 text-forest" aria-hidden="true" />
                  <h2 className="font-display text-xl font-bold text-ink">
                    Points Transaction History
                  </h2>
                </div>
                <span className="text-xs font-semibold text-ink-muted">
                  Latest {data.transactions.length} verified entries
                </span>
              </div>

              {data.transactions.length === 0 ? (
                <div className="mt-6">
                  <EmptyState
                    icon={<Award className="h-6 w-6" />}
                    title="No points activity yet"
                    description="Place an order or invite friends using your referral code to see your auditable loyalty ledger."
                  />
                </div>
              ) : (
                <ul className="mt-4 divide-y divide-forest/10">
                  {data.transactions.map((tx) => {
                    const meta = TX_BADGE_MAP[tx.type];
                    const isPositive = tx.pointsDelta > 0;
                    return (
                      <li
                        key={tx.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.className}`}
                            >
                              {meta.label}
                            </span>
                            {tx.orderNumber && (
                              <Link
                                to={`/orders/${encodeURIComponent(tx.orderNumber)}`}
                                className="font-mono text-xs font-semibold text-forest underline hover:text-terracotta"
                              >
                                {tx.orderNumber}
                              </Link>
                            )}
                            <span className="text-[11px] text-ink-muted">
                              {new Date(tx.createdAt).toLocaleString("en-IN", {
                                dateStyle: "medium",
                                timeStyle: "short",
                              })}
                            </span>
                          </div>
                          <p className="text-sm text-ink">{tx.description}</p>
                        </div>

                        <div className="text-right">
                          <p
                            className={`text-base font-extrabold ${
                              isPositive ? "text-emerald-700" : "text-amber-700"
                            }`}
                          >
                            {isPositive ? `+${tx.pointsDelta}` : tx.pointsDelta} pts
                          </p>
                          <p className="text-[11px] text-ink-muted">
                            Balance: {tx.balanceAfter} pts
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        )}
      </Container>
    </div>
  );
}
