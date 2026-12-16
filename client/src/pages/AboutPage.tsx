import {
  ArrowRight,
  BadgeIndianRupee,
  Clock,
  HeartHandshake,
  Leaf,
  MapPin,
  ShieldCheck,
  Sparkles,
  Utensils,
} from "lucide-react";
import { Link } from "react-router-dom";
import SeoHead from "../components/SeoHead";
import { Button, Container } from "../components/ui";
import { useWebsiteSettings } from "../hooks/useWebsiteSettings";
import {
  buildBreadcrumbSchema,
  buildLocalAreaSummary,
  buildLocalRestaurantSchema,
} from "../lib/seo";

const PILLARS = [
  {
    icon: Leaf,
    title: "100% Honest, Wholesome Ingredients",
    description:
      "Every pizza crust is stone-baked with whole-wheat and ragi (zero maida). Smoothies are sweetened naturally with Medjool dates and ripe bananas—never refined sugar, artificial syrups, or ice dilution.",
  },
  {
    icon: ShieldCheck,
    title: "Strict Home-Kitchen Hygiene",
    description:
      "Prepared in small, made-to-order batches inside a sanitized kitchen using food-grade, tamper-evident packaging—so your meal arrives fresh, clean, and never batch-reheated.",
  },
  {
    icon: BadgeIndianRupee,
    title: "Cost-Effective Everyday Nutrition",
    description:
      "By operating as a focused home cloud kitchen without inflated dine-in overheads, we pass the savings directly to you—offering meals starting at ₹60 and daily smoothie plans from ₹59/day.",
  },
] as const;

const PROMISES = [
  "Zero Maida · Zero Refined Sugar · Zero Palm Oil",
  "Freshly prepared to order in small hygienic batches",
  "Transparent ingredient lists & nutrition macros",
  "Affordable single servings, monthly plans & bulk party pricing",
] as const;

export default function AboutPage() {
  const { settings } = useWebsiteSettings();

  return (
    <div className="bg-oat">
      <SeoHead
        title={`About ${settings.cafeName} — Hygienic Home Cloud Kitchen in Pune`}
        description={`Learn how ${settings.cafeName} crafts healthy, hygienic, zero-maida & cost-effective meals fresh to order in ${buildLocalAreaSummary(settings.serviceAreas)}.`}
        canonicalPath="/about"
        keywords="about Akshav Healthy Cafe, hygienic cloud kitchen Pune, healthy startup Pune"
        structuredData={[
          buildLocalRestaurantSchema(settings),
          buildBreadcrumbSchema([
            { name: "Home", path: "/" },
            { name: "About Us", path: "/about" },
          ]),
        ]}
      />
      {/* Hero Banner */}
      <section className="bg-forest text-oat">
        <Container size="xl" className="py-14 sm:py-20">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-oat/20 bg-white/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-oat">
              <Sparkles className="h-3.5 w-3.5 text-terracotta" aria-hidden="true" />
              Our Story · {settings.brandSubtitle}
            </span>
            <h1 className="mt-4 font-display text-3xl font-bold leading-tight tracking-tight sm:text-5xl">
              Healthy, hygienic, and cost-effective food—crafted like home.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-oat/85 sm:text-lg">
              {settings.cafeName} started with a simple mission: clean, nutritious eating should
              never require compromise on hygiene, taste, or your monthly budget. {settings.tagline}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/menu">
                <Button
                  variant="secondary"
                  size="lg"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Explore Fresh Menu
                </Button>
              </Link>
              <Link to="/contact">
                <Button
                  variant="outline"
                  size="lg"
                  className="border-oat/30 text-oat hover:bg-white/10 hover:text-white"
                >
                  Contact Our Kitchen
                </Button>
              </Link>
            </div>
          </div>
        </Container>
      </section>

      {/* Core Pillars */}
      <section className="py-14 sm:py-16">
        <Container size="xl">
          <div className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-widest text-terracotta">
              Why We Exist
            </span>
            <h2 className="mt-2 font-display text-2xl font-bold text-ink sm:text-3xl">
              Three promises behind every order
            </h2>
            <p className="mt-2 text-sm text-ink-muted sm:text-base">
              Built as a modern, lean food startup focused on long-term customer trust over
              shortcuts.
            </p>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <article
                  key={pillar.title}
                  className="rounded-3xl border border-forest/10 bg-white p-6 shadow-sm"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-forest/10 text-forest">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 font-display text-xl font-semibold text-ink">
                    {pillar.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                    {pillar.description}
                  </p>
                </article>
              );
            })}
          </div>
        </Container>
      </section>

      {/* Kitchen Standards & Services */}
      <section className="border-y border-forest/10 bg-white py-14 sm:py-16">
        <Container size="xl" className="grid gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-6">
            <span className="text-xs font-bold uppercase tracking-widest text-terracotta">
              Clean Kitchen Standards
            </span>
            <h2 className="mt-2 font-display text-2xl font-bold text-ink sm:text-3xl">
              Small-batch freshness you can see and trust
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-base">
              Unlike high-volume commercial kitchens that pre-cook hours ahead, we prepare every
              smoothie, brown-bread toast, sweet corn bowl, and millet-crust pizza fresh against
              active orders.
            </p>

            <ul className="mt-6 space-y-3">
              {PROMISES.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm font-medium text-ink">
                  <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-terracotta" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-6">
            <Link
              to="/menu"
              className="group rounded-2xl border border-forest/15 bg-oat/70 p-5 transition hover:border-forest hover:bg-oat"
            >
              <Utensils className="h-5 w-5 text-terracotta" aria-hidden="true" />
              <h3 className="mt-3 font-display text-lg font-semibold text-ink group-hover:text-forest">
                Daily Kitchen Menu
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                Healthy breakfasts, whole-wheat pizzas, dryfruit smoothies, and roasted snacks.
              </p>
            </Link>

            <Link
              to="/subscriptions"
              className="group rounded-2xl border border-forest/15 bg-oat/70 p-5 transition hover:border-forest hover:bg-oat"
            >
              <Clock className="h-5 w-5 text-terracotta" aria-hidden="true" />
              <h3 className="mt-3 font-display text-lg font-semibold text-ink group-hover:text-forest">
                Cost-Effective Plans
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                Monthly Banana Smoothie &amp; weekly breakfast/snack subscriptions for daily habits.
              </p>
            </Link>

            <Link
              to="/party-orders"
              className="group rounded-2xl border border-forest/15 bg-oat/70 p-5 transition hover:border-forest hover:bg-oat"
            >
              <HeartHandshake className="h-5 w-5 text-terracotta" aria-hidden="true" />
              <h3 className="mt-3 font-display text-lg font-semibold text-ink group-hover:text-forest">
                Party &amp; Team Catering
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                Special bulk rates for 10–50 guests—wholesome spreads for offices &amp;
                celebrations.
              </p>
            </Link>

            <div className="rounded-2xl border border-forest/15 bg-oat/70 p-5">
              <MapPin className="h-5 w-5 text-terracotta" aria-hidden="true" />
              <h3 className="mt-3 font-display text-lg font-semibold text-ink">
                Local Kitchen Reach
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                Serving {settings.serviceAreas.slice(0, 4).join(", ")} with{" "}
                {settings.estimatedDeliveryMins} delivery &amp; self-pickup.
              </p>
            </div>
          </div>
        </Container>
      </section>
    </div>
  );
}
