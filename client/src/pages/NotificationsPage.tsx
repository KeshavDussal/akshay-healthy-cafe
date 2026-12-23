import {
  Bell,
  BellRing,
  CheckCheck,
  CreditCard,
  Gift,
  MessageSquare,
  Package,
  RefreshCw,
  Send,
  ShieldCheck,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import CustomerAccountHeader from "../components/CustomerAccountHeader";
import { Button, Container, EmptyState, ErrorState, Pagination, Skeleton } from "../components/ui";
import { useToast } from "../hooks/useToast";
import {
  fetchCustomerNotifications,
  markAllCustomerNotificationsRead,
  markCustomerNotificationRead,
  sendTestWebPush,
  updateCustomerNotificationPreferences,
} from "../lib/notificationApi";
import {
  disableBrowserWebPush,
  enableBrowserWebPush,
  getActiveBrowserPushSubscription,
  isWebPushBrowserSupported,
} from "../lib/pushNotifications";
import type { CustomerNotificationsResponse, NotificationEventType } from "../types/notifications";

function getEventMeta(eventType: NotificationEventType) {
  switch (eventType) {
    case "PAYMENT_CONFIRMED":
    case "PAYMENT_REFUNDED":
      return {
        label: "Payment",
        className: "border-emerald-200 bg-emerald-50 text-emerald-800",
        icon: CreditCard,
      };
    case "SUBSCRIPTION_RENEWAL_REMINDER":
      return {
        label: "Subscription",
        className: "border-sky-200 bg-sky-50 text-sky-800",
        icon: RefreshCw,
      };
    case "LOYALTY_UPDATE":
      return {
        label: "Rewards",
        className: "border-terracotta/25 bg-terracotta/10 text-terracotta",
        icon: Gift,
      };
    case "ORDER_PLACED":
    case "ORDER_ACCEPTED":
    case "ORDER_PREPARING":
    case "ORDER_READY_FOR_DELIVERY":
    case "ORDER_OUT_FOR_DELIVERY":
    case "ORDER_DELIVERED":
    case "ORDER_CANCELLED":
    case "ORDER_REJECTED":
      return {
        label: "Order Update",
        className: "border-forest/20 bg-forest/10 text-forest",
        icon: Package,
      };
    default:
      return {
        label: "Notice",
        className: "border-forest/15 bg-oat text-ink-muted",
        icon: Bell,
      };
  }
}

export default function NotificationsPage() {
  const { toast } = useToast();
  const [data, setData] = useState<CustomerNotificationsResponse | null>(null);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<"ALL" | "UNREAD">("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [savingPref, setSavingPref] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCustomerNotifications({ page, limit: 15, filter });
      setData(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }, [page, filter]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      const res = await markAllCustomerNotificationsRead();
      toast.success(res.message);
      await loadNotifications();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to mark notifications read.");
    } finally {
      setMarkingAll(false);
    }
  };

  const handleMarkOneRead = async (id: string) => {
    try {
      await markCustomerNotificationRead(id);
      setData((prev) =>
        prev
          ? {
              ...prev,
              unreadCount: Math.max(0, prev.unreadCount - 1),
              notifications: prev.notifications.map((n) =>
                n.id === id ? { ...n, isRead: true } : n
              ),
            }
          : prev
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not mark notification read.");
    }
  };

  const handleToggleWhatsapp = async (nextVal: boolean) => {
    setSavingPref(true);
    try {
      const res = await updateCustomerNotificationPreferences({ whatsappOptIn: nextVal });
      toast.success(res.message);
      setData((prev) => (prev ? { ...prev, preferences: res.preferences } : prev));
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update notification preferences."
      );
    } finally {
      setSavingPref(false);
    }
  };

  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [testingPush, setTestingPush] = useState(false);
  const pushSupported = isWebPushBrowserSupported();

  useEffect(() => {
    if (!pushSupported) return;
    void getActiveBrowserPushSubscription().then((sub) => {
      setPushSubscribed(Boolean(sub));
    });
  }, [pushSupported]);

  const handleEnablePush = async () => {
    setPushBusy(true);
    try {
      const res = await enableBrowserWebPush();
      setPushSubscribed(res.subscribed);
      toast.success(res.message);
      await loadNotifications();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not enable Web Push.");
    } finally {
      setPushBusy(false);
    }
  };

  const handleDisablePush = async () => {
    setPushBusy(true);
    try {
      const res = await disableBrowserWebPush();
      setPushSubscribed(false);
      toast.info(res.message);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not disable Web Push.");
    } finally {
      setPushBusy(false);
    }
  };

  const handleSendTestPush = async () => {
    setTestingPush(true);
    try {
      const res = await sendTestWebPush();
      toast.success(res.message);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not send test notification.");
    } finally {
      setTestingPush(false);
    }
  };

  return (
    <div className="bg-oat py-10 sm:py-14">
      <Container size="lg">
        <CustomerAccountHeader />

        <div className="mt-8 grid gap-6 lg:grid-cols-12">
          {/* Preferences & Delivery Channels Sidebar */}
          <aside className="space-y-4 lg:col-span-4">
            <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2 border-b border-forest/10 pb-3">
                <MessageSquare className="h-5 w-5 text-forest" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-ink">Delivery Channels</h2>
              </div>

              <div className="mt-4 space-y-3 text-xs">
                <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5">
                  <div>
                    <p className="font-bold text-emerald-900">In-App Inbox</p>
                    <p className="text-[11px] text-emerald-700">
                      Instant kitchen &amp; payment alerts
                    </p>
                  </div>
                  <span className="rounded-full bg-white px-2 py-0.5 font-bold text-emerald-800">
                    Active
                  </span>
                </div>

                <div className="rounded-2xl border border-forest/15 bg-oat/50 p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-bold text-ink">WhatsApp Order Updates</p>
                      <p className="mt-0.5 text-[11px] text-ink-muted">
                        Receive real-time order progress, payment confirmations &amp; renewal
                        reminders via WhatsApp when active.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      aria-label="Enable WhatsApp order and reminder updates"
                      disabled={savingPref || !data}
                      checked={Boolean(data?.preferences.whatsappOptIn)}
                      onChange={(e) => void handleToggleWhatsapp(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-forest"
                    />
                  </div>
                  <div className="mt-2.5 flex items-center gap-1.5 text-[11px] font-semibold text-forest">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    {data?.channels.whatsappConfigured
                      ? "WhatsApp gateway connected"
                      : "WhatsApp ready when approved provider is enabled"}
                  </div>
                </div>

                {/* PWA Web Push Notifications */}
                <div className="rounded-2xl border border-forest/15 bg-oat/50 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="flex items-center gap-1.5 font-bold text-ink">
                        <BellRing className="h-3.5 w-3.5 text-terracotta" aria-hidden="true" />
                        PWA Web Push Alerts
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink-muted">
                        Get instant order status &amp; fresh batch alerts on this phone or browser
                        even when the tab is closed.
                      </p>
                    </div>
                  </div>

                  {!pushSupported ? (
                    <p className="mt-2 text-[11px] font-medium text-amber-800">
                      Install Akshav Cafe to your Home Screen or open in a supported browser to
                      enable push alerts.
                    </p>
                  ) : !data?.channels.pushConfigured ? (
                    <p className="mt-2 text-[11px] font-medium text-ink-muted">
                      Standby: server VAPID keys not configured yet.
                    </p>
                  ) : (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {pushSubscribed ? (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            loading={testingPush}
                            leftIcon={<Send className="h-3.5 w-3.5" />}
                            onClick={() => void handleSendTestPush()}
                          >
                            Test Push
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            loading={pushBusy}
                            onClick={() => void handleDisablePush()}
                          >
                            Disable
                          </Button>
                        </>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          loading={pushBusy}
                          leftIcon={<BellRing className="h-3.5 w-3.5" />}
                          onClick={() => void handleEnablePush()}
                        >
                          Enable Push Alerts
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </section>
          </aside>

          {/* Customer Notification Inbox */}
          <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm lg:col-span-8 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-forest/10 pb-4">
              <div>
                <h2 className="flex items-center gap-2 font-display text-2xl font-bold text-ink">
                  <Bell className="h-5 w-5 text-terracotta" aria-hidden="true" />
                  Notification Inbox
                </h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Order status milestones, payment receipts, and subscription reminders.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl border border-forest/15 bg-oat/50 p-1">
                  {(["ALL", "UNREAD"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => {
                        setFilter(tab);
                        setPage(1);
                      }}
                      className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                        filter === tab ? "bg-forest text-oat" : "text-ink-muted hover:text-ink"
                      }`}
                    >
                      {tab === "ALL" ? "All" : `Unread (${data?.unreadCount ?? 0})`}
                    </button>
                  ))}
                </div>

                {(data?.unreadCount ?? 0) > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    loading={markingAll}
                    leftIcon={<CheckCheck className="h-4 w-4" />}
                    onClick={() => void handleMarkAllRead()}
                  >
                    Mark All Read
                  </Button>
                )}
              </div>
            </div>

            {loading && (
              <div className="mt-6 space-y-3">
                <Skeleton className="h-20 rounded-2xl" />
                <Skeleton className="h-20 rounded-2xl" />
                <Skeleton className="h-20 rounded-2xl" />
              </div>
            )}

            {!loading && error && (
              <div className="mt-6">
                <ErrorState message={error} onRetry={() => void loadNotifications()} />
              </div>
            )}

            {!loading && !error && data && (
              <>
                {data.notifications.length === 0 ? (
                  <div className="mt-8">
                    <EmptyState
                      icon={<Bell className="h-6 w-6" />}
                      title={filter === "UNREAD" ? "All caught up!" : "No notifications yet"}
                      description={
                        filter === "UNREAD"
                          ? "You have no unread notifications right now."
                          : "Order status updates, payment confirmations, and renewal reminders will appear here."
                      }
                    />
                  </div>
                ) : (
                  <ul className="mt-5 space-y-3">
                    {data.notifications.map((notif) => {
                      const meta = getEventMeta(notif.eventType);
                      const Icon = meta.icon;
                      return (
                        <li
                          key={notif.id}
                          className={`rounded-2xl border p-4 transition ${
                            notif.isRead
                              ? "border-forest/10 bg-white"
                              : "border-terracotta/30 bg-terracotta/5"
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${meta.className}`}
                                >
                                  <Icon className="h-3 w-3" aria-hidden="true" />
                                  {meta.label}
                                </span>
                                {!notif.isRead && (
                                  <span className="h-2 w-2 rounded-full bg-terracotta" />
                                )}
                                <span className="text-[11px] text-ink-muted">
                                  {new Date(notif.createdAt).toLocaleString("en-IN", {
                                    dateStyle: "medium",
                                    timeStyle: "short",
                                  })}
                                </span>
                              </div>
                              <p className="font-semibold text-ink">{notif.title}</p>
                              <p className="text-sm text-ink-muted">{notif.message}</p>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              {notif.orderNumber && (
                                <Link
                                  to={`/orders/${encodeURIComponent(notif.orderNumber)}`}
                                  className="rounded-lg border border-forest/20 bg-white px-2.5 py-1 text-xs font-semibold text-forest hover:bg-forest hover:text-oat"
                                >
                                  View Order
                                </Link>
                              )}
                              {notif.eventType === "SUBSCRIPTION_RENEWAL_REMINDER" && (
                                <Link
                                  to="/subscriptions"
                                  className="rounded-lg border border-forest/20 bg-white px-2.5 py-1 text-xs font-semibold text-forest hover:bg-forest hover:text-oat"
                                >
                                  Manage Plan
                                </Link>
                              )}
                              {!notif.isRead && (
                                <button
                                  type="button"
                                  onClick={() => void handleMarkOneRead(notif.id)}
                                  className="text-xs font-bold text-forest underline hover:text-terracotta"
                                >
                                  Mark read
                                </button>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {data.pagination.totalPages > 1 && (
                  <div className="mt-6">
                    <Pagination
                      currentPage={data.pagination.page}
                      totalPages={data.pagination.totalPages}
                      totalItems={data.pagination.totalItems}
                      pageSize={data.pagination.limit}
                      onPageChange={setPage}
                    />
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </Container>
    </div>
  );
}
