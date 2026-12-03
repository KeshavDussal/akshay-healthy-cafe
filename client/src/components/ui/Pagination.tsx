import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "../../lib/cn";

export interface PaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  totalItems?: number;
  pageSize?: number;
  className?: string;
}

function getPageNumbers(currentPage: number, totalPages: number): Array<number | "ellipsis"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const pages: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) pages.push("ellipsis");
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < totalPages - 1) pages.push("ellipsis");
  pages.push(totalPages);

  return pages;
}

export function Pagination({
  currentPage,
  totalPages,
  onPageChange,
  totalItems,
  pageSize,
  className,
}: PaginationProps) {
  if (totalPages <= 1) return null;

  const pages = getPageNumbers(currentPage, totalPages);
  const startItem =
    totalItems && pageSize ? Math.min((currentPage - 1) * pageSize + 1, totalItems) : null;
  const endItem = totalItems && pageSize ? Math.min(currentPage * pageSize, totalItems) : null;

  return (
    <nav
      aria-label="Pagination"
      className={cn("flex flex-col items-center justify-between gap-3 sm:flex-row", className)}
    >
      {startItem !== null && endItem !== null && totalItems !== undefined ? (
        <p className="text-xs text-ink-muted">
          Showing <strong className="text-ink">{startItem}</strong>–
          <strong className="text-ink">{endItem}</strong> of{" "}
          <strong className="text-ink">{totalItems}</strong> items
        </p>
      ) : (
        <p className="text-xs text-ink-muted">
          Page <strong className="text-ink">{currentPage}</strong> of{" "}
          <strong className="text-ink">{totalPages}</strong>
        </p>
      )}

      <div className="inline-flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          aria-label="Previous page"
          className="inline-flex h-9 items-center gap-1 rounded-lg border border-forest/15 bg-white px-2.5 text-xs font-semibold text-ink transition-colors hover:border-forest hover:text-forest disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Prev</span>
        </button>

        <div className="hidden items-center gap-1 sm:inline-flex">
          {pages.map((entry, idx) =>
            entry === "ellipsis" ? (
              <span key={`ellipsis-${idx}`} className="px-2 text-xs text-ink-muted">
                &hellip;
              </span>
            ) : (
              <button
                key={entry}
                type="button"
                onClick={() => onPageChange(entry)}
                aria-current={entry === currentPage ? "page" : undefined}
                className={cn(
                  "inline-flex h-9 min-w-[2.25rem] items-center justify-center rounded-lg border px-2.5 text-xs font-semibold transition-colors",
                  entry === currentPage
                    ? "border-forest bg-forest text-oat"
                    : "border-forest/15 bg-white text-ink hover:border-forest hover:text-forest"
                )}
              >
                {entry}
              </button>
            )
          )}
        </div>

        <span className="px-2 text-xs font-semibold text-ink sm:hidden">
          {currentPage} / {totalPages}
        </span>

        <button
          type="button"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= totalPages}
          aria-label="Next page"
          className="inline-flex h-9 items-center gap-1 rounded-lg border border-forest/15 bg-white px-2.5 text-xs font-semibold text-ink transition-colors hover:border-forest hover:text-forest disabled:cursor-not-allowed disabled:opacity-45"
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
