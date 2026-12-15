import {
  ArrowLeft,
  Award,
  Bell,
  Heart,
  LogOut,
  MapPin,
  Package,
  ShieldCheck,
  User,
} from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useFavorites } from "../hooks/useFavorites";
import { useToast } from "../hooks/useToast";
import { Button } from "./ui";

interface CustomerAccountHeaderProps {
  addressCount?: number;
  hideMobileHeader?: boolean;
}

export default function CustomerAccountHeader({
  addressCount,
  hideMobileHeader = false,
}: CustomerAccountHeaderProps) {
  const { user, logout, logoutAll } = useAuth();
  const { totalCount: favoritesCount } = useFavorites();
  const { toast } = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const handleLogout = async () => {
    await logout();
    toast.success("You have been signed out.");
    navigate("/", { replace: true });
  };

  const handleLogoutAll = async () => {
    await logoutAll();
    toast.success("Signed out from all active devices.");
    navigate("/login", { replace: true });
  };

  const sections = [
    {
      key: "profile",
      to: "/account",
      label: "Profile & Security",
      icon: User,
      active: pathname === "/account" || pathname === "/profile",
    },
    {
      key: "addresses",
      to: "/account/addresses",
      label: "Delivery Addresses",
      icon: MapPin,
      badge: typeof addressCount === "number" ? addressCount : undefined,
      active: pathname.startsWith("/account/addresses") || pathname.startsWith("/addresses"),
    },
    {
      key: "orders",
      to: "/orders",
      label: "My Orders",
      icon: Package,
      active: pathname.startsWith("/orders") || pathname.startsWith("/account/orders"),
    },
    {
      key: "favorites",
      to: "/account/favorites",
      label: "Favourites",
      icon: Heart,
      badge: favoritesCount > 0 ? favoritesCount : undefined,
      active: pathname.startsWith("/account/favorites") || pathname.startsWith("/favorites"),
    },
    {
      key: "loyalty",
      to: "/account/loyalty",
      label: "Rewards & Referrals",
      icon: Award,
      active: pathname.startsWith("/account/loyalty") || pathname.startsWith("/loyalty"),
    },
    {
      key: "notifications",
      to: "/account/notifications",
      label: "Notifications",
      icon: Bell,
      active:
        pathname.startsWith("/account/notifications") || pathname.startsWith("/notifications"),
    },
  ];

  const activeSection = sections.find((item) => item.active) ?? sections[0];

  return (
    <div className={hideMobileHeader ? "hidden sm:block" : ""}>
      {/* Mobile Subpage Compact Back Header (Zomato-style drill-in) */}
      {!hideMobileHeader && (
        <div className="mb-2 flex items-center justify-between gap-3 border-b border-forest/10 pb-3 sm:hidden">
          <Link
            to="/account"
            className="inline-flex items-center gap-1.5 rounded-xl border border-forest/15 bg-white px-3 py-2 text-xs font-semibold text-forest shadow-sm transition active:scale-95"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Account</span>
          </Link>
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="truncate font-display text-lg font-bold text-ink">
              {activeSection.label}
            </h1>
            {typeof activeSection.badge === "number" && (
              <span className="shrink-0 rounded-full bg-terracotta/15 px-2 py-0.5 text-[11px] font-bold text-terracotta">
                {activeSection.badge}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Desktop Full Account Header & Section Tabs */}
      <div className="hidden border-b border-forest/10 pb-6 sm:block">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-forest/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-forest">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {user?.role ?? "CUSTOMER"} Account
            </span>
            <h1 className="mt-2 font-display text-3xl font-bold text-ink">
              {user?.fullName ?? "Customer Account"}
            </h1>
            <p className="mt-1 text-sm text-ink-muted">
              Manage your profile, contact details, delivery addresses, and password security.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<LogOut className="h-4 w-4" />}
              onClick={handleLogout}
            >
              Sign Out
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={handleLogoutAll}>
              Sign Out All Devices
            </Button>
          </div>
        </div>

        <nav className="mt-6 flex flex-wrap gap-2.5" aria-label="Account sections">
          {sections.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.key}
                to={item.to}
                aria-current={item.active ? "page" : undefined}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                  item.active
                    ? "bg-forest text-oat shadow-sm"
                    : "border border-forest/15 bg-white text-ink-muted hover:border-forest hover:text-forest"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.label}</span>
                {typeof item.badge === "number" && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold leading-none ${
                      item.active ? "bg-white/20 text-white" : "bg-terracotta/15 text-terracotta"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
