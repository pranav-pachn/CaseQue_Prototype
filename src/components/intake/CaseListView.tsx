"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileText,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  CaseSummaryDto,
  QueueFilterKey,
  getIntakeLanguageShortLabel,
} from "@/types/intake";
import { FeedbackState, StatusBanner } from "@/components/shared/StatusBanner";
import { WorkflowStatusBadge } from "@/components/shared/WorkflowStatusBadge";

interface CaseListViewProps {
  cases: CaseSummaryDto[];
  loading: boolean;
  seeding: boolean;
  loadError: string | null;
  actionStatus: FeedbackState;
  deletingId: string | null;
  onRetryLoad: () => void;
  onSeedDemoCases: () => void;
  onDismissActionStatus: () => void;
  onOpenNewCaseModal: () => void;
  onDeleteCase: (caseId: string) => void;
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(
    1,
    Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  );
  if (diffSec < 60) return "Just now";
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.round(diffMin / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

function getUrgencyStripe(item: CaseSummaryDto): string {
  if (item.conflictCount > 0 || item.workflowStatus === "Reopened") {
    return "bg-[var(--status-conflict)]";
  }
  if (
    item.workflowStatus === "Needs follow-up" ||
    !item.consented ||
    item.workflowStatus === "Intake in progress"
  ) {
    return "bg-[var(--status-warning)]";
  }
  if (item.workflowStatus === "Ready for review") {
    return "bg-[var(--accent-primary)]";
  }
  return "bg-transparent";
}

export function CaseListView({
  cases,
  loading,
  seeding,
  loadError,
  actionStatus,
  deletingId,
  onRetryLoad,
  onSeedDemoCases,
  onDismissActionStatus,
  onOpenNewCaseModal,
  onDeleteCase,
}: CaseListViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [queueFilter, setQueueFilter] = useState<QueueFilterKey>("all");

  const counts = useMemo(() => {
    const summary = {
      needs_followup: 0,
      ready_for_review: 0,
      approved: 0,
      all: cases.length,
    };
    for (const c of cases) {
      summary[c.queueBucket] += 1;
    }
    return summary;
  }, [cases]);

  const filteredCases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cases
      .filter((c) => {
        if (queueFilter !== "all" && c.queueBucket !== queueFilter) {
          return false;
        }
        if (!q) return true;
        return (
          c.title.toLowerCase().includes(q) ||
          c.caseNumber.toLowerCase().includes(q) ||
          c.caseworkerName.toLowerCase().includes(q) ||
          (c.complaintType ?? "").toLowerCase().includes(q) ||
          c.nextSuggestedAction.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.urgencyRank !== b.urgencyRank) {
          return a.urgencyRank - b.urgencyRank;
        }
        return (
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );
      });
  }, [cases, searchQuery, queueFilter]);

