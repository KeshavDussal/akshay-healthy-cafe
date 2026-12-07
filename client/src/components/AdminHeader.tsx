import {
  Award,
  BarChart3,
  Bell,
  Boxes,
  FolderKanban,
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
import { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";
import { fetchAdminNotifications } from "../lib/notificationApi";
import { Button } from "./ui";

export default function AdminHeader() {
  const { user, logout, logoutAll } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);
  const [unreadAlerts, setUnreadAlerts] = useState(0);

  useEffect(() => {
    let active = true;
    fetchAdminNotifications({ onlyUnread: true })
      .then((res) => {
        if (active) setUnreadAlerts(res.unreadCount);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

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
          {unreadAlerts > 0 && (
            <span className="rounded-full bg-terracotta px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
              {unreadAlerts}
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
      </nav>
    </div>
  );
}
