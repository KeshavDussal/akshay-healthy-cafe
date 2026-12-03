import { Leaf, MessageCircle } from "lucide-react";
import { Link } from "react-router-dom";

export default function Footer() {
  return (
    <footer className="border-t border-forest/10 bg-forest-dark text-oat">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-3 lg:px-8">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-terracotta text-white">
              <Leaf className="h-4 w-4" />
            </span>
            <span className="font-display text-lg font-semibold">Akshav Healthy Cafe</span>
          </div>
          <p className="mt-3 max-w-xs text-sm text-oat/75">
            Small-batch home cloud kitchen preparing wholesome breakfasts, zero-maida pizzas,
            protein shakes, and A2 ghee roasted snacks fresh to order.
          </p>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-terracotta">
            Explore
          </h3>
          <ul className="mt-3 space-y-2 text-sm text-oat/80">
            <li>
              <Link to="/" className="hover:text-white">
                Home
              </Link>
            </li>
            <li>
              <Link to="/menu" className="hover:text-white">
                Full Menu &amp; Catalogue
              </Link>
            </li>
            <li>
              <Link to="/menu?special=true" className="hover:text-white">
                Today&apos;s Specials
              </Link>
            </li>
            <li>
              <a href="/#delivery" className="hover:text-white">
                Delivery Zones &amp; Timings
              </a>
            </li>
            <li>
              <Link to="/dev/components" className="hover:text-white">
                UI Components Preview
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-terracotta">
            Kitchen Desk
          </h3>
          <p className="mt-3 text-sm text-oat/80">7:30 AM – 10:30 PM Daily</p>
          <p className="mt-1 text-sm text-oat/75">Indiranagar · Koramangala · HSR Layout</p>
          <a
            href="https://wa.me/919876543210"
            target="_blank"
            rel="noreferrer"
            className="mt-4 inline-flex items-center gap-2 rounded-lg border border-oat/20 px-4 py-2 text-xs font-semibold text-oat transition hover:bg-oat hover:text-forest-dark"
          >
            <MessageCircle className="h-4 w-4" />
            WhatsApp Kitchen Desk
          </a>
        </div>
      </div>

      <div className="border-t border-oat/10 py-4 text-center text-xs text-oat/60">
        &copy; 2026 Akshav Healthy Cafe. Built fresh one module at a time.
      </div>
    </footer>
  );
}
