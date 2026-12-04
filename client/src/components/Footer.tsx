import {
  Facebook,
  Instagram,
  Leaf,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Youtube,
} from "lucide-react";
import { Link } from "react-router-dom";

export default function Footer() {
  return (
    <footer className="border-t border-forest/10 bg-forest-dark text-oat">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-4 lg:px-8">
        <div className="md:col-span-1">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-terracotta text-white">
              <Leaf className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="font-display text-lg font-semibold">Akshav Healthy Cafe</span>
          </div>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-oat/75">
            Small-batch home cloud kitchen preparing wholesome breakfasts, zero-maida pizzas,
            protein shakes, and A2 ghee roasted snacks fresh to order.
          </p>

          <div className="mt-5 flex items-center gap-2.5" aria-label="Social media links">
            <a
              href="https://instagram.com"
              target="_blank"
              rel="noreferrer"
              aria-label="Follow Akshav Healthy Cafe on Instagram"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-oat/15 bg-white/5 text-oat/85 transition hover:border-terracotta hover:bg-terracotta hover:text-white"
            >
              <Instagram className="h-4 w-4" aria-hidden="true" />
            </a>
            <a
              href="https://facebook.com"
              target="_blank"
              rel="noreferrer"
              aria-label="Follow Akshav Healthy Cafe on Facebook"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-oat/15 bg-white/5 text-oat/85 transition hover:border-terracotta hover:bg-terracotta hover:text-white"
            >
              <Facebook className="h-4 w-4" aria-hidden="true" />
            </a>
            <a
              href="https://youtube.com"
              target="_blank"
              rel="noreferrer"
              aria-label="Watch Akshav Healthy Cafe kitchen stories on YouTube"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-oat/15 bg-white/5 text-oat/85 transition hover:border-terracotta hover:bg-terracotta hover:text-white"
            >
              <Youtube className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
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
            Contact Us
          </h3>
          <ul className="mt-3 space-y-2.5 text-sm text-oat/80">
            <li>
              <a
                href="tel:+919876543210"
                className="inline-flex items-center gap-2 hover:text-white"
              >
                <Phone className="h-4 w-4 text-terracotta" aria-hidden="true" />
                +91 98765 43210
              </a>
            </li>
            <li>
              <a
                href="mailto:hello@akshavhealthycafe.com"
                className="inline-flex items-center gap-2 hover:text-white"
              >
                <Mail className="h-4 w-4 text-terracotta" aria-hidden="true" />
                hello@akshavhealthycafe.com
              </a>
            </li>
            <li className="flex items-start gap-2 text-oat/75">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-terracotta" aria-hidden="true" />
              <span>12th Main, HAL 2nd Stage, Indiranagar, Bengaluru 560038</span>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-terracotta">
            Kitchen Hours &amp; Quick Help
          </h3>
          <p className="mt-3 text-sm text-oat/85">7:30 AM – 10:30 PM Daily</p>
          <p className="mt-1 text-xs text-oat/70">
            Fresh preparation takes 20–30 mins. Party &amp; bulk orders welcome with advance notice.
          </p>
          <a
            href="https://wa.me/919876543210"
            target="_blank"
            rel="noreferrer"
            className="mt-4 inline-flex items-center gap-2 rounded-lg border border-oat/20 px-4 py-2 text-xs font-semibold text-oat transition hover:bg-oat hover:text-forest-dark"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            WhatsApp Kitchen Desk
          </a>
        </div>
      </div>

      <div className="border-t border-oat/10 py-4 text-center text-xs text-oat/60">
        &copy; 2026 Akshav Healthy Cafe. Prepared fresh in our home cloud kitchen.
      </div>
    </footer>
  );
}
