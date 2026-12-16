import { useEffect } from "react";
import { getSiteOrigin, resolveAbsoluteUrl } from "../lib/seo";

interface SeoHeadProps {
  title: string;
  description: string;
  canonicalPath?: string;
  keywords?: string;
  image?: string | null;
  ogType?: "website" | "restaurant" | "product" | "article";
  noIndex?: boolean;
  structuredData?: Record<string, unknown> | Array<Record<string, unknown>>;
}

function upsertMetaTag(attrName: "name" | "property", attrValue: string, content: string) {
  if (typeof document === "undefined") return;
  let tag = document.head.querySelector<HTMLMetaElement>(`meta[${attrName}="${attrValue}"]`);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attrName, attrValue);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
}

function removeMetaTag(attrName: "name" | "property", attrValue: string) {
  if (typeof document === "undefined") return;
  const tag = document.head.querySelector<HTMLMetaElement>(`meta[${attrName}="${attrValue}"]`);
  tag?.remove();
}

function upsertCanonical(href: string) {
  if (typeof document === "undefined") return;
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement("link");
    link.rel = "canonical";
    document.head.appendChild(link);
  }
  link.href = href;
}

const JSON_LD_ELEMENT_ID = "akshav-seo-jsonld";

export default function SeoHead({
  title,
  description,
  canonicalPath = "/",
  keywords,
  image,
  ogType = "website",
  noIndex = false,
  structuredData,
}: SeoHeadProps) {
  const serializedJsonLd = structuredData ? JSON.stringify(structuredData) : null;

  useEffect(() => {
    if (typeof document === "undefined") return;

    const origin = getSiteOrigin();
    const cleanPath = canonicalPath.startsWith("/") ? canonicalPath : `/${canonicalPath}`;
    const canonicalUrl = `${origin}${cleanPath}`;
    const imageUrl = resolveAbsoluteUrl(image);

    document.title = title;

    upsertMetaTag("name", "description", description);
    upsertMetaTag(
      "name",
      "robots",
      noIndex ? "noindex, nofollow" : "index, follow, max-image-preview:large"
    );
    upsertMetaTag("name", "geo.region", "IN-MH");
    upsertMetaTag("name", "geo.placename", "Pune, Maharashtra");

    if (keywords) {
      upsertMetaTag("name", "keywords", keywords);
    } else {
      removeMetaTag("name", "keywords");
    }

    upsertCanonical(canonicalUrl);

    upsertMetaTag("property", "og:type", ogType);
    upsertMetaTag("property", "og:site_name", "Akshav Healthy Cafe");
    upsertMetaTag("property", "og:locale", "en_IN");
    upsertMetaTag("property", "og:title", title);
    upsertMetaTag("property", "og:description", description);
    upsertMetaTag("property", "og:url", canonicalUrl);
    upsertMetaTag("property", "og:image", imageUrl);

    upsertMetaTag("name", "twitter:card", "summary_large_image");
    upsertMetaTag("name", "twitter:title", title);
    upsertMetaTag("name", "twitter:description", description);
    upsertMetaTag("name", "twitter:image", imageUrl);

    const existingScript = document.getElementById(JSON_LD_ELEMENT_ID);
    if (serializedJsonLd) {
      let scriptEl = existingScript as HTMLScriptElement | null;
      if (!scriptEl) {
        scriptEl = document.createElement("script");
        scriptEl.id = JSON_LD_ELEMENT_ID;
        scriptEl.type = "application/ld+json";
        document.head.appendChild(scriptEl);
      }
      scriptEl.textContent = serializedJsonLd;
    } else if (existingScript) {
      existingScript.remove();
    }
  }, [title, description, canonicalPath, keywords, image, ogType, noIndex, serializedJsonLd]);

  return null;
}
