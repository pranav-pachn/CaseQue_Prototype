"use client";

import React, { useEffect, useRef, useState } from "react";
import { CheckCircle2, ChevronDown, Lock, ShieldCheck } from "lucide-react";

interface ConsentGateProps {
  consented: boolean;
  consentedAt: string | null;
  disclosureVersion: string;
  readOnly?: boolean;
  saving?: boolean;
  error?: string | null;
  variant?: "banner" | "compact";
  onToggleConsent: (nextConsented: boolean) => void;
}

export function ConsentGate({
  consented,
  consentedAt,
  disclosureVersion,
  readOnly = false,
  saving = false,
  error = null,
  variant = "banner",
  onToggleConsent,
}: ConsentGateProps) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!detailsOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node)
      ) {
        setDetailsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDetailsOpen(false);
    };
    window.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [detailsOpen]);

  const formattedTime = consentedAt
    ? new Date(consentedAt).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : null;

  if (variant === "compact") {
    return (
      <div className="relative" ref={popoverRef}>
        <button
          type="button"
          onClick={() => setDetailsOpen((v) => !v)}
          aria-expanded={detailsOpen}
          aria-label="View caller consent details"
          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11.5px] font-medium transition-colors duration-150 ${
            consented
              ? "border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] hover:opacity-90"
              : "border-[var(--status-warning-border)] bg-[var(--status-warning-soft)] text-[var(--status-warning)] hover:opacity-90"
          }`}
        >
          {consented ? (
            <CheckCircle2 className="h-3 w-3" />
          ) : (
            <Lock className="h-3 w-3" />
          )}
          <span>{consented ? "Consent recorded" : "Consent pending"}</span>
          <ChevronDown className="h-3 w-3 opacity-70" />
        </button>

        {detailsOpen && (
          <div
            role="dialog"
            aria-label="Caller consent details"
            className="absolute left-0 top-8 z-40 w-80 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 shadow-lg"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[var(--accent-primary)]" />
                <p className="text-[13px] font-semibold text-[var(--text-primary)]">
                  Caller Consent Record
                </p>
              </div>
              <span className="font-mono-code text-[11px] text-[var(--text-muted)]">
                {disclosureVersion}
              </span>
            </div>

            <p className="mt-2 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
              {consented && formattedTime
                ? `Recorded on ${formattedTime}. Microphone audio is transcribed per segment for intake documentation and is not stored persistently.`
                : "Confirm verbal consent over the call or in person before capturing voice segments or saving statements."}
            </p>

            <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
              <span className="text-[12.5px] font-medium text-[var(--text-primary)]">
                {consented ? "Consent active" : "Unlock intake"}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={consented}
                aria-label="Caller has consented to intake documentation"
                disabled={readOnly || saving}
                onClick={() => onToggleConsent(!consented)}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${
                  consented
                    ? "bg-[var(--accent-primary)]"
                    : "bg-[var(--border-strong)]"
                }`}
              >
                <span
                  className={`h-4 w-4 rounded-full bg-white shadow-xs transition-transform duration-150 ${
                    consented ? "translate-x-4" : "translate-x-0"
                  }`}
                />
              </button>
            </div>

            {error && (
              <p
                role="alert"
                className="mt-2 text-[12px] text-[var(--status-danger)]"
              >
                {error}
              </p>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <section
      aria-label="Caller consent confirmation"
      className="rounded-lg border border-[var(--status-warning-border)] bg-[var(--status-warning-soft)] px-4 py-3.5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-warning)]" />

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                Caller Consent Required to Begin Intake
              </h2>
              <span className="font-mono-code text-[11px] text-[var(--text-muted)]">
                {disclosureVersion}
              </span>
            </div>
            <p className="mt-0.5 text-[12.5px] text-[var(--text-secondary)]">
              Confirm verbal consent from the worker (over phone, WhatsApp call, or in person) before recording responses or saving statements. Raw audio is not stored.
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={consented}
          aria-label="Caller has consented to intake documentation"
          disabled={readOnly || saving}
          onClick={() => onToggleConsent(!consented)}
          className="inline-flex shrink-0 items-center gap-2.5 self-start rounded-lg border border-[var(--status-warning-border)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-50 sm:self-center"
        >
          <span>{saving ? "Saving..." : "Confirm Caller Consent"}</span>
          <span
            className={`relative inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors duration-150 ${
              consented
                ? "bg-[var(--accent-primary)]"
                : "bg-[var(--border-strong)]"
            }`}
          >
            <span
              className={`h-4 w-4 rounded-full bg-white shadow-xs transition-transform duration-150 ${
                consented ? "translate-x-4" : "translate-x-0"
              }`}
            />
          </span>
        </button>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-2 text-[12px] font-medium text-[var(--status-danger)]"
        >
          {error}
        </p>
      )}
    </section>
  );
}
