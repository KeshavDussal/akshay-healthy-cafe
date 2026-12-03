import { AlertTriangle, HelpCircle } from "lucide-react";
import { Button } from "./Button";
import { Modal } from "./Modal";

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "default" | "danger";
  loading?: boolean;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "default",
  loading = false,
}: ConfirmDialogProps) {
  const isDanger = tone === "danger";

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      showCloseButton={!loading}
      closeOnBackdrop={!loading}
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={isDanger ? "danger" : "primary"}
            size="sm"
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-4">
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
            isDanger ? "bg-red-100 text-red-700" : "bg-forest/10 text-forest"
          }`}
        >
          {isDanger ? (
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          ) : (
            <HelpCircle className="h-5 w-5" aria-hidden="true" />
          )}
        </span>
        <div>
          <h3 className="font-display text-lg font-semibold text-ink">{title}</h3>
          <p className="mt-1 text-sm leading-relaxed text-ink-muted">{description}</p>
        </div>
      </div>
    </Modal>
  );
}
