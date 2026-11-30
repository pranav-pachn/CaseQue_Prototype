"use client";

import React from "react";
import { AlertCircle, CheckCircle2, Loader2, X } from "lucide-react";

export type FeedbackState =
  | { kind: "idle" }
  | { kind: "loading"; message: string }
  | { kind: "success"; message: string }
  | { kind: "error"; message: string };

interface StatusBannerProps {
  status: FeedbackState;
  onDismiss?: () => void;
  onRetry?: () => void;
}

export function StatusBanner({
  status,
  onDismiss,
  onRetry,
}: StatusBannerProps) {
  if (status.kind === "idle") return null;

  const styles = {
    loading:
      "border-[var(--border-default)] bg-[var(--bg-recessed)] text-[var(--text-secondary)]",
    success:
      "border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]",
    error:
      "border-[var(--status-danger-border)] bg-[var(--status-danger-soft)] text-[var(--status-danger)]",
  }[status.kind];

  return (
    <div
      role={status.kind === "error" ? "alert" : "status"}
      className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2 text-[13px] font-medium ${styles}`}
    >
      <div className="flex min-w-0 items-center gap-2">
        {status.kind === "loading" && (
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
        )}
        {status.kind === "success" && (
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        )}
        {status.kind === "error" && (
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
        )}
        <span className="truncate">{status.message}</span>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {status.kind === "error" && onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="rounded-md border border-[var(--status-danger-border)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[12px] font-medium text-[var(--status-danger)] transition-colors duration-150 hover:bg-[var(--bg-subtle)]"
          >
            Retry
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss message"
            className="rounded p-0.5 opacity-75 transition-opacity hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
