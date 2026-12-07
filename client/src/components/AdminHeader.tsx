import {
  Award,
  BarChart3,
  Bell,
  BellRing,
  Boxes,
  Check,
  CheckCheck,
  FolderKanban,
  Globe,
  LayoutDashboard,
  LogOut,
  PartyPopper,
  Receipt,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Ticket,
  Truck,
  Users,
  Utensils,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";
import {
  fetchAdminNotifications,
  markAdminNotificationRead,
  markAllAdminNotificationsRead,
} from "../lib/notificationApi";
import type { AdminAlertItem } from "../types/notifications";
import { Button } from "./ui";

export const ADMIN_NOTIFICATIONS_EVENT = "akshav:admin-notifications-changed";

export default function AdminHeader() {
  const { user, logout, logoutAll } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [signingOut, setSigningOut] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadAlerts, setUnreadAlerts] = useState<AdminAlertItem[]>([]);
  const prevLatestIdRef = useRef<string | null>(null);

  const loadUnreadAlerts = useCallback(
    async (notifyIfNew: boolean) => {
      try {
        const res = await fetchAdminNotifications({ onlyUnread: true });
        setUnreadCount(res.unreadCount);
        setUnreadAlerts(res.alerts);

        const newest = res.alerts[0];
        if (
          notifyIfNew &&
          newest &&
          prevLatestIdRef.current &&
          newest.id !== prevLatestIdRef.current
        ) {
          toast.info(newest.title);
        }
        prevLatestIdRef.current = newest?.id ?? null;
      } catch {
        // Silent background polling
      }
    },
    [toast]
  );

  useEffect(() => {
    void loadUnreadAlerts(false);

    const intervalId = window.setInterval(() => {
      void loadUnreadAlerts(true);
    }, 10000);

    const handleFocus = () => void loadUnreadAlerts(true);
    const handleSync = () => void loadUnreadAlerts(false);

    window.addEventListener("focus", handleFocus);
    window.addEventListener(ADMIN_NOTIFICATIONS_EVENT, handleSync);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener(ADMIN_NOTIFICATIONS_EVENT, handleSync);
    };
  }, [loadUnreadAlerts, location.pathname]);

  const handleAcknowledgeOne = async (alertId: string) => {
    try {
      await markAdminNotificationRead(alertId);
      setUnreadAlerts((prev) => prev.filter((a) => a.id !== alertId));
      setUnreadCount((prev) => Math.max(0, prev - 1));
      window.dispatchEvent(new Event(ADMIN_NOTIFICATIONS_EVENT));
    } catch {
      // ignore
    }
  };

  const handleAcknowledgeAll = async () => {
    try {
      const res = await markAllAdminNotificationsRead();
      setUnreadAlerts([]);
      setUnreadCount(0);
      window.dispatchEvent(new Event(ADMIN_NOTIFICATIONS_EVENT));
      toast.success(res.message);
    } catch {
      // ignore
    }
  };

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await logout();
      toast.success("Signed out from Admin Portal.");
      navigate("/admin/login", { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  const handleLogoutAll = async () => {
    setSigningOut(true);
    try {
      await logoutAll();
      toast.success("All active administrator sessions have been signed out.");
      navigate("/admin/login", { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  const tabClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
      isActive
        ? "bg-forest text-oat shadow-sm"
        : "border border-forest/15 bg-white text-ink-muted hover:border-forest hover:text-forest"
    }`;

  return (
    <div className="border-b border-forest/10 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-terracotta/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-terracotta">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Owner / Admin Session · {user?.role}
          </span>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-ink">
            {user?.fullName ?? "Akshav Admin"}
          </h1>
          <p className="mt-0.5 text-sm text-ink-muted">{user?.email}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/admin/notifications"
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
              unreadCount > 0
                ? "border-terracotta bg-terracotta/10 text-terracotta hover:bg-terracotta hover:text-white"
                : "border-forest/15 bg-white text-ink-muted hover:border-forest hover:text-forest"
            }`}
          >
            <Bell className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {unreadCount > 0
                ? `${unreadCount} New Alert${unreadCount === 1 ? "" : "s"}`
                : "Alerts"}
            </span>
          </Link>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={signingOut}
            onClick={() => void handleLogoutAll()}
          >
            Sign Out All Devices
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={signingOut}
            leftIcon={<LogOut className="h-4 w-4" />}
            onClick={() => void handleLogout()}
          >
            Sign Out
          </Button>
        </div>
      </div>

      {/* Live Unread Admin Alerts Banner (New Orders) */}
      {unreadCount > 0 &&
        location.pathname !== "/admin/notifications" &&
        unreadAlerts.length > 0 && (
          <div
            role="region"
            aria-label="Unread incoming order notifications"
            className="mt-5 rounded-2xl border border-terracotta/30 bg-terracotta/10 p-4 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-ink">
                <BellRing className="h-4 w-4 text-terracotta" aria-hidden="true" />
                <span>
                  {unreadCount} Unread Admin Notification{unreadCount === 1 ? "" : "s"}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to="/admin/notifications"
                  className="text-xs font-bold text-forest underline hover:text-terracotta"
                >
                  Open Notification Center
                </Link>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  leftIcon={<CheckCheck className="h-3.5 w-3.5" />}
                  onClick={() => void handleAcknowledgeAll()}
                >
                  Acknowledge All
                </Button>
              </div>
            </div>

            <ul className="mt-3 space-y-2">
              {unreadAlerts.slice(0, 3).map((alert) => (
                <li
                  key={alert.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-terracotta/20 bg-white px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-ink">{alert.title}</p>
                    <p className="text-ink-muted">{alert.message}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {alert.orderNumber && (
                      <Link
                        to={`/admin/orders?search=${encodeURIComponent(alert.orderNumber)}`}
                        onClick={() => void handleAcknowledgeOne(alert.id)}
                        className="rounded-lg bg-forest px-2.5 py-1 font-semibold text-oat hover:bg-forest-dark"
                      >
                        View Order
                      </Link>
                    )}
                    <button
                      type="button"
                      aria-label={`Mark ${alert.title} read`}
                      onClick={() => void handleAcknowledgeOne(alert.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-forest/15 px-2 py-1 font-semibold text-ink-muted hover:text-forest"
                    >
                      <Check className="h-3 w-3" aria-hidden="true" />
                      Read
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

      <nav className="mt-5 flex flex-wrap gap-2.5" aria-label="Admin sections">
        <NavLink to="/admin" end className={tabClass}>
          <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
          Dashboard
        </NavLink>
        <NavLink to="/admin/orders" className={tabClass}>
          <ShoppingBag className="h-4 w-4" aria-hidden="true" />
          Orders
        </NavLink>
        <NavLink to="/admin/party-orders" className={tabClass}>
          <PartyPopper className="h-4 w-4" aria-hidden="true" />
          Party Orders
        </NavLink>
        <NavLink to="/admin/subscriptions" className={tabClass}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Subscriptions
        </NavLink>
        <NavLink to="/admin/customers" className={tabClass}>
          <Users className="h-4 w-4" aria-hidden="true" />
          Customers
        </NavLink>
        <NavLink to="/admin/inventory" className={tabClass}>
          <Boxes className="h-4 w-4" aria-hidden="true" />
          Inventory
        </NavLink>
        <NavLink to="/admin/expenses" className={tabClass}>
          <Receipt className="h-4 w-4" aria-hidden="true" />
          Expenses &amp; P&amp;L
        </NavLink>
        <NavLink to="/admin/reports" className={tabClass}>
          <BarChart3 className="h-4 w-4" aria-hidden="true" />
          Reports
        </NavLink>
        <NavLink to="/admin/coupons" className={tabClass}>
          <Ticket className="h-4 w-4" aria-hidden="true" />
          Coupons
        </NavLink>
        <NavLink to="/admin/loyalty" className={tabClass}>
          <Award className="h-4 w-4" aria-hidden="true" />
          Loyalty &amp; Referrals
        </NavLink>
        <NavLink to="/admin/notifications" className={tabClass}>
          <Bell className="h-4 w-4" aria-hidden="true" />
          Notifications
          {unreadCount > 0 && (
            <span className="rounded-full bg-terracotta px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
              {unreadCount}
            </span>
          )}
        </NavLink>
        <NavLink to="/admin/products" className={tabClass}>
          <Utensils className="h-4 w-4" aria-hidden="true" />
          Products
        </NavLink>
        <NavLink to="/admin/categories" className={tabClass}>
          <FolderKanban className="h-4 w-4" aria-hidden="true" />
          Categories
        </NavLink>
        <NavLink to="/admin/delivery-settings" className={tabClass}>
          <Truck className="h-4 w-4" aria-hidden="true" />
          Delivery Settings
        </NavLink>
        <NavLink to="/admin/website-settings" className={tabClass}>
          <Globe className="h-4 w-4" aria-hidden="true" />
          Website Settings
        </NavLink>
      </nav>
    </div>
  );
}
