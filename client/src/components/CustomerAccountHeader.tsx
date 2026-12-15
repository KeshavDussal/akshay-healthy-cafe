import { Award, Bell, Heart, LogOut, MapPin, Package, ShieldCheck, User } from "lucide-react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useFavorites } from "../hooks/useFavorites";
import { useToast } from "../hooks/useToast";
import { Button } from "./ui";

interface CustomerAccountHeaderProps {
  addressCount?: number;
}

export default function CustomerAccountHeader({ addressCount }: CustomerAccountHeaderProps) {
  const { user, logout, logoutAll } = useAuth();
  const { totalCount: favoritesCount } = useFavorites();
  const { toast } = useToast();
  const navigate = useNavigate();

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
        <NavLink to="/account" end className={tabClass}>
          <User className="h-4 w-4" aria-hidden="true" />
          Profile &amp; Security
        </NavLink>
        <NavLink to="/account/addresses" className={tabClass}>
          <MapPin className="h-4 w-4" aria-hidden="true" />
          Delivery Addresses
          {typeof addressCount === "number" && (
            <span className="rounded-full bg-terracotta/15 px-2 py-0.5 text-[11px] font-bold text-terracotta">
              {addressCount}
            </span>
          )}
        </NavLink>
        <NavLink to="/account/orders" className={tabClass}>
          <Package className="h-4 w-4" aria-hidden="true" />
          My Orders
        </NavLink>
        <NavLink to="/account/favorites" className={tabClass}>
          <Heart className="h-4 w-4" aria-hidden="true" />
          Favourites
          {favoritesCount > 0 && (
            <span className="rounded-full bg-terracotta/15 px-2 py-0.5 text-[11px] font-bold text-terracotta">
              {favoritesCount}
            </span>
          )}
        </NavLink>
        <NavLink to="/account/loyalty" className={tabClass}>
          <Award className="h-4 w-4" aria-hidden="true" />
          Rewards &amp; Referrals
        </NavLink>
        <NavLink to="/account/notifications" className={tabClass}>
          <Bell className="h-4 w-4" aria-hidden="true" />
          Notifications
        </NavLink>
      </nav>
    </div>
  );
}
