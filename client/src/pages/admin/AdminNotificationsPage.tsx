import {
  Bell,
  BellRing,
  CheckCheck,
  CheckCircle2,
  Clock,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldCheck,
  ShoppingBag,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ADMIN_NOTIFICATIONS_EVENT } from "../../components/AdminLayout";
import { Button, Container, EmptyState, ErrorState, Input, Skeleton } from "../../components/ui";
import { useToast } from "../../hooks/useToast";
import {
  broadcastAdminWebPush,
  fetchAdminNotifications,
  markAdminNotificationRead,
  markAllAdminNotificationsRead,
} from "../../lib/notificationApi";
import {
  disableBrowserWebPush,
  enableBrowserWebPush,
  getActiveBrowserPushSubscription,
  isWebPushBrowserSupported,
} from "../../lib/pushNotifications";
import type {
  AdminNotificationsOverviewResponse,
  NotificationDeliveryStatus,
} from "../../types/notifications";

const DELIVERY_STATUS_STYLE: Record<
  NotificationDeliveryStatus,
  { label: string; className: string }
> = {
  SENT: { label: "Sent", className: "border-emerald-200 bg-emerald-50 text-emerald-800" },
  SKIPPED: { label: "Skipped", className: "border-amber-200 bg-amber-50 text-amber-800" },
  FAILED: { label: "Failed", className: "border-red-200 bg-red-50 text-red-700" },
};

