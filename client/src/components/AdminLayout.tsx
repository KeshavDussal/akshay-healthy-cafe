import {
  Award,
  BarChart3,
  Bell,
  BellRing,
  Boxes,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  Globe,
  KeyRound,
  LayoutDashboard,
  Leaf,
  LogOut,
  Menu,
  PartyPopper,
  Receipt,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Ticket,
  Truck,
  Users,
  Utensils,
  X,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";
import { useWebsiteSettings } from "../hooks/useWebsiteSettings";
import {
  fetchAdminNotifications,
  markAdminNotificationRead,
  markAllAdminNotificationsRead,
} from "../lib/notificationApi";
import type { AdminAlertItem } from "../types/notifications";
import { Button } from "./ui";

export const ADMIN_NOTIFICATIONS_EVENT = "akshav:admin-notifications-changed";

interface AdminNavItem {
  to: string;
  label: string;
  subtitle: string;
  icon: LucideIcon;
  end?: boolean;
  permission?: string;
  showBadge?: boolean;
}

interface AdminNavGroup {
  title: string;
  items: AdminNavItem[];
}

const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    title: "Overview",
    items: [
      {
        to: "/admin",
        label: "Dashboard",
        subtitle: "Live kitchen performance, orders & quick metrics",
        icon: LayoutDashboard,
        end: true,
      },
      {
        to: "/admin/notifications",
        label: "Notifications",
        subtitle: "Incoming order alerts & notification logs",
        icon: Bell,
        showBadge: true,
      },
    ],
  },
  {
    title: "Operations",
    items: [
      {
        to: "/admin/orders",
        label: "Orders",
        subtitle: "Manage incoming, preparing & dispatched orders",
        icon: ShoppingBag,
        permission: "orders:manage",
      },
      {
        to: "/admin/party-orders",
        label: "Party Orders",
        subtitle: "Review bulk & event catering inquiries",
        icon: PartyPopper,
        permission: "orders:manage",
      },
      {
        to: "/admin/subscriptions",
        label: "Subscriptions",
        subtitle: "Daily & weekly recurring meal plans",
        icon: RefreshCw,
        permission: "orders:manage",
      },
      {
        to: "/admin/inventory",
        label: "Inventory",
        subtitle: "Kitchen pantry stock, thresholds & wastage",
        icon: Boxes,
        permission: "inventory:manage",
      },
    ],
  },
  {
    title: "Catalog & Growth",
    items: [
      {
        to: "/admin/products",
        label: "Products",
        subtitle: "Dishes, variants, pricing & availability",
        icon: Utensils,
        permission: "menu:write",
      },
      {
        to: "/admin/categories",
        label: "Categories",
        subtitle: "Menu sections & display order",
        icon: FolderKanban,
      },
      {
        to: "/admin/coupons",
        label: "Coupons",
        subtitle: "Promotional codes & discount limits",
        icon: Ticket,
        permission: "menu:write",
      },
      {
        to: "/admin/loyalty",
        label: "Loyalty & Referrals",
        subtitle: "Reward points & referral configuration",
        icon: Award,
        permission: "users:manage",
      },
      {
        to: "/admin/customers",
        label: "Customers",
        subtitle: "Customer accounts, history & access",
        icon: Users,
        permission: "users:manage",
      },
    ],
  },
  {
    title: "Finance & Settings",
    items: [
      {
        to: "/admin/expenses",
        label: "Expenses & P&L",
        subtitle: "Kitchen expenses, cost profiles & profit",
        icon: Receipt,
        permission: "reports:view",
      },
      {
        to: "/admin/reports",
        label: "Reports",
        subtitle: "Sales trends, item analytics & exports",
        icon: BarChart3,
        permission: "reports:view",
      },
      {
        to: "/admin/delivery-settings",
        label: "Delivery Settings",
        subtitle: "Service zones, slots, fees & kitchen status",
        icon: Truck,
      },
      {
        to: "/admin/website-settings",
        label: "Website Settings",
        subtitle: "Brand identity, contact info & banners",
        icon: Globe,
      },
    ],
  },
];

const ALL_NAV_ITEMS = ADMIN_NAV_GROUPS.flatMap((group) => group.items);

