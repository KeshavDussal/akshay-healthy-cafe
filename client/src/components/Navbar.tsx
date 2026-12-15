import {
  Award,
  Bell,
  ChevronDown,
  Heart,
  Leaf,
  LogOut,
  MapPin,
  Menu,
  Package,
  ShoppingBag,
  User,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useCart } from "../hooks/useCart";
import { useFavorites } from "../hooks/useFavorites";
import { useToast } from "../hooks/useToast";
import { useWebsiteSettings } from "../hooks/useWebsiteSettings";
import { fetchCustomerNotifications } from "../lib/notificationApi";

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const { user, isAuthenticated, logout } = useAuth();
  const { cart } = useCart();
  const { totalCount: favoritesCount } = useFavorites();
  const { toast } = useToast();
  const { settings } = useWebsiteSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  const firstName = user?.fullName.split(" ")[0] ?? "Account";
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    setMobileOpen(false);
    setAccountOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!accountOpen && !mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAccountOpen(false);
        setMobileOpen(false);
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      if (
        accountOpen &&
        accountMenuRef.current &&
        !accountMenuRef.current.contains(e.target as Node)
      ) {
        setAccountOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mousedown", onMouseDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mousedown", onMouseDown);
    };
  }, [accountOpen, mobileOpen]);

  useEffect(() => {
    if (!isAuthenticated) {
      setUnreadCount(0);
      return;
    }
    let active = true;
    const loadUnread = () => {
      fetchCustomerNotifications({ page: 1, limit: 1, filter: "UNREAD" })
        .then((r) => {
          if (active) setUnreadCount(r.unreadCount);
        })
        .catch(() => undefined);
    };

    loadUnread();
    const intervalId = window.setInterval(loadUnread, 15000);
    window.addEventListener("focus", loadUnread);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", loadUnread);
    };
  }, [isAuthenticated, location.pathname]);

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `whitespace-nowrap text-sm font-medium transition-colors ${
      isActive
        ? "font-semibold text-forest underline decoration-terracotta decoration-2 underline-offset-8"
        : "text-ink-muted hover:text-forest"
    }`;

  const mobileLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium transition-colors ${
      isActive ? "font-semibold text-forest" : "text-ink-muted hover:text-forest"
    }`;

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    setAccountOpen(false);
    toast.success("Signed out successfully.");
    navigate("/");
  };

  return (
    <header className="sticky top-0 z-40 border-b border-forest/10 bg-oat/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <Link to="/" className="flex shrink-0 items-center gap-2.5">
          {settings.logoUrl ? (
            <img
              src={settings.logoUrl}
              alt={settings.cafeName}
              className="h-9 w-9 shrink-0 rounded-lg border border-forest/15 bg-white object-cover"
            />
          ) : (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-forest text-oat">
              <Leaf className="h-5 w-5" aria-hidden="true" />
            </span>
          )}
          <div className="leading-none">
            <span className="block whitespace-nowrap font-display text-base font-semibold tracking-tight text-forest sm:text-lg">
              {settings.cafeName}
            </span>
            <span className="mt-1 block whitespace-nowrap text-[10px] font-semibold uppercase tracking-wider text-terracotta">
              {settings.brandSubtitle}
            </span>
          </div>
        </Link>

        {/* Primary Customer Navigation */}
        <nav className="hidden items-center gap-6 lg:flex" aria-label="Customer Navigation">
          <NavLink to="/" end className={linkClass}>
            Home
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
          <NavLink to="/about" className={linkClass}>
            About Us
          </NavLink>
          <NavLink to="/contact" className={linkClass}>
            Contact
          </NavLink>
        </nav>

        {/* Right Utility Actions */}
        <div className="hidden shrink-0 items-center gap-2.5 lg:flex">
          <Link
            to="/cart"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-forest/15 bg-white px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-forest hover:text-forest"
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
              <Link
                to="/account/notifications"
                aria-label="Notifications"
                className="relative inline-flex h-8 w-8 items-center justify-center rounded-full border border-forest/15 bg-white text-ink transition-colors hover:border-forest hover:text-forest"
              >
                <Bell className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 rounded-full bg-terracotta px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                    {unreadCount}
                  </span>
                )}
              </Link>

              <div className="relative" ref={accountMenuRef}>
                <button
                  type="button"
                  onClick={() => setAccountOpen((prev) => !prev)}
                  aria-expanded={accountOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-forest/15 bg-white px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-forest hover:text-forest"
                >
                  <User className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                  <span>{firstName}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-ink-muted transition-transform ${
                      accountOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {accountOpen && (
                  <div
                    role="menu"
                    aria-label="Customer account menu"
                    className="absolute right-0 mt-2 w-56 origin-top-right overflow-hidden rounded-2xl border border-forest/15 bg-white p-1.5 shadow-xl"
                  >
                    <div className="border-b border-forest/10 px-3 py-2">
                      <p className="truncate text-xs font-bold text-ink">{user?.fullName}</p>
                      <p className="truncate text-[11px] text-ink-muted">{user?.email}</p>
                    </div>
                    <div className="py-1">
                      <Link
                        to="/account"
                        role="menuitem"
                        className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-ink transition hover:bg-oat hover:text-forest"
                      >
                        <User className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                        <span>My Account</span>
                      </Link>
                      <Link
                        to="/orders"
                        role="menuitem"
                        className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-ink transition hover:bg-oat hover:text-forest"
                      >
                        <Package className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                        <span>My Orders</span>
                      </Link>
                      <Link
                        to="/account/favorites"
                        role="menuitem"
                        className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-ink transition hover:bg-oat hover:text-forest"
                      >
                        <span className="flex items-center gap-2">
                          <Heart className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                          <span>My Favourites</span>
                        </span>
                        {favoritesCount > 0 && (
                          <span className="rounded-full bg-terracotta/15 px-1.5 py-0.5 text-[10px] font-bold text-terracotta">
                            {favoritesCount}
                          </span>
                        )}
                      </Link>
                      <Link
                        to="/account/addresses"
                        role="menuitem"
                        className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-ink transition hover:bg-oat hover:text-forest"
                      >
                        <MapPin className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                        <span>Delivery Addresses</span>
                      </Link>
                      <Link
                        to="/account/loyalty"
                        role="menuitem"
                        className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-ink transition hover:bg-oat hover:text-forest"
                      >
                        <Award className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                        <span>Loyalty &amp; Rewards</span>
                      </Link>
                    </div>
                    <div className="border-t border-forest/10 pt-1">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-50"
                      >
                        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-forest/15 bg-white px-3.5 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-forest hover:text-forest"
            >
              <User className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
              <span>Sign In</span>
            </Link>
          )}

          <Link
            to="/menu"
            className="whitespace-nowrap rounded-lg bg-forest px-4 py-2 text-sm font-semibold text-oat transition hover:bg-forest-dark"
          >
            Order Now
          </Link>
        </div>

        {/* Mobile Menu Trigger */}
        <div className="flex items-center gap-2 lg:hidden">
          {isAuthenticated && (
            <Link
              to="/account/notifications"
              aria-label="Notifications"
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg border border-forest/15 bg-white text-forest md:hidden"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 rounded-full bg-terracotta px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                  {unreadCount}
                </span>
              )}
            </Link>
          )}
          <Link
            to="/cart"
            aria-label="Shopping Cart"
            className="relative hidden h-10 w-10 items-center justify-center rounded-lg border border-forest/15 bg-white text-forest md:inline-flex"
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            {cart.totalQuantity > 0 && (
              <span className="absolute -right-1 -top-1 rounded-full bg-terracotta px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                {cart.totalQuantity}
              </span>
            )}
          </Link>
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-forest/15 bg-white text-forest"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-forest/10 bg-oat px-4 py-4 lg:hidden">
          <nav className="flex flex-col gap-3" aria-label="Mobile Navigation">
            <NavLink to="/" end className={mobileLinkClass} onClick={() => setMobileOpen(false)}>
              Home
            </NavLink>
            <NavLink to="/menu" className={mobileLinkClass} onClick={() => setMobileOpen(false)}>
              Menu &amp; Categories
            </NavLink>
            <NavLink
              to="/subscriptions"
              className={mobileLinkClass}
              onClick={() => setMobileOpen(false)}
            >
              Subscriptions
            </NavLink>
            <NavLink
              to="/party-orders"
              className={mobileLinkClass}
              onClick={() => setMobileOpen(false)}
            >
              Party Orders
            </NavLink>
            <NavLink to="/about" className={mobileLinkClass} onClick={() => setMobileOpen(false)}>
              About Us
            </NavLink>
            <NavLink to="/contact" className={mobileLinkClass} onClick={() => setMobileOpen(false)}>
              Contact Us
            </NavLink>
            <NavLink to="/cart" className={mobileLinkClass} onClick={() => setMobileOpen(false)}>
              Shopping Cart{cart.totalQuantity > 0 ? ` (${cart.totalQuantity})` : ""}
            </NavLink>

            {isAuthenticated ? (
              <div className="mt-1 flex flex-col gap-2.5 border-t border-forest/10 pt-3">
                <NavLink
                  to="/account/notifications"
                  className={mobileLinkClass}
                  onClick={() => setMobileOpen(false)}
                >
                  Notifications{unreadCount > 0 ? ` (${unreadCount})` : ""}
                </NavLink>
                <NavLink
                  to="/orders"
                  className={mobileLinkClass}
                  onClick={() => setMobileOpen(false)}
                >
                  My Orders
                </NavLink>
                <NavLink
                  to="/account/favorites"
                  className={mobileLinkClass}
                  onClick={() => setMobileOpen(false)}
                >
                  My Favourites{favoritesCount > 0 ? ` (${favoritesCount})` : ""}
                </NavLink>
                <NavLink
                  to="/account"
                  className={mobileLinkClass}
                  onClick={() => setMobileOpen(false)}
                >
                  My Account ({firstName})
                </NavLink>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="text-left text-sm font-semibold text-red-700"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <div className="flex gap-2 border-t border-forest/10 pt-3">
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
