"use client";

import React from "react";
import { WorkflowStatus } from "@/types/intake";

const STATUS_STYLES: Record<
  WorkflowStatus,
  { container: string; dot: string }
> = {
  Draft: {
    container:
      "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
    dot: "bg-[var(--text-muted)]",
  },
  "Intake in progress": {
    container:
      "border-[var(--status-info-border)] bg-[var(--status-info-soft)] text-[var(--status-info)]",
    dot: "bg-[var(--status-info)]",
  },
  "Needs follow-up": {
    container:
      "border-[var(--status-warning-border)] bg-[var(--status-warning-soft)] text-[var(--status-warning)]",
    dot: "bg-[var(--status-warning)]",
  },
  "Ready for review": {
    container:
      "border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]",
    dot: "bg-[var(--accent-primary)]",
  },
  Approved: {
    container:
      "border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]",
    dot: "bg-[var(--accent-primary)]",
  },
  Reopened: {
    container:
      "border-[var(--status-conflict-border)] bg-[var(--status-conflict-soft)] text-[var(--status-conflict)]",
    dot: "bg-[var(--status-conflict)]",
  },
};

export function WorkflowStatusBadge({
  status,
  className = "",
}: {
  status: WorkflowStatus;
  className?: string;
}) {
  const s = STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11.5px] font-medium ${s.container} ${className}`}
    >
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {status}
    </span>
  );
}
