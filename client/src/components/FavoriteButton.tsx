import { Heart } from "lucide-react";
import type { MouseEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useFavorites } from "../hooks/useFavorites";
import { useToast } from "../hooks/useToast";

interface FavoriteButtonProps {
  productId: string;
  productName?: string;
  variant?: "icon" | "button";
  className?: string;
}

export default function FavoriteButton({
  productId,
  productName,
  variant = "icon",
  className = "",
}: FavoriteButtonProps) {
  const { isAuthenticated } = useAuth();
  const { isFavorite, isToggling, toggleFavorite } = useFavorites();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const saved = isFavorite(productId);
  const busy = isToggling(productId);

  const handleClick = async (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();

    if (!isAuthenticated) {
      toast.info("Please sign in to save your favourite dishes.");
      const redirect = encodeURIComponent(`${location.pathname}${location.search}`);
      navigate(`/login?redirect=${redirect}`);
      return;
    }

    await toggleFavorite(productId, productName);
  };

  if (variant === "button") {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={(e) => void handleClick(e)}
        aria-pressed={saved}
        aria-label={
          saved
            ? `Remove ${productName ?? "dish"} from favourites`
            : `Save ${productName ?? "dish"} to favourites`
        }
        className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition disabled:opacity-60 ${
          saved
            ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
            : "border-forest/20 bg-white text-ink-muted hover:border-red-300 hover:text-red-600"
        } ${className}`}
      >
        <Heart
          className={`h-4 w-4 transition ${saved ? "fill-red-500 text-red-500" : ""}`}
          aria-hidden="true"
        />
        <span>{saved ? "Saved in Favourites" : "Save to Favourites"}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={(e) => void handleClick(e)}
      aria-pressed={saved}
      aria-label={
        saved
          ? `Remove ${productName ?? "dish"} from favourites`
          : `Save ${productName ?? "dish"} to favourites`
      }
      title={saved ? "Remove from favourites" : "Save to favourites"}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition disabled:opacity-60 ${
        saved
          ? "border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
          : "border-forest/15 bg-white text-ink-muted hover:border-red-300 hover:text-red-600"
      } ${className}`}
    >
      <Heart
        className={`h-4 w-4 transition ${saved ? "fill-red-500 text-red-500" : ""}`}
        aria-hidden="true"
      />
    </button>
  );
}
