import { Leaf, Menu, ShoppingBag, User, X } from "lucide-react";
import { useState } from "react";
import { Link, NavLink } from "react-router-dom";

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium transition-colors ${
      isActive ? "font-semibold text-forest" : "text-ink-muted hover:text-forest"
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-forest/10 bg-oat/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-forest text-oat">
            <Leaf className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="leading-tight">
            <span className="block font-display text-lg font-semibold tracking-tight text-forest">
              Akshav Healthy Cafe
            </span>
            <span className="block text-[11px] font-medium uppercase tracking-wider text-terracotta">
              Home Cloud Kitchen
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
          <span className="cursor-not-allowed text-sm text-ink-muted/60" title="Coming in V2">
            Subscriptions
          </span>
          <span className="cursor-not-allowed text-sm text-ink-muted/60" title="Coming in V2">
            Party Orders
          </span>
          <a href="/#delivery" className="text-sm font-medium text-ink-muted hover:text-forest">
            Delivery Info
          </a>
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <span
            className="inline-flex items-center gap-1.5 rounded-full border border-forest/15 bg-white px-3 py-1.5 text-xs font-medium text-ink-muted"
            title="Cart & Checkout will be built next in V1"
          >
            <ShoppingBag className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
            Cart (Next)
          </span>
          <Link
            to="/account"
            className="inline-flex items-center gap-1.5 rounded-full border border-forest/15 bg-white px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-forest hover:text-forest"
          >
            <User className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
            Account
          </Link>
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
            <a
              href="/#delivery"
              className="text-sm font-medium text-ink-muted hover:text-forest"
              onClick={() => setMobileOpen(false)}
            >
              Delivery Info
            </a>
            <NavLink to="/account" className={linkClass} onClick={() => setMobileOpen(false)}>
              Account
            </NavLink>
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
