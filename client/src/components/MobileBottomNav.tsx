import { Home, Package, ShoppingBag, User, UtensilsCrossed } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useCart } from "../hooks/useCart";

interface BottomTab {
  key: string;
  label: string;
  to: string;
  active: boolean;
  badgeCount?: number;
}

export default function MobileBottomNav() {
  const { pathname } = useLocation();
  const { isAuthenticated, user } = useAuth();
  const { cart } = useCart();

  const firstName = user?.fullName.split(" ")[0] ?? "Account";

  const isHomeActive = pathname === "/";
  const isMenuActive =
    pathname.startsWith("/menu") ||
    pathname.startsWith("/categories") ||
    pathname.startsWith("/products");
  const isCartActive = pathname.startsWith("/cart") || pathname.startsWith("/checkout");
  const isOrdersActive =
    pathname.startsWith("/orders") || pathname.startsWith("/account/orders");
  const isAccountActive =
    !isOrdersActive &&
    (pathname.startsWith("/account") ||
      pathname.startsWith("/profile") ||
      pathname.startsWith("/addresses") ||
      pathname.startsWith("/loyalty") ||
      pathname.startsWith("/notifications") ||
      pathname.startsWith("/favorites") ||
      pathname.startsWith("/login") ||
      pathname.startsWith("/register"));

  const tabs: BottomTab[] = [
    { key: "home", label: "Home", to: "/", active: isHomeActive },
    { key: "menu", label: "Menu", to: "/menu", active: isMenuActive },
    {
      key: "cart",
      label: "Cart",
      to: "/cart",
      active: isCartActive,
      badgeCount: cart.totalQuantity,
    },
    { key: "orders", label: "Orders", to: "/orders", active: isOrdersActive },
    {
      key: "account",
      label: isAuthenticated ? firstName : "Sign In",
      to: isAuthenticated ? "/account" : "/login",
      active: isAccountActive,
    },
  ];

  const renderIcon = (key: string, active: boolean) => {
    const iconClass = `h-5 w-5 transition-transform ${active ? "scale-105" : ""}`;
    switch (key) {
      case "home":
        return <Home className={iconClass} aria-hidden="true" />;
      case "menu":
        return <UtensilsCrossed className={iconClass} aria-hidden="true" />;
      case "cart":
        return <ShoppingBag className={iconClass} aria-hidden="true" />;
      case "orders":
        return <Package className={iconClass} aria-hidden="true" />;
      default:
        return <User className={iconClass} aria-hidden="true" />;
    }
  };

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-forest/15 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_24px_rgba(27,32,28,0.08)] backdrop-blur-md md:hidden"
    >
      <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-center px-1">
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            to={tab.to}
            aria-current={tab.active ? "page" : undefined}
            className={`group flex flex-col items-center justify-center gap-1 rounded-xl py-1 text-[11px] leading-none transition active:scale-95 ${
              tab.active ? "font-bold text-forest" : "font-medium text-ink-muted hover:text-forest"
            }`}
          >
            <span
              className={`relative inline-flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                tab.active ? "bg-forest/12 text-forest" : "group-hover:bg-forest/5"
              }`}
            >
              {renderIcon(tab.key, tab.active)}
              {tab.badgeCount !== undefined && tab.badgeCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-terracotta px-1 py-0.5 text-[10px] font-bold leading-none text-white shadow-sm">
                  {tab.badgeCount > 99 ? "99+" : tab.badgeCount}
                </span>
              )}
            </span>
            <span className="max-w-[64px] truncate">{tab.label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