  const filterTabs: Array<{ key: QueueFilterKey; label: string; count: number }> =
    [
      {
        key: "needs_followup",
        label: "Needs follow-up",
        count: counts.needs_followup,
      },
      {
        key: "ready_for_review",
        label: "Ready for review",
        count: counts.ready_for_review,
      },
      { key: "approved", label: "Approved", count: counts.approved },
      { key: "all", label: "All", count: counts.all },
    ];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-7 sm:px-8 sm:py-8">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-[30px] leading-tight font-normal text-[var(--text-primary)]">
            Casework
          </h1>
          <p className="type-body mt-1 text-[var(--text-secondary)]">
            Prioritized worker intakes requiring follow-up, conflict confirmation, or sign-off.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={seeding}
            onClick={onSeedDemoCases}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-2 text-[14px] font-medium text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            {seeding ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            )}
            Load Demo Cases
          </button>

          <button
            type="button"
            onClick={onOpenNewCaseModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-[14px] font-medium text-white transition-colors duration-150 hover:bg-[var(--accent-primary-hover)]"
          >
            <Plus className="h-4 w-4" />
            New Case
          </button>
        </div>
      </div>

      <StatusBanner
        status={actionStatus}
        onDismiss={onDismissActionStatus}
      />

      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--status-danger-border)] bg-[var(--status-danger-soft)] px-4 py-3 text-[13px] text-[var(--status-danger)]"
        >
          <span>{loadError}</span>
          <button
            type="button"
            onClick={onRetryLoad}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--status-danger-border)] bg-[var(--bg-surface)] px-3 py-1 text-[12px] font-medium text-[var(--status-danger)] transition-colors duration-150 hover:bg-[var(--bg-subtle)]"
          >
            <RefreshCw className="h-3 w-3" />
            Retry
          </button>
        </div>
      )}

      {/* Segmented Filter Pill Bar + Secondary Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Work queue filters"
          className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-[var(--bg-secondary)]/75 p-1"
        >
          {filterTabs.map((tab) => {
            const active = queueFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setQueueFilter(tab.key)}
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors duration-150 ${
                  active
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`tabular-nums text-[11.5px] ${
                    active
                      ? "font-semibold text-[var(--accent-primary)]"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search worker, case #, or complaint..."
            aria-label="Search intake cases"
            className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-recessed)] py-2 pl-8 pr-3 text-[13px] text-[var(--text-primary)] placeholder-[var(--text-muted)] transition-colors duration-150 focus:border-[var(--accent-primary)] focus:bg-[var(--bg-surface)] focus:outline-none"
          />
        </div>
      </div>

      {/* Work Queue Register */}
      {loading ? (
        <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-default)]">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-4 py-5"
            >
              <div className="space-y-2.5">
                <div className="h-4 w-56 animate-pulse rounded bg-[var(--bg-subtle)]" />
                <div className="h-3.5 w-80 animate-pulse rounded bg-[var(--bg-subtle)]" />
              </div>
              <div className="h-4 w-28 animate-pulse rounded bg-[var(--bg-subtle)]" />
            </div>
          ))}
        </div>
      ) : filteredCases.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-recessed)] px-6 py-14 text-center">
          <FileText className="h-8 w-8 text-[var(--text-muted)]" />
          <h2 className="mt-3 text-[16px] font-semibold text-[var(--text-primary)]">
            {cases.length === 0
              ? "No intake records in SQLite yet"
              : "No cases match this view"}
          </h2>
          <p className="mt-1 max-w-md text-[13.5px] text-[var(--text-secondary)]">
            {cases.length === 0
              ? "Start a new intake conversation or load the sample cases to review follow-up prompts and conflict resolution."
              : "Switch tabs or clear your search query to view other cases."}
          </p>
          {cases.length === 0 ? (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onSeedDemoCases}
                className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-2 text-[13px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-subtle)]"
              >
                Load Demo Cases
              </button>
              <button
                type="button"
                onClick={onOpenNewCaseModal}
                className="rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-[13px] font-medium text-white transition-colors duration-150 hover:bg-[var(--accent-primary-hover)]"
              >
                New Case
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setQueueFilter("all");
              }}
              className="mt-4 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              Reset filters
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
          {filteredCases.map((item) => {
            const stripe = getUrgencyStripe(item);
            const isApproved = item.workflowStatus === "Approved";
            const isDeleting = deletingId === item.id;
            const reqRatio =
              item.requiredTotal > 0
                ? Math.round((item.requiredComplete / item.requiredTotal) * 100)
                : 0;

            return (
              <div
                key={item.id}
                className="group relative flex flex-col gap-3.5 py-4 pl-5 pr-4 transition-colors duration-150 hover:bg-[var(--bg-recessed)] sm:flex-row sm:items-center sm:justify-between"
              >
                {/* Restrained priority indicator bar */}
                <span
                  aria-hidden="true"
                  className={`absolute top-3 bottom-3 left-1.5 w-[3px] rounded-full ${stripe}`}
                />

                <Link
                  href={`/cases/${item.id}`}
                  className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-baseline sm:gap-5"
                >
                  {/* Left Fixed Case ID & Relative Time Column */}
                  <div className="shrink-0 sm:w-32">
                    <div className="type-case-number font-mono-code text-[var(--text-secondary)]">
                      {item.caseNumber}
                    </div>
                    <div className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                      Updated {formatRelativeTime(item.updatedAt)}
                    </div>
                  </div>

                  {/* Middle Worker Identity, Status & Next Suggested Action */}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-[16.5px] font-semibold leading-snug text-[var(--text-primary)] transition-colors duration-150 group-hover:text-[var(--accent-primary)] sm:truncate sm:text-[17px]">
                        {item.title}
                      </h2>
                      <WorkflowStatusBadge status={item.workflowStatus} />
                      {item.conflictCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-[var(--status-conflict-border)] bg-[var(--status-conflict-soft)] px-2 py-0.5 text-[12px] font-medium text-[var(--status-conflict)]">
                          <AlertTriangle className="h-3 w-3" />
                          Conflict ({item.conflictCount})
                        </span>
                      )}
                    </div>

                    <div className="type-meta flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[var(--text-secondary)]">
                      <span className="font-medium text-[var(--text-primary)]">
                        {item.complaintType ?? "Complaint type pending"}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.caseworkerName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{getIntakeLanguageShortLabel(item.language)}</span>
                      {!item.consented && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[var(--status-warning)]">
                            Consent pending
                          </span>
                        </>
                      )}
                      {item.unclearCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[var(--status-warning)]">
                            {item.unclearCount} unclear
                          </span>
                        </>
                      )}
                    </div>

                    <p className="text-[13.5px] text-[var(--text-secondary)]">
                      <span className="font-medium text-[var(--text-primary)]">
                        Next:
                      </span>{" "}
                      {item.nextSuggestedAction}
                    </p>
                  </div>
                </Link>

                {/* Right completion & quiet actions */}
                <div className="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                  <div className="flex flex-col items-start sm:items-end">
                    <div className="flex items-center gap-1.5 text-[12.5px] font-medium tabular-nums text-[var(--text-primary)]">
                      {item.requiredComplete === item.requiredTotal &&
                      item.requiredTotal > 0 ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                      ) : null}
                      <span>
                        Required {item.requiredComplete}/{item.requiredTotal}
                      </span>
                    </div>

                    <div className="mt-1.5 h-1.5 w-24 overflow-hidden rounded-full bg-[var(--bg-secondary)]">
                      <div
                        className={`h-full rounded-full ${
                          item.conflictCount > 0
                            ? "bg-[var(--status-conflict)]"
                            : "bg-[var(--accent-primary)]"
                        }`}
                        style={{ width: `${reqRatio}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isDeleting || isApproved}
                      onClick={() => onDeleteCase(item.id)}
                      aria-label={
                        isApproved
                          ? `Approved case ${item.title} cannot be deleted`
                          : `Delete case ${item.title}`
                      }
                      title={
                        isApproved
                          ? "Approved cases are read-only and cannot be deleted."
                          : "Delete case"
                      }
                      className={`rounded-lg p-1.5 text-[var(--text-muted)] transition-all duration-150 hover:bg-[var(--status-danger-soft)] hover:text-[var(--status-danger)] disabled:cursor-not-allowed disabled:opacity-40 ${
                        isApproved
                          ? "opacity-45"
                          : "sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
                      }`}
                    >
                      {isApproved ? (
                        <Lock className="h-4 w-4" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </button>

                    <Link
                      href={`/cases/${item.id}`}
                      aria-label={`Open ${item.title}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 group-hover:border-[var(--accent-primary)] group-hover:bg-[var(--accent-primary)] group-hover:text-white"
                    >
                      <span>Open</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
