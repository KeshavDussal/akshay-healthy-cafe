import { AlertTriangle, Megaphone, MessageCircle, Sparkles } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useWebsiteSettings } from "../hooks/useWebsiteSettings";

export default function StorefrontBanners() {
  const { settings } = useWebsiteSettings();
  const location = useLocation();

  // Keep admin portal focused cleanly on AdminHeader
  if (location.pathname.startsWith("/admin")) {
    return null;
  }

  const whatsappDigits = settings.whatsappNumber.replace(/\D/g, "") || "917972413759";
  const showClosure = !settings.isAcceptingOrders;
  const showAnnouncement = settings.announcement.enabled && Boolean(settings.announcement.text);

  if (!showClosure && !showAnnouncement) {
    return null;
  }

  const annType = settings.announcement.type;
  const annStyles =
    annType === "WARNING"
      ? "border-amber-300 bg-amber-50 text-amber-950"
      : annType === "PROMO"
        ? "border-terracotta/30 bg-terracotta text-white"
        : "border-forest/20 bg-forest text-oat";

  return (
    <div className="space-y-0">
      {showClosure && (
        <div
          role="alert"
          className="border-b border-red-200 bg-red-600 px-4 py-2.5 text-xs font-medium text-white sm:text-sm"
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                <strong>Ordering Temporarily Closed:</strong>{" "}
                {settings.closureReason ||
                  "Kitchen is temporarily closed for new online orders. Please check back shortly."}
              </span>
            </div>
            <a
              href={`https://wa.me/${whatsappDigits}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-white hover:bg-white/25"
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              WhatsApp Support
            </a>
          </div>
        </div>
      )}

      {showAnnouncement && (
        <div
          role="region"
          aria-label="Storefront announcement"
          className={`border-b px-4 py-2 text-xs font-medium sm:text-sm ${annStyles}`}
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-2 text-center">
            {annType === "PROMO" ? (
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Megaphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{settings.announcement.text}</span>
            {settings.announcement.linkLabel &&
              settings.announcement.linkUrl &&
              (settings.announcement.linkUrl.startsWith("/") ? (
                <Link
                  to={settings.announcement.linkUrl}
                  className="font-bold underline hover:opacity-85"
                >
                  {settings.announcement.linkLabel}
                </Link>
              ) : (
                <a
                  href={settings.announcement.linkUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-bold underline hover:opacity-85"
                >
                  {settings.announcement.linkLabel}
                </a>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
