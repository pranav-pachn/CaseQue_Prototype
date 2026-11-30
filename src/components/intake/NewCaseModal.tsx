"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { INTAKE_LANGUAGE_OPTIONS, IntakeLanguage } from "@/types/intake";

interface NewCaseModalProps {
  open: boolean;
  submitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onCreate: (payload: {
    title?: string;
    caseworkerName?: string;
    language: IntakeLanguage;
  }) => Promise<void>;
}

export function NewCaseModal({
  open,
  submitting,
  errorMessage,
  onClose,
  onCreate,
}: NewCaseModalProps) {
  const [title, setTitle] = useState("");
  const [caseworkerName, setCaseworkerName] = useState("Priya Sharma");
  const [language, setLanguage] = useState<IntakeLanguage>("auto");

  useEffect(() => {
    if (!open) return;
    setTitle("");
    setLanguage("auto");
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onCreate({
      title: title.trim() || undefined,
      caseworkerName: caseworkerName.trim() || undefined,
      language,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-case-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="new-case-title"
              className="font-editorial text-[24px] leading-tight text-[var(--text-primary)]"
            >
              Start New Case Intake
            </h2>
            <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
              Creates a local SQLite intake record. Verbal caller consent is confirmed inside the workspace.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-md p-1 text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="new-case-title-input"
              className="block text-[13px] font-medium text-[var(--text-primary)]"
            >
              Case Title{" "}
              <span className="font-normal text-[var(--text-muted)]">
                (optional)
              </span>
            </label>
            <input
              id="new-case-title-input"
              type="text"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={submitting}
              placeholder="e.g., Ramesh Naik — Construction Wage Claim"
              className="mt-1.5 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-recessed)] px-3 py-2 text-[13.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:bg-[var(--bg-surface)] focus:outline-none disabled:opacity-60"
            />
          </div>

          <div>
            <label
              htmlFor="new-case-worker-input"
              className="block text-[13px] font-medium text-[var(--text-primary)]"
            >
              Caseworker Name
            </label>
            <input
              id="new-case-worker-input"
              type="text"
              value={caseworkerName}
              onChange={(e) => setCaseworkerName(e.target.value)}
              disabled={submitting}
              placeholder="Caseworker name"
              className="mt-1.5 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-recessed)] px-3 py-2 text-[13.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:bg-[var(--bg-surface)] focus:outline-none disabled:opacity-60"
            />
          </div>

          <div>
            <label
              htmlFor="new-case-language-select"
              className="block text-[13px] font-medium text-[var(--text-primary)]"
            >
              Primary Intake Language
            </label>
            <select
              id="new-case-language-select"
              value={language}
              onChange={(e) => setLanguage(e.target.value as IntakeLanguage)}
              disabled={submitting}
              className="mt-1.5 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-recessed)] px-3 py-2 text-[13.5px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:bg-[var(--bg-surface)] focus:outline-none disabled:opacity-60"
            >
              {INTAKE_LANGUAGE_OPTIONS.map((opt) => (
                <option
                  key={opt.value}
                  value={opt.value}
                  className="bg-[var(--bg-surface)] text-[var(--text-primary)]"
                >
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-lg border border-[var(--status-danger-border)] bg-[var(--status-danger-soft)] px-3 py-2 text-[12.5px] font-medium text-[var(--status-danger)]"
            >
              {errorMessage}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-2 text-[13px] font-medium text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-[13px] font-medium text-white transition-colors duration-150 hover:bg-[var(--accent-primary-hover)] disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              {submitting ? "Creating..." : "Create & Open Intake"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