export default function AdminLayout() {
  const { user, hasPermission, logout, logoutAll } = useAuth();
  const { settings } = useWebsiteSettings();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem("akshav_admin_sidebar_collapsed") === "true";
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadAlerts, setUnreadAlerts] = useState<AdminAlertItem[]>([]);
  const prevLatestIdRef = useRef<string | null>(null);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  const visibleGroups = useMemo(
    () =>
      ADMIN_NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => !item.permission || hasPermission(item.permission)),
      })).filter((group) => group.items.length > 0),
    [hasPermission]
  );

  const activeNavItem = useMemo(() => {
    if (location.pathname === "/admin" || location.pathname === "/admin/") {
      return ALL_NAV_ITEMS[0];
    }
    return (
      ALL_NAV_ITEMS.find((item) => !item.end && location.pathname.startsWith(item.to)) ??
      ALL_NAV_ITEMS[0]
    );
  }, [location.pathname]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("akshav_admin_sidebar_collapsed", String(next));
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  };

  useEffect(() => {
    setMobileOpen(false);
    setProfileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen && !profileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileOpen(false);
        setProfileOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (
        profileOpen &&
        profileMenuRef.current &&
        !profileMenuRef.current.contains(e.target as Node)
      ) {
        setProfileOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mousedown", onClickOutside);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mousedown", onClickOutside);
    };
  }, [mobileOpen, profileOpen]);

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

  const renderSidebarContent = (isCompact: boolean) => (
    <div className="flex h-full flex-col bg-forest-dark text-oat">
      {/* Brand Header */}
      <div
        className={`flex h-16 shrink-0 items-center border-b border-white/10 px-4 ${
          isCompact ? "justify-center" : "justify-between"
        }`}
      >
        <Link to="/admin" className="flex min-w-0 items-center gap-2.5" title={settings.cafeName}>
          {settings.logoUrl ? (
            <img
              src={settings.logoUrl}
              alt={settings.cafeName}
              className="h-9 w-9 shrink-0 rounded-lg border border-white/20 bg-white object-cover"
            />
          ) : (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-terracotta text-white shadow-sm">
              <Leaf className="h-5 w-5" aria-hidden="true" />
            </span>
          )}
          {!isCompact && (
            <div className="min-w-0 leading-tight">
              <span className="block truncate font-display text-base font-semibold tracking-tight text-white">
                {settings.cafeName}
              </span>
              <span className="block text-[10px] font-bold uppercase tracking-widest text-terracotta">
                Admin Console
              </span>
            </div>
          )}
        </Link>

        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="hidden h-7 w-7 items-center justify-center rounded-lg border border-white/15 text-oat/75 transition hover:bg-white/10 hover:text-white lg:inline-flex"
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close admin navigation"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 text-oat/80 hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Categorized Navigation */}
      <nav
        aria-label="Admin Portal Navigation"
        className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
      >
        {visibleGroups.map((group) => (
          <div key={group.title}>
            {!isCompact && (
              <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-widest text-oat/45">
                {group.title}
              </p>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      title={isCompact ? item.label : undefined}
                      className={({ isActive }) =>
                        `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                          isCompact ? "justify-center px-2" : ""
                        } ${
                          isActive
                            ? "bg-terracotta text-white shadow-sm"
                            : "text-oat/80 hover:bg-white/10 hover:text-white"
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {!isCompact && <span className="truncate">{item.label}</span>}
                      {item.showBadge && unreadCount > 0 && (
                        <span
                          className={`${
                            isCompact
                              ? "absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-300"
                              : "ml-auto rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold leading-none text-white"
                          }`}
                        >
                          {isCompact ? "" : unreadCount}
                        </span>
                      )}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Compact Sidebar Footer */}
      {!isCompact && (
        <div className="shrink-0 border-t border-white/10 px-4 py-3">
          <div className="flex items-center gap-2 text-[11px] text-oat/60">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-terracotta" aria-hidden="true" />
            <span className="truncate">Owner RBAC Session Active</span>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-oat text-ink">
      {/* Desktop Fixed Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-forest/15 transition-[width] duration-200 lg:block ${
          collapsed ? "w-20" : "w-64"
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(collapsed)}</div>
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-ink/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] shadow-2xl">
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}

      {/* Workspace Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Admin Topbar */}
        <header className="sticky top-0 z-30 border-b border-forest/10 bg-white/95 backdrop-blur">
          <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open admin menu"
                aria-expanded={mobileOpen}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-forest/15 bg-oat text-forest hover:border-forest lg:hidden"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="hidden text-xs font-semibold uppercase tracking-wider text-terracotta sm:inline">
                    Owner Console
                  </span>
                  <span className="hidden text-xs text-ink-muted sm:inline">/</span>
                  <h1 className="truncate font-display text-lg font-bold tracking-tight text-ink sm:text-xl">
                    {activeNavItem?.label ?? "Admin Dashboard"}
                  </h1>
                </div>
                {activeNavItem?.subtitle && (
                  <p className="hidden truncate text-xs text-ink-muted md:block">
                    {activeNavItem.subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2.5">
              <Link
                to="/admin/notifications"
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                  unreadCount > 0
                    ? "border-terracotta bg-terracotta/10 text-terracotta hover:bg-terracotta hover:text-white"
                    : "border-forest/15 bg-oat/70 text-ink-muted hover:border-forest hover:text-forest"
                }`}
              >
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {unreadCount > 0
                    ? `${unreadCount} Alert${unreadCount === 1 ? "" : "s"}`
                    : "Alerts"}
                </span>
              </Link>

              {/* Top-Right Admin Profile Dropdown */}
              <div className="relative" ref={profileMenuRef}>
                <button
                  type="button"
                  onClick={() => setProfileOpen((prev) => !prev)}
                  aria-expanded={profileOpen}
                  aria-haspopup="menu"
                  aria-label="Open admin profile menu"
                  className="inline-flex items-center gap-2.5 rounded-xl border border-forest/15 bg-oat/70 px-2.5 py-1.5 text-left transition hover:border-forest hover:bg-oat"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-forest text-xs font-bold text-oat">
                    {(user?.fullName?.trim()?.[0] ?? "A").toUpperCase()}
                  </span>
                  <span className="hidden leading-tight sm:block">
                    <span className="block text-xs font-bold text-ink">
                      {user?.fullName ?? "Akshav Admin"}
                    </span>
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-terracotta">
                      {user?.role ?? "ADMIN"}
                    </span>
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-ink-muted transition-transform ${
                      profileOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {profileOpen && (
                  <div
                    role="menu"
                    aria-label="Admin profile and session controls"
                    className="absolute right-0 mt-2 w-72 origin-top-right overflow-hidden rounded-2xl border border-forest/15 bg-white shadow-xl"
                  >
                    {/* Admin Identity Summary */}
                    <div className="border-b border-forest/10 bg-oat/60 p-4">
                      <div className="flex items-start gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest text-sm font-bold text-oat">
                          <ShieldCheck className="h-5 w-5 text-terracotta" aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-sm font-bold text-ink">
                              {user?.fullName ?? "Akshav Admin"}
                            </p>
                            <span className="rounded-full bg-terracotta/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-terracotta">
                              {user?.role ?? "ADMIN"}
                            </span>
                          </div>
                          <p className="truncate text-xs text-ink-muted">{user?.email}</p>
                          {user?.phone && (
                            <p className="mt-0.5 text-[11px] text-ink-muted">+91 {user.phone}</p>
                          )}
                        </div>
                      </div>
                      <div className="mt-3 flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-[11px] text-ink-muted">
                        <span className="inline-flex items-center gap-1 font-medium text-forest">
                          <KeyRound className="h-3 w-3 text-terracotta" aria-hidden="true" />
                          {user?.permissions?.length ?? 0} Active Permissions
                        </span>
                        <span className="font-semibold text-emerald-700">Verified</span>
                      </div>
                    </div>

                    {/* Related Admin Shortcuts */}
                    <div className="border-b border-forest/10 p-2">
                      <Link
                        to="/admin"
                        role="menuitem"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-ink transition hover:bg-oat hover:text-forest"
                      >
                        <LayoutDashboard className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                        <span>Overview &amp; Session Status</span>
                      </Link>
                      <Link
                        to="/admin/notifications"
                        role="menuitem"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-ink transition hover:bg-oat hover:text-forest"
                      >
                        <span className="flex items-center gap-2.5">
                          <Bell className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                          <span>Notification Center</span>
                        </span>
                        {unreadCount > 0 && (
                          <span className="rounded-full bg-terracotta px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                            {unreadCount}
                          </span>
                        )}
                      </Link>
                      <Link
                        to="/admin/delivery-settings"
                        role="menuitem"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-ink transition hover:bg-oat hover:text-forest"
                      >
                        <Truck className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                        <span>Delivery &amp; Kitchen Controls</span>
                      </Link>
                      <Link
                        to="/admin/website-settings"
                        role="menuitem"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-ink transition hover:bg-oat hover:text-forest"
                      >
                        <Globe className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                        <span>Website &amp; Brand Settings</span>
                      </Link>
                    </div>

                    {/* Session Sign-Out Actions */}
                    <div className="space-y-1 p-2">
                      <button
                        type="button"
                        role="menuitem"
                        disabled={signingOut}
                        onClick={() => void handleLogout()}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-60"
                      >
                        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{signingOut ? "Signing out..." : "Sign Out"}</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        disabled={signingOut}
                        onClick={() => void handleLogoutAll()}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-1.5 text-[11px] font-medium text-ink-muted transition hover:bg-oat hover:text-ink disabled:opacity-60"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Sign Out All Devices</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Live Unread Admin Alerts Banner */}
        {unreadCount > 0 &&
          location.pathname !== "/admin/notifications" &&
          unreadAlerts.length > 0 && (
            <div className="px-4 pt-5 sm:px-6 lg:px-8">
              <div
                role="region"
                aria-label="Unread incoming order notifications"
                className="mx-auto max-w-7xl rounded-2xl border border-terracotta/30 bg-terracotta/10 p-4 shadow-sm"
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
            </div>
          )}

        {/* Active Admin Page Content */}
        <main className="flex-1 bg-oat">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