export default function AdminNotificationsPage() {
  const { toast } = useToast();
  const [data, setData] = useState<AdminNotificationsOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [channelFilter, setChannelFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [markingAll, setMarkingAll] = useState(false);

  const [adminPushSubscribed, setAdminPushSubscribed] = useState(false);
  const [adminPushBusy, setAdminPushBusy] = useState(false);
  const [broadcastTitle, setBroadcastTitle] = useState("");
  const [broadcastMessage, setBroadcastMessage] = useState("");
  const [broadcastUrl, setBroadcastUrl] = useState("/menu");
  const [broadcasting, setBroadcasting] = useState(false);
  const pushSupported = isWebPushBrowserSupported();

  useEffect(() => {
    if (!pushSupported) return;
    void getActiveBrowserPushSubscription().then((sub) => {
      setAdminPushSubscribed(Boolean(sub));
    });
  }, [pushSupported]);

  const handleAdminPushToggle = async () => {
    setAdminPushBusy(true);
    try {
      if (adminPushSubscribed) {
        const res = await disableBrowserWebPush();
        setAdminPushSubscribed(false);
        toast.info(res.message);
      } else {
        const res = await enableBrowserWebPush();
        setAdminPushSubscribed(true);
        toast.success("This admin device will now receive new order Web Push alerts.");
        void res;
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not update admin push setting.");
    } finally {
      setAdminPushBusy(false);
    }
  };

  const handleBroadcastSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (broadcastTitle.trim().length < 3 || broadcastMessage.trim().length < 5) {
      toast.error("Please enter both a clear title and message for the broadcast.");
      return;
    }
    setBroadcasting(true);
    try {
      const res = await broadcastAdminWebPush({
        title: broadcastTitle.trim(),
        message: broadcastMessage.trim(),
        url: broadcastUrl.trim() || "/menu",
      });
      toast.success(res.message);
      setBroadcastTitle("");
      setBroadcastMessage("");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not send push broadcast.");
    } finally {
      setBroadcasting(false);
    }
  };

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminNotifications({
        channel: channelFilter,
        status: statusFilter,
      });
      setData(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not load admin notification center.");
    } finally {
      setLoading(false);
    }
  }, [channelFilter, statusFilter]);

  useEffect(() => {
    void loadOverview();

    const intervalId = window.setInterval(() => {
      void loadOverview();
    }, 10000);
    const handleFocus = () => void loadOverview();
    window.addEventListener("focus", handleFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleFocus);
    };
  }, [loadOverview]);

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      const res = await markAllAdminNotificationsRead();
      toast.success(res.message);
      window.dispatchEvent(new Event(ADMIN_NOTIFICATIONS_EVENT));
      await loadOverview();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to acknowledge alerts.");
    } finally {
      setMarkingAll(false);
    }
  };

  const handleAckOne = async (id: string) => {
    try {
      await markAdminNotificationRead(id);
      setData((prev) =>
        prev
          ? {
              ...prev,
              unreadCount: Math.max(0, prev.unreadCount - 1),
              alerts: prev.alerts.map((a) => (a.id === id ? { ...a, isRead: true } : a)),
            }
          : prev
      );
      window.dispatchEvent(new Event(ADMIN_NOTIFICATIONS_EVENT));
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not mark alert read.");
    }
  };

  return (
    <div className="bg-oat py-6 sm:py-8">
      <Container size="xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 font-display text-2xl font-bold text-ink">
              <Bell className="h-6 w-6 text-terracotta" aria-hidden="true" />
              Notifications &amp; Provider Channels
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Real-time new order alerts, safe provider integration health (zero exposed
              credentials), and dispatch logs.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            leftIcon={<RefreshCw className="h-4 w-4" />}
            onClick={() => void loadOverview()}
          >
            Refresh
          </Button>
        </div>

        {loading && (
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            <Skeleton className="h-32 rounded-2xl" />
            <Skeleton className="h-32 rounded-2xl" />
            <Skeleton className="h-64 rounded-2xl md:col-span-2" />
          </div>
        )}

        {!loading && error && (
          <div className="mt-8">
            <ErrorState message={error} onRetry={() => void loadOverview()} />
          </div>
        )}

        {!loading && !error && data && (
          <div className="mt-8 space-y-8">
            {/* Registered Notification Providers (Sanitized Status Only) */}
            <section className="grid gap-4 md:grid-cols-3">
              {data.providers.map((provider) => (
                <div
                  key={provider.channel}
                  className="rounded-2xl border border-forest/15 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-forest/10 text-forest">
                        {provider.channel === "WHATSAPP" ? (
                          <MessageSquare className="h-5 w-5" aria-hidden="true" />
                        ) : provider.channel === "PUSH" ? (
                          <BellRing className="h-5 w-5" aria-hidden="true" />
                        ) : (
                          <Bell className="h-5 w-5" aria-hidden="true" />
                        )}
                      </span>
                      <div>
                        <h3 className="font-display text-lg font-bold text-ink">
                          {provider.channel === "IN_APP"
                            ? "In-App Notifications"
                            : provider.channel === "PUSH"
                              ? "PWA Web Push"
                              : "WhatsApp Integration"}
                        </h3>
                        <p className="font-mono text-[11px] font-semibold text-ink-muted">
                          {provider.providerKey} · {provider.mode}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                        provider.configured
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-amber-200 bg-amber-50 text-amber-800"
                      }`}
                    >
                      {provider.configured ? (
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {provider.configured ? "Active" : "Standby"}
                    </span>
                  </div>

                  <p className="mt-3 text-xs text-ink-muted">{provider.description}</p>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-forest">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Provider credentials stay strictly server-side
                    </p>
                    {provider.channel === "PUSH" && provider.configured && pushSupported && (
                      <Button
                        type="button"
                        size="sm"
                        variant={adminPushSubscribed ? "outline" : "primary"}
                        loading={adminPushBusy}
                        onClick={() => void handleAdminPushToggle()}
                      >
                        {adminPushSubscribed ? "Mute This Device" : "Enable Admin Push"}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </section>

            {/* Customer Web Push Broadcast */}
            <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm sm:p-8">
              <div className="border-b border-forest/10 pb-4">
                <h3 className="flex items-center gap-2 font-display text-xl font-bold text-ink">
                  <Send className="h-5 w-5 text-terracotta" aria-hidden="true" />
                  Send Customer PWA Push Broadcast
                </h3>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Announce fresh morning avocado batches, seasonal Christmas offers, or limited
                  snacks to subscribed customers.
                </p>
              </div>

              <form
                onSubmit={(e) => void handleBroadcastSubmit(e)}
                className="mt-4 grid gap-4 md:grid-cols-12"
              >
                <div className="md:col-span-4">
                  <Input
                    label="Notification Title"
                    required
                    maxLength={80}
                    placeholder="Fresh Morning Batch Ready!"
                    value={broadcastTitle}
                    onChange={(e) => setBroadcastTitle(e.target.value)}
                  />
                </div>
                <div className="md:col-span-5">
                  <Input
                    label="Message"
                    required
                    maxLength={220}
                    placeholder="Hot zero-maida pizzas & avocado toast ready for Pune delivery."
                    value={broadcastMessage}
                    onChange={(e) => setBroadcastMessage(e.target.value)}
                  />
                </div>
                <div className="md:col-span-3">
                  <Input
                    label="Tap Target Path"
                    placeholder="/menu"
                    value={broadcastUrl}
                    onChange={(e) => setBroadcastUrl(e.target.value)}
                  />
                </div>
                <div className="flex justify-end md:col-span-12">
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    loading={broadcasting}
                    leftIcon={<Send className="h-3.5 w-3.5" />}
                  >
                    Send Push Broadcast
                  </Button>
                </div>
              </form>
            </section>

            {/* Admin New Order Alerts Queue */}
            <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-forest/10 pb-4">
                <div>
                  <h3 className="flex items-center gap-2 font-display text-xl font-bold text-ink">
                    <ShoppingBag className="h-5 w-5 text-terracotta" aria-hidden="true" />
                    New Order &amp; Kitchen Alerts
                    {data.unreadCount > 0 && (
                      <span className="rounded-full bg-terracotta px-2.5 py-0.5 text-xs font-bold text-white">
                        {data.unreadCount} unread
                      </span>
                    )}
                  </h3>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Triggered automatically whenever a customer places a new order.
                  </p>
                </div>

                {data.unreadCount > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    loading={markingAll}
                    leftIcon={<CheckCheck className="h-4 w-4" />}
                    onClick={() => void handleMarkAllRead()}
                  >
                    Acknowledge All
                  </Button>
                )}
              </div>

              {data.alerts.length === 0 ? (
                <div className="mt-6">
                  <EmptyState
                    icon={<ShoppingBag className="h-6 w-6" />}
                    title="No admin alerts yet"
                    description="New incoming customer orders will alert the kitchen team here immediately."
                  />
                </div>
              ) : (
                <ul className="mt-4 divide-y divide-forest/10">
                  {data.alerts.map((alert) => (
                    <li
                      key={alert.id}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl px-3 py-3 ${
                        alert.isRead ? "bg-white" : "bg-terracotta/5"
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {!alert.isRead && <span className="h-2 w-2 rounded-full bg-terracotta" />}
                          <span className="font-mono text-[11px] font-bold text-forest">
                            {alert.eventType}
                          </span>
                          <span className="text-[11px] text-ink-muted">
                            {new Date(alert.createdAt).toLocaleString("en-IN", {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                          </span>
                        </div>
                        <p className="font-semibold text-ink">{alert.title}</p>
                        <p className="text-xs text-ink-muted">{alert.message}</p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {alert.orderNumber && (
                          <Link
                            to={`/admin/orders?search=${encodeURIComponent(alert.orderNumber)}`}
                            className="rounded-lg bg-forest px-3 py-1.5 text-xs font-semibold text-oat hover:bg-forest-dark"
                          >
                            Open Order
                          </Link>
                        )}
                        {!alert.isRead && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void handleAckOne(alert.id)}
                          >
                            Mark Read
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Centralized Multi-Provider Delivery Log */}
            <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-forest/10 pb-4">
                <div>
                  <h3 className="font-display text-xl font-bold text-ink">Dispatch Audit Ledger</h3>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Every notification dispatched through registered channels and providers.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    aria-label="Filter by channel"
                    value={channelFilter}
                    onChange={(e) => setChannelFilter(e.target.value)}
                    className="rounded-xl border border-forest/20 bg-white px-3 py-1.5 font-semibold text-ink"
                  >
                    <option value="ALL">All Channels</option>
                    <option value="IN_APP">In-App</option>
                    <option value="WHATSAPP">WhatsApp</option>
                  </select>

                  <select
                    aria-label="Filter by delivery status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="rounded-xl border border-forest/20 bg-white px-3 py-1.5 font-semibold text-ink"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="SENT">Sent</option>
                    <option value="SKIPPED">Skipped</option>
                    <option value="FAILED">Failed</option>
                  </select>
                </div>
              </div>

              {data.deliveryLogs.length === 0 ? (
                <div className="mt-6">
                  <EmptyState
                    icon={<Bell className="h-6 w-6" />}
                    title="No dispatch entries match"
                    description="Notification delivery logs across channels will appear here."
                  />
                </div>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-forest/10 text-xs uppercase tracking-wider text-ink-muted">
                        <th className="py-2.5 pr-4">Time</th>
                        <th className="py-2.5 pr-4">Event</th>
                        <th className="py-2.5 pr-4">Channel / Provider</th>
                        <th className="py-2.5 pr-4">Reference</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5">Detail</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-forest/10">
                      {data.deliveryLogs.map((log) => {
                        const badge = DELIVERY_STATUS_STYLE[log.status];
                        return (
                          <tr key={log.id}>
                            <td className="py-3 pr-4 text-xs text-ink-muted">
                              {new Date(log.createdAt).toLocaleString("en-IN", {
                                dateStyle: "short",
                                timeStyle: "short",
                              })}
                            </td>
                            <td className="py-3 pr-4">
                              <p className="font-mono text-[11px] font-bold text-forest">
                                {log.eventType}
                              </p>
                              <p className="text-[11px] text-ink-muted">{log.audience}</p>
                            </td>
                            <td className="py-3 pr-4">
                              <p className="text-xs font-bold text-ink">{log.channel}</p>
                              <p className="font-mono text-[10px] text-ink-muted">
                                {log.providerKey}
                              </p>
                            </td>
                            <td className="py-3 pr-4 font-mono text-xs text-ink-muted">
                              {log.orderNumber ?? log.recipientPhone ?? "—"}
                            </td>
                            <td className="py-3 pr-4">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${badge.className}`}
                              >
                                {log.status === "FAILED" && (
                                  <XCircle className="h-3 w-3" aria-hidden="true" />
                                )}
                                {badge.label}
                              </span>
                            </td>
                            <td className="py-3 text-xs text-ink-muted">
                              {log.errorMessage ?? log.title}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </Container>
    </div>
  );
}
