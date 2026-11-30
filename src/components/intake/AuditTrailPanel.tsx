"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronUp, History } from "lucide-react";
import { AuditEventDto } from "@/types/intake";

interface AuditTrailPanelProps {
  events: AuditEventDto[];
}

export function AuditTrailPanel({ events }: AuditTrailPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const ordered = [...events].reverse();

  return (
    <section
      aria-label="Case audit trail"
      className="bg-[var(--bg-surface)]"
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors duration-150 hover:bg-[var(--bg-recessed)] sm:px-6"
      >
        <div className="flex items-center gap-2.5">
          <History className="h-4 w-4 text-[var(--accent-primary)]" />
          <span className="text-[13.5px] font-semibold text-[var(--text-primary)]">
            Audit Trail
          </span>
          <span className="tabular-nums text-[12px] text-[var(--text-muted)]">
            ({events.length} {events.length === 1 ? "event" : "events"})
          </span>
        </div>

        <span className="inline-flex items-center gap-1 text-[12px] text-[var(--text-secondary)]">
          {expanded ? "Hide" : "Show"}
          {expanded ? (
            <ChevronUp className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )}
        </span>
      </button>

      {expanded && (
        <div className="border-t border-[var(--border-subtle)] px-5 py-2 sm:px-6">
          {ordered.length === 0 ? (
            <p className="py-3 text-[12.5px] text-[var(--text-muted)]">
              No audit events recorded yet.
            </p>
          ) : (
            <ol className="divide-y divide-[var(--border-subtle)]">
              {ordered.map((evt) => (
                <li key={evt.id} className="py-2.5 text-[12.5px]">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="font-mono-code text-[11px] font-semibold text-[var(--accent-primary)]">
                        {evt.action}
                      </span>
                      <span className="text-[var(--text-primary)]">
                        {evt.summary}
                      </span>
                    </div>
                    <span className="tabular-nums text-[11.5px] text-[var(--text-muted)]">
                      {evt.actor} ·{" "}
                      {new Date(evt.createdAt).toLocaleString("en-IN", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </span>
                  </div>
                  {evt.reason && (
                    <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
                      Reason: {evt.reason}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}
