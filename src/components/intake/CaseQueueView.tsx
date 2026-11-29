"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileText,
  Mic,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { CaseRecord, CaseStatus } from "@/core/types";
import { computeCompleteness } from "@/core/analysis";

interface CaseQueueViewProps {
  cases: CaseRecord[];
  onOpenCase: (caseId: string) => void;
  onNewCase: () => void;
  onLoadDemo: (caseId: string) => void;
  onStartLiveDemo: () => void;
  onDeleteCase: (caseId: string) => void;
}

const LANGUAGE_BADGES: Record<CaseRecord["language"], string> = {
  "te-en": "తెలుగు + EN",
  "hi-en": "हिन्दी + EN",
  "ta-en": "தமிழ் + EN",
  en: "English",
  auto: "Mixed Indic",
};

function formatShortTime(iso: string): string {
  const diffMin = Math.max(
    1,
    Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  );
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.round(diffMin / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

export function CaseQueueView({
  cases,
  onOpenCase,
  onNewCase,
  onLoadDemo,
  onStartLiveDemo,
  onDeleteCase,
}: CaseQueueViewProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | CaseStatus>("all");

  const enrichedCases = useMemo(() => {
    return cases.map((c) => ({
      record: c,
      completeness: computeCompleteness(c),
      openConflicts: c.conflicts.filter((conf) => !conf.resolved).length,
    }));
  }, [cases]);

  const filtered = useMemo(() => {
    return enrichedCases.filter(({ record }) => {
      if (statusFilter !== "all" && record.status !== statusFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        record.title.toLowerCase().includes(q) ||
        record.caseNumber.toLowerCase().includes(q) ||
        record.facts.some((f) => f.displayValue.toLowerCase().includes(q))
      );
    });
  }, [enrichedCases, search, statusFilter]);

  const openCount = cases.filter((c) => c.status !== "approved").length;
  const conflictCount = enrichedCases.reduce(
    (acc, item) => acc + item.openConflicts,
    0
  );
  const approvedCount = cases.filter((c) => c.status === "approved").length;
  const avgCompleteness = enrichedCases.length
    ? Math.round(
        enrichedCases.reduce(
          (acc, item) => acc + item.completeness.weightedScore,
          0
        ) / enrichedCases.length
      )
    : 0;

  return (
    <div className="mx-auto max-w-5xl px-6 py-7 sm:px-10">
      {/* Wispr Flow Greeting with signature Amber Keycap */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <h1 className="text-[22px] font-medium tracking-tight text-[#1A1A1A] dark:text-[#F3F2EE] sm:text-[24px]">
          Hey, capture every detail with{" "}
          <kbd className="mx-0.5 inline-flex items-center rounded-md border border-[#1A1A1A] bg-[#F5B74C] px-2.5 py-0.5 text-[15px] font-semibold text-[#1A1A1A] shadow-[0_2px_0_#1A1A1A]">
            Space
          </kbd>
        </h1>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onStartLiveDemo}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#0F5C4D]/30 bg-[#E8F3F0] px-3.5 py-1.5 text-[12.5px] font-medium text-[#0F5C4D] transition-colors duration-150 hover:bg-[#D8ECE6] dark:border-[#2E5D50] dark:bg-[#16312A] dark:text-[#66CEB7] dark:hover:bg-[#1C3D34]"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Live Call Demo
          </button>
          <button
            type="button"
            onClick={() => onLoadDemo("case-demo-te-01")}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DCD7CC] bg-white px-3.5 py-1.5 text-[12.5px] font-medium text-[#1A1A1A] transition-colors duration-150 hover:bg-[#F5F3EC] dark:border-[#343434] dark:bg-[#252525] dark:text-[#F3F2EE] dark:hover:bg-[#2D2D2D]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#0F5C4D] dark:text-[#48B89F]" />
            Load Demo
          </button>
          <button
            type="button"
            onClick={onNewCase}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1A1A1A] px-4 py-1.5 text-[12.5px] font-medium text-white shadow-xs transition-opacity duration-150 hover:opacity-90 dark:bg-[#F3F2EE] dark:text-[#141414]"
          >
            <Plus className="h-3.5 w-3.5" />
            New Intake
          </button>
        </div>
      </div>

      {/* Wispr Flow Two-Column Upper Deck (Main Banner + Filter Card left, Compact Stats Card right) */}
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          {/* Editorial Blurred Gradient Banner matching "Flow spells the way you do." */}
          <div className="relative overflow-hidden rounded-2xl border border-[#243B35] bg-[#162D27] p-6 text-white">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 -right-10 h-52 w-64 rounded-full bg-[#C8843E]/35 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-14 left-12 h-44 w-56 rounded-full bg-[#0F5C4D]/70 blur-2xl"
            />
            <div className="relative z-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <h2 className="font-editorial text-[29px] leading-[1.08] font-normal tracking-tight text-[#FAF9F6]">
                  CaseCue documents the way callers{" "}
                  <span className="italic text-[#F6E3C3]">actually</span> speak.
                </h2>
                <p className="mt-1.5 max-w-lg text-[12.5px] leading-relaxed text-[#E3ECE9]/90">
                  Original Hindi, Telugu, and Tamil scripts stay linked to source
                  quotes, missing fields, and preserved contradictions.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={onStartLiveDemo}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#FAF9F6] px-3 py-1.5 text-[12px] font-semibold text-[#0F5C4D] transition-transform duration-150 hover:scale-[1.02]"
                >
                  <Play className="h-3 w-3 fill-current" />
                  Watch Live Demo
                </button>
                <button
                  type="button"
                  onClick={() => onLoadDemo("case-demo-te-01")}
                  className="rounded-lg bg-white/15 px-3 py-1.5 text-[12px] font-medium text-white backdrop-blur-xs transition-colors duration-150 hover:bg-white/25"
                >
                  Telugu-English
                </button>
                <button
                  type="button"
                  onClick={() => onLoadDemo("case-demo-hi-02")}
                  className="rounded-lg bg-white/15 px-3 py-1.5 text-[12px] font-medium text-white backdrop-blur-xs transition-colors duration-150 hover:bg-white/25"
                >
                  Hindi-English
                </button>
                <button
                  type="button"
                  onClick={() => onLoadDemo("case-demo-ta-03")}
                  className="rounded-lg bg-white/15 px-3 py-1.5 text-[12px] font-medium text-white backdrop-blur-xs transition-colors duration-150 hover:bg-white/25"
                >
                  Tamil-English
                </button>
              </div>
            </div>
          </div>

          {/* Wispr Flow-style Filter & Quick Start Card */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#ECE9E2] bg-[#FAF9F6] px-4 py-3 dark:border-[#2E2E2E] dark:bg-[#232323]">
            <div className="inline-flex items-center gap-1 rounded-xl bg-[#EAE6DC]/70 p-1 dark:bg-[#191919]">
              {(["all", "draft", "reviewing", "approved"] as const).map(
                (tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setStatusFilter(tab)}
                    className={`rounded-lg px-3 py-1 text-[12.5px] font-medium capitalize transition-colors duration-150 ${
                      statusFilter === tab
                        ? "bg-white text-[#1A1A1A] shadow-2xs dark:bg-[#2D2D2D] dark:text-[#F3F2EE]"
                        : "text-[#6B6B6B] hover:text-[#1A1A1A] dark:text-[#A1A09A] dark:hover:text-[#F3F2EE]"
                    }`}
                  >
                    {tab}
                  </button>
                )
              )}
            </div>

            <button
              type="button"
              onClick={onNewCase}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD7CC] bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#1A1A1A] shadow-2xs transition-colors duration-150 hover:bg-[#F3F0E8] dark:border-[#363636] dark:bg-[#2A2A2A] dark:text-[#F3F2EE] dark:hover:bg-[#333333]"
            >
              <Mic className="h-3.5 w-3.5 text-[#0F5C4D] dark:text-[#48B89F]" />
              Start intake
            </button>
          </div>
        </div>

        {/* Right Compact Vertical Stats Card (matching Wispr Flow "64 total words / 93 wpm") */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#ECE9E2] bg-[#FAF9F6] p-5 dark:border-[#2E2E2E] dark:bg-[#232323] lg:col-span-4">
          <div className="space-y-2.5">
            <div className="flex items-baseline gap-2">
              <span className="font-editorial tabular-nums text-[28px] leading-none font-normal text-[#1A1A1A] dark:text-[#F3F2EE]">
                {openCount}
              </span>
              <span className="text-[13px] text-[#6B6B6B] dark:text-[#A1A09A]">
                active intake {openCount === 1 ? "case" : "cases"}
              </span>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="font-editorial tabular-nums text-[28px] leading-none font-normal text-[#B42318] dark:text-[#F28B82]">
                {conflictCount}
              </span>
              <span className="text-[13px] text-[#6B6B6B] dark:text-[#A1A09A]">
                open contradictions
              </span>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="font-editorial tabular-nums text-[28px] leading-none font-normal text-[#0F5C4D] dark:text-[#48B89F]">
                {approvedCount}
              </span>
              <span className="text-[13px] text-[#6B6B6B] dark:text-[#A1A09A]">
                approved &amp; exportable
              </span>
            </div>
          </div>

          <div className="mt-4 border-t border-[#ECE9E2] pt-3 dark:border-[#333333]">
            <div className="text-[12.5px] font-semibold text-[#1A1A1A] dark:text-[#F3F2EE]">
              Queue Completeness
            </div>
            <p className="mt-0.5 text-[11.5px] text-[#6B6B6B] dark:text-[#A1A09A]">
              Average structured coverage across cases
            </p>
            <div className="mt-2 flex items-center gap-2.5">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#EAE6DC] dark:bg-[#333333]">
                <div
                  className="h-full rounded-full bg-[#5B469E] transition-all duration-200 dark:bg-[#9E8CE8]"
                  style={{ width: `${avgCompleteness}%` }}
                />
              </div>
              <span className="tabular-nums text-[11.5px] font-medium text-[#6B6B6B] dark:text-[#A1A09A]">
                {avgCompleteness}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Uppercase Tracked Section Header + Search (matching Wispr Flow "NOVEMBER 27, 2026 DICTATIONS") */}
      <div className="mt-7 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2 text-[11px] font-semibold tracking-wider text-[#6B6B6B] uppercase dark:text-[#A1A09A]">
          <span>Intake Records</span>
          <span className="text-[#C5C0B5] dark:text-[#4A4A4A]">·</span>
          <span className="font-mono-code font-normal text-[#8F8B82] dark:text-[#7C7B75]">
            Powered by Deterministic Rules
          </span>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#8F8B82]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search cases..."
            className="w-full rounded-xl border border-[#ECE9E2] bg-[#FAF9F6] py-1.5 pr-3 pl-8 text-[12.5px] text-[#1A1A1A] placeholder:text-[#8F8B82] focus:border-[#0F5C4D] focus:bg-white focus:outline-none dark:border-[#333333] dark:bg-[#232323] dark:text-[#F3F2EE] dark:focus:bg-[#282828]"
          />
        </div>
      </div>

      {/* Wispr Flow Hairline List Rows */}
      <div className="mt-3 overflow-hidden rounded-2xl border border-[#ECE9E2] bg-white dark:border-[#2E2E2E] dark:bg-[#222222]">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#F3F0E8] text-[#6B6B6B] dark:bg-[#2C2C2C] dark:text-[#A1A09A]">
              <FileText className="h-5 w-5" />
            </div>
            <p className="mt-3 text-[14px] font-medium text-[#1A1A1A] dark:text-[#F3F2EE]">
              No matching intake cases
            </p>
            <p className="mt-1 text-[13px] text-[#6B6B6B] dark:text-[#A1A09A]">
              Start a new intake or load one of the seeded bilingual demo calls.
            </p>
            <button
              type="button"
              onClick={onNewCase}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#1A1A1A] px-4 py-2 text-[12.5px] font-medium text-white dark:bg-[#F3F2EE] dark:text-[#141414]"
            >
              <Mic className="h-3.5 w-3.5" />
              Start New Case
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#ECE9E2] dark:divide-[#2E2E2E]">
            {filtered.map(({ record, completeness, openConflicts }) => {
              const contractor = record.facts.find(
                (f) => f.active && f.fieldKey === "employer_contractor"
              )?.displayValue;
              const wage = record.facts.find(
                (f) => f.active && f.fieldKey === "promised_wage"
              )?.displayValue;
              const topGap = completeness.missingChips[0]?.label;

              return (
                <div
                  key={record.id}
                  className="group flex flex-col justify-between gap-3 px-5 py-3.5 transition-colors duration-150 hover:bg-[#FAF9F6] dark:hover:bg-[#282828] sm:flex-row sm:items-center"
                >
                  <button
                    type="button"
                    onClick={() => onOpenCase(record.id)}
                    className="flex min-w-0 flex-1 flex-col gap-1 text-left sm:flex-row sm:items-baseline sm:gap-5"
                  >
                    {/* Left timestamp / Case ID column (matching Wispr Flow "10:17pm") */}
                    <div className="w-28 shrink-0">
                      <div className="font-mono-code text-[11.5px] font-medium text-[#6B6B6B] dark:text-[#A1A09A]">
                        {record.caseNumber}
                      </div>
                      <div className="text-[11px] text-[#8F8B82] dark:text-[#7C7B75]">
                        {formatShortTime(record.updatedAt)}
                      </div>
                    </div>

                    {/* Middle content */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-[14px] font-medium text-[#1A1A1A] dark:text-[#F3F2EE]">
                          {record.title}
                        </span>
                        <span className="rounded-md bg-[#F3F0E8] px-1.5 py-0.5 text-[10.5px] font-medium text-[#4A463F] dark:bg-[#2E2E2E] dark:text-[#D0CFC8]">
                          {LANGUAGE_BADGES[record.language]}
                        </span>
                        {record.status === "approved" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F3F0] px-2 py-0.5 text-[10.5px] font-medium text-[#0F5C4D] dark:bg-[#16312A] dark:text-[#66CEB7]">
                            <CheckCircle2 className="h-3 w-3" />
                            Approved
                          </span>
                        )}
                        {openConflicts > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#FDEBEB] px-2 py-0.5 text-[10.5px] font-medium text-[#B42318] dark:bg-[#3A1E1E] dark:text-[#F28B82]">
                            <AlertTriangle className="h-3 w-3" />
                            {openConflicts} conflict
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[12px] text-[#6B6B6B] dark:text-[#A1A09A]">
                        {[
                          contractor ? `Contractor: ${contractor}` : null,
                          wage ? `Wage: ${wage}` : null,
                          topGap || null,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "Ready for voice or manual intake"}
                      </p>
                    </div>
                  </button>

                  {/* Right Metrics + Actions */}
                  <div className="flex shrink-0 items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenCase(record.id)}
                      className="tabular-nums text-right text-[12.5px] font-medium text-[#1A1A1A] dark:text-[#F3F2EE]"
                    >
                      {completeness.requiredComplete}/
                      {completeness.requiredTotal} req ·{" "}
                      <span className="text-[#6B6B6B] dark:text-[#A1A09A]">
                        {completeness.weightedScore}%
                      </span>
                    </button>

                    {record.status !== "approved" && cases.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteCase(record.id)}
                        title="Remove draft case"
                        aria-label={`Remove ${record.caseNumber}`}
                        className="rounded-lg p-1.5 text-[#8F8B82] opacity-0 transition-opacity duration-150 group-hover:opacity-100 hover:bg-[#FDEBEB] hover:text-[#B42318] focus:opacity-100 dark:hover:bg-[#3A1E1E] dark:hover:text-[#F28B82]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onOpenCase(record.id)}
                      aria-label={`Open ${record.caseNumber}`}
                      className="rounded-lg p-1 text-[#8F8B82] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#1A1A1A] dark:group-hover:text-[#F3F2EE]"
                    >
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
