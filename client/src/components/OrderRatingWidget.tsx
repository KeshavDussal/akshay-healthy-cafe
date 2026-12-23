import { CheckCircle2, Star } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useToast } from "../hooks/useToast";
import { rateDeliveredOrder } from "../lib/orderApi";
import type { OrderReviewRecord } from "../types/order";
import { Button } from "./ui";

interface OrderRatingWidgetProps {
  orderNumber: string;
  initialReview?: OrderReviewRecord | null;
  onRated?: (review: OrderReviewRecord) => void;
  compact?: boolean;
}

export default function OrderRatingWidget({
  orderNumber,
  initialReview,
  onRated,
  compact = false,
}: OrderRatingWidgetProps) {
  const { toast } = useToast();
  const [review, setReview] = useState<OrderReviewRecord | null>(initialReview ?? null);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState<string>(initialReview?.comment ?? "");
  const [showCommentBox, setShowCommentBox] = useState(false);
  const [saving, setSaving] = useState(false);

  const activeStars = hoverRating || review?.rating || 0;

  const submitRating = async (stars: number, noteText?: string | null) => {
    setSaving(true);
    try {
      const res = await rateDeliveredOrder(orderNumber, {
        rating: stars,
        comment: noteText,
      });
      setReview(res.review);
      setComment(res.review.comment ?? "");
      onRated?.(res.review);
      toast.success(res.message);
      if (noteText === undefined) {
        setShowCommentBox(true);
      } else {
        setShowCommentBox(false);
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not save your rating.");
    } finally {
      setSaving(false);
    }
  };

  const handleCommentSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!review) return;
    await submitRating(review.rating, comment.trim() || null);
  };

  return (
    <div
      className={`rounded-2xl border border-forest/15 bg-oat/55 ${
        compact ? "p-3.5" : "p-4 sm:p-5"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-ink">
            {review ? `You rated this meal ${review.rating}/5` : "Rate this meal (1-tap)"}
          </p>
          <p className="text-[11px] text-ink-muted">
            {review?.comment
              ? `"${review.comment}"`
              : review
                ? "Tap any star to update or add quick feedback."
                : "How fresh and delicious was your Akshav Healthy Cafe order?"}
          </p>
        </div>

        <div
          className="flex items-center gap-1"
          role="group"
          aria-label={`Rate order ${orderNumber}`}
        >
          {[1, 2, 3, 4, 5].map((star) => {
            const filled = star <= activeStars;
            return (
              <button
                key={star}
                type="button"
                disabled={saving}
                onMouseEnter={() => setHoverRating(star)}
                onMouseLeave={() => setHoverRating(0)}
                onClick={() => void submitRating(star)}
                aria-label={`Rate ${star} star${star > 1 ? "s" : ""}`}
                className="rounded-lg p-1 transition hover:scale-110 active:scale-95 disabled:opacity-50"
              >
                <Star
                  className={`h-5 w-5 transition-colors ${
                    filled ? "fill-terracotta text-terracotta" : "text-ink-muted/45"
                  }`}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      </div>

      {review && !showCommentBox && (
        <div className="mt-2 flex items-center justify-between text-[11px]">
          <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Verified rating saved
          </span>
          <button
            type="button"
            onClick={() => setShowCommentBox(true)}
            className="font-semibold text-forest underline hover:text-terracotta"
          >
            {review.comment ? "Edit review note" : "Add short note (optional)"}
          </button>
        </div>
      )}

      {review && showCommentBox && (
        <form onSubmit={(e) => void handleCommentSubmit(e)} className="mt-3 flex gap-2">
          <input
            type="text"
            maxLength={300}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Share what you loved (e.g., fresh avocado, zero-maida crust)..."
            className="min-w-0 flex-1 rounded-xl border border-forest/20 bg-white px-3 py-1.5 text-xs text-ink focus:border-forest focus:outline-none"
          />
          <Button type="submit" size="sm" variant="primary" loading={saving}>
            Save
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setShowCommentBox(false)}>
            Cancel
          </Button>
        </form>
      )}
    </div>
  );
}
