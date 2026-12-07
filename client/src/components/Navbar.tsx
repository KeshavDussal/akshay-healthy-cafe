import { Bell, Leaf, LogOut, Menu, Package, ShoppingBag, User, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useCart } from "../hooks/useCart";
import { useToast } from "../hooks/useToast";
import { useWebsiteSettings } from "../hooks/useWebsiteSettings";
import { fetchAdminNotifications, fetchCustomerNotifications } from "../lib/notificationApi";

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, isAuthenticated, hasRole, logout } = useAuth();
  const { cart } = useCart();
  const { toast } = useToast();
  const { settings } = useWebsiteSettings();
  const navigate = useNavigate();
  const location = useLocation();

  const firstName = user?.fullName.split(" ")[0] ?? "Account";
  const [unreadCount, setUnreadCount] = useState(0);

  const isAdminSession = hasRole("ADMIN");
  const notificationLink = isAdminSession ? "/admin/notifications" : "/account/notifications";

  useEffect(() => {
    if (!isAuthenticated) {
      setUnreadCount(0);
      return;
    }
    let active = true;
    const loadUnread = () => {
      const loader = isAdminSession
        ? fetchAdminNotifications({ onlyUnread: true }).then((r) => r.unreadCount)
        : fetchCustomerNotifications({ page: 1, limit: 1, filter: "UNREAD" }).then(
            (r) => r.unreadCount
          );
      loader
        .then((count) => {
          if (active) setUnreadCount(count);
        })
        .catch(() => undefined);
    };

    loadUnread();
    const intervalId = window.setInterval(loadUnread, 10000);
    window.addEventListener("focus", loadUnread);
    window.addEventListener("akshav:admin-notifications-changed", loadUnread);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", loadUnread);
      window.removeEventListener("akshav:admin-notifications-changed", loadUnread);
    };
  }, [isAuthenticated, isAdminSession, location.pathname]);

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium transition-colors ${
      isActive ? "font-semibold text-forest" : "text-ink-muted hover:text-forest"
    }`;

  const handleLogout = async () => {
    const wasAdminRoute = location.pathname.startsWith("/admin");
    await logout();
    setMobileOpen(false);
    toast.success("Signed out successfully.");
    navigate(wasAdminRoute ? "/admin/login" : "/");
  };

  return (
    <header className="sticky top-0 z-40 border-b border-forest/10 bg-oat/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5">
          {settings.logoUrl ? (
            <img
              src={settings.logoUrl}
              alt={settings.cafeName}
              className="h-9 w-9 rounded-lg border border-forest/15 bg-white object-cover"
            />
          ) : (
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-forest text-oat">
              <Leaf className="h-5 w-5" aria-hidden="true" />
            </span>
          )}
          <div className="leading-tight">
            <span className="block font-display text-lg font-semibold tracking-tight text-forest">
              {settings.cafeName}
            </span>
            <span className="block text-[11px] font-medium uppercase tracking-wider text-terracotta">
              {settings.brandSubtitle}
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-7 md:flex" aria-label="Customer Navigation">
          <NavLink to="/" end className={linkClass}>
            Home
          </NavLink>
          <NavLink to="/categories" className={linkClass}>
            Categories
          </NavLink>
          <NavLink to="/menu" className={linkClass}>
            Menu
          </NavLink>
          <NavLink to="/subscriptions" className={linkClass}>
            Subscriptions
          </NavLink>
          <NavLink to="/party-orders" className={linkClass}>
            Party Orders
          </NavLink>
          <a href="/#delivery" className="text-sm font-medium text-ink-muted hover:text-forest">
            Delivery Info
          </a>
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          <Link
            to="/cart"
            className="inline-flex items-center gap-1.5 rounded-full border border-forest/15 bg-white px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-forest hover:text-forest"
          >
            <ShoppingBag className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
            <span>Cart</span>
            {cart.totalQuantity > 0 && (
              <span className="rounded-full bg-terracotta px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                {cart.totalQuantity}
              </span>
            )}
          </Link>

          {isAuthenticated ? (
            <>
              {hasRole("ADMIN") && (
                <Link
                  to="/admin"
                  className="rounded-full border border-terracotta/30 bg-terracotta/10 px-3 py-1.5 text-xs font-semibold text-terracotta transition hover:bg-terracotta hover:text-white"
                >
                  Admin
                </Link>
              )}
              <Link
                to={notificationLink}
                aria-label="Notifications"
                className="relative inline-flex items-center gap-1 rounded-full border border-forest/15 bg-white px-2.5 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-forest hover:text-forest"
              >
                <Bell className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="rounded-full bg-terracotta px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                    {unreadCount}
                  </span>
                )}
              </Link>
              <Link
                to="/orders"
                className="inline-flex items-center gap-1.5 rounded-full border border-forest/15 bg-white px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-forest hover:text-forest"
              >
                <Package className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                Orders
              </Link>
              <Link
                to="/account"
                className="inline-flex items-center gap-1.5 rounded-full border border-forest/15 bg-white px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-forest hover:text-forest"
              >
                <User className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                {firstName}
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                aria-label="Sign out"
                className="inline-flex items-center gap-1 rounded-full border border-forest/15 bg-white px-2.5 py-1.5 text-xs font-medium text-ink-muted transition hover:border-red-300 hover:text-red-700"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 rounded-full border border-forest/15 bg-white px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-forest hover:text-forest"
              >
                <User className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                Sign In
              </Link>
              <Link
                to="/register"
                className="rounded-full border border-forest/20 bg-forest/5 px-3 py-1.5 text-xs font-semibold text-forest transition hover:bg-forest hover:text-oat"
              >
                Sign Up
              </Link>
            </>
          )}

          <Link
            to="/menu"
            className="rounded-lg bg-forest px-4 py-2 text-sm font-semibold text-oat transition hover:bg-forest-dark"
          >
            Order Now
          </Link>
        </div>

        <button
          type="button"
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-forest/15 bg-white text-forest md:hidden"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((prev) => !prev)}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-forest/10 bg-oat px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-3" aria-label="Mobile Navigation">
            <NavLink to="/" end className={linkClass} onClick={() => setMobileOpen(false)}>
              Home
            </NavLink>
            <NavLink to="/categories" className={linkClass} onClick={() => setMobileOpen(false)}>
              Categories
            </NavLink>
            <NavLink to="/menu" className={linkClass} onClick={() => setMobileOpen(false)}>
              Menu &amp; Catalogue
            </NavLink>
            <NavLink to="/subscriptions" className={linkClass} onClick={() => setMobileOpen(false)}>
              Subscriptions
            </NavLink>
            <NavLink to="/party-orders" className={linkClass} onClick={() => setMobileOpen(false)}>
              Party Orders
            </NavLink>
            <NavLink to="/cart" className={linkClass} onClick={() => setMobileOpen(false)}>
              Shopping Cart{cart.totalQuantity > 0 ? ` (${cart.totalQuantity})` : ""}
            </NavLink>
            <a
              href="/#delivery"
              className="text-sm font-medium text-ink-muted hover:text-forest"
              onClick={() => setMobileOpen(false)}
            >
              Delivery Info
            </a>

            {isAuthenticated ? (
              <>
                <NavLink
                  to={notificationLink}
                  className={linkClass}
                  onClick={() => setMobileOpen(false)}
                >
                  Notifications{unreadCount > 0 ? ` (${unreadCount})` : ""}
                </NavLink>
                <NavLink to="/orders" className={linkClass} onClick={() => setMobileOpen(false)}>
                  My Orders
                </NavLink>
                <NavLink to="/account" className={linkClass} onClick={() => setMobileOpen(false)}>
                  My Account ({firstName})
                </NavLink>
                {hasRole("ADMIN") && (
                  <NavLink to="/admin" className={linkClass} onClick={() => setMobileOpen(false)}>
                    Admin Dashboard
                  </NavLink>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="text-left text-sm font-semibold text-red-700"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <div className="flex gap-2 pt-1">
                <Link
                  to="/login"
                  className="flex-1 rounded-lg border border-forest/20 bg-white px-3 py-2 text-center text-sm font-semibold text-forest"
                  onClick={() => setMobileOpen(false)}
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="flex-1 rounded-lg border border-forest bg-forest/10 px-3 py-2 text-center text-sm font-semibold text-forest"
                  onClick={() => setMobileOpen(false)}
                >
                  Sign Up
                </Link>
              </div>
            )}

            <Link
              to="/menu"
              className="mt-1 inline-flex items-center justify-center rounded-lg bg-forest px-4 py-2.5 text-sm font-semibold text-oat"
              onClick={() => setMobileOpen(false)}
            >
              Order Now
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
