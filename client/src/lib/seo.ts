import type { Product } from "../types/storefront";
import type { PublicWebsiteSettings } from "../types/websiteSettings";

export const DEFAULT_SITE_URL = "https://akshavhealthycafe.com";

export function getSiteOrigin(): string {
  if (typeof window !== "undefined" && window.location.origin) {
    if (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") {
      return DEFAULT_SITE_URL;
    }
    return window.location.origin;
  }
  return DEFAULT_SITE_URL;
}

export function resolveAbsoluteUrl(pathOrUrl: string | null | undefined): string {
  const origin = getSiteOrigin();
  if (!pathOrUrl) return `${origin}/images/hero-avocado-toast.jpg`;
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return `${origin}${pathOrUrl.startsWith("/") ? "" : "/"}${pathOrUrl}`;
}

export function buildLocalAreaSummary(serviceAreas: string[]): string {
  const cleaned = serviceAreas.map((s) => s.trim()).filter(Boolean);
  if (cleaned.length === 0) return "Pune";
  return `${cleaned.join(", ")} & across Pune`;
}

export function buildLocalRestaurantSchema(settings: PublicWebsiteSettings) {
  const origin = getSiteOrigin();
  const sameAs = [
    settings.socialLinks.instagramUrl,
    settings.socialLinks.facebookUrl,
    settings.socialLinks.youtubeUrl,
  ].filter((url): url is string => Boolean(url && /^https?:\/\//i.test(url)));

  const localAreas = settings.serviceAreas
    .map((a) => a.trim())
    .filter(Boolean)
    .map((area) => ({
      "@type": "Place",
      name: area.toLowerCase().includes("pune") ? area : `${area}, Pune`,
    }));

  return {
    "@context": "https://schema.org",
    "@type": ["Restaurant", "FoodEstablishment"],
    "@id": `${origin}/#restaurant`,
    name: settings.cafeName,
    description: settings.tagline,
    url: origin,
    telephone: settings.contactPhone,
    email: settings.contactEmail,
    image: resolveAbsoluteUrl("/images/hero-avocado-toast.jpg"),
    logo: resolveAbsoluteUrl(settings.logoUrl || "/images/hero-avocado-toast.jpg"),
    priceRange: "₹",
    servesCuisine: [
      "Healthy Food",
      "Healthy Breakfast",
      "Whole-Wheat Pizza",
      "Fresh Salads",
      "Fruit Salads",
      "Smoothies",
      "Healthy Snacks",
    ],
    acceptsReservations: false,
    hasMenu: `${origin}/menu`,
    address: {
      "@type": "PostalAddress",
      streetAddress: settings.contactAddress,
      addressLocality: "Pune",
      addressRegion: "Maharashtra",
      addressCountry: "IN",
    },
    areaServed: [
      ...localAreas,
      {
        "@type": "City",
        name: "Pune",
      },
    ],
    sameAs,
  };
}

export function buildWebSiteSchema(settings: PublicWebsiteSettings) {
  const origin = getSiteOrigin();
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${origin}/#website`,
    name: `${settings.cafeName} — Pune`,
    url: origin,
    potentialAction: {
      "@type": "SearchAction",
      target: `${origin}/menu?search={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };
}

export function buildBreadcrumbSchema(items: Array<{ name: string; path: string }>) {
  const origin = getSiteOrigin();
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: `${origin}${item.path.startsWith("/") ? "" : "/"}${item.path}`,
    })),
  };
}

export function buildProductSchema(product: Product, settings: PublicWebsiteSettings) {
  const origin = getSiteOrigin();
  const defaultVariant =
    product.variants.find((v) => v.isDefault && v.isAvailable) ??
    product.variants.find((v) => v.isAvailable) ??
    product.variants[0];
  const price =
    defaultVariant?.discountedPrice ??
    defaultVariant?.price ??
    product.discountedPrice ??
    product.basePrice;

  const nutrition: Record<string, string> = {};
  if (product.calories !== null) nutrition.calories = `${product.calories} calories`;
  if (product.proteinGrams !== null) nutrition.proteinContent = `${product.proteinGrams} g`;

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    image: [resolveAbsoluteUrl(product.imageUrl)],
    sku: product.slug,
    category: product.category.name,
    brand: {
      "@type": "Brand",
      name: settings.cafeName,
    },
    offers: {
      "@type": "Offer",
      url: `${origin}/products/${product.slug}`,
      priceCurrency: "INR",
      price: String(price),
      availability: product.isAvailable
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      areaServed: {
        "@type": "City",
        name: "Pune",
      },
    },
    ...(Object.keys(nutrition).length > 0
      ? {
          nutrition: {
            "@type": "NutritionInformation",
            ...nutrition,
          },
        }
      : {}),
  };
}
