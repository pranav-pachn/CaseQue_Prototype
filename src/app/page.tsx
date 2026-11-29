"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CaseFact,
  CaseRecord,
  ConflictRecord,
  FieldKey,
  FollowupQuestion,
  LanguageCode,
  TranscriptSegment,
} from "@/core/types";
import { createBlankCase, SEED_CASES } from "@/core/seed";
import { FIELD_SPEC_MAP } from "@/core/fields";
import { canonicalizeFactValue } from "@/core/normalizers";
import { detectConflicts, runDeterministicExtraction } from "@/core/extraction";
import {
  computeCompleteness,
  generatePrioritizedFollowups,
} from "@/core/analysis";
import {
  loadCasesFromStorage,
  resetSeedCases,
  saveCasesToStorage,
} from "@/lib/storage";
import { NavTab, Sidebar } from "@/components/shared/Sidebar";
import { TopTitlebar } from "@/components/shared/TopTitlebar";
import { CaseQueueView } from "@/components/intake/CaseQueueView";
import { IntakeWorkspace } from "@/components/intake/IntakeWorkspace";
import { MicLanguagesView } from "@/components/intake/MicLanguagesView";
import { AuditExportView } from "@/components/review/AuditExportView";
import { ApprovalDialog } from "@/components/review/ApprovalDialog";
import { useThemeMode } from "@/hooks/use-theme";

export default function HomePage() {
  const { themeMode, setThemeMode } = useThemeMode();
  const [cases, setCases] = useState<CaseRecord[]>(SEED_CASES);
  const [hydrated, setHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>("queue");
  const [activeCaseId, setActiveCaseId] = useState<string>(SEED_CASES[0].id);
  const [approvalOpen, setApprovalOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Guided Live Call Transcript Demo state
  const [liveDemoActive, setLiveDemoActive] = useState(false);
  const [liveDemoStep, setLiveDemoStep] = useState(0);
  const [liveDemoAutoPlay, setLiveDemoAutoPlay] = useState(false);
  const [demoStreaming, setDemoStreaming] = useState(false);
  const [demoInterimText, setDemoInterimText] = useState("");
  const [demoAudioLevels, setDemoAudioLevels] = useState<number[]>([
    0.2, 0.3, 0.4, 0.25, 0.45, 0.3, 0.22, 0.36, 0.28, 0.18,
  ]);
  const demoCancelRef = useRef(0);

  // Hydrate from localStorage on mount
  useEffect(() => {
    const loaded = loadCasesFromStorage();
    setCases(loaded);
    if (loaded.length > 0) {
      setActiveCaseId(loaded[0].id);
    }
    setHydrated(true);
  }, []);

  // Persist changes
  useEffect(() => {
    if (!hydrated) return;
    saveCasesToStorage(cases);
  }, [cases, hydrated]);

  const activeCase = useMemo(
    () => cases.find((c) => c.id === activeCaseId) || cases[0] || null,
    [cases, activeCaseId]
  );

  const activeCompleteness = useMemo(
    () => (activeCase ? computeCompleteness(activeCase) : null),
    [activeCase]
  );

  const activeFollowups = useMemo(
    () =>
      activeCase && activeCompleteness
        ? generatePrioritizedFollowups(activeCase, activeCompleteness)
        : [],
    [activeCase, activeCompleteness]
  );

  const updateActiveCase = useCallback(
    (updater: (prev: CaseRecord) => CaseRecord) => {
      setCases((prevList) =>
        prevList.map((c) =>
          c.id === activeCaseId
            ? { ...updater(c), updatedAt: new Date().toISOString() }
            : c
        )
      );
    },
    [activeCaseId]
  );

  const handleOpenCase = (caseId: string) => {
    setActiveCaseId(caseId);
    setActiveTab("workspace");
  };

  const handleNewCase = () => {
    const fresh = createBlankCase("Priya Sharma");
    setCases((prev) => [fresh, ...prev]);
    setActiveCaseId(fresh.id);
    setActiveTab("workspace");
  };

  const handleLoadDemo = (demoId: string) => {
    const exists = cases.find((c) => c.id === demoId);
    if (exists) {
      setActiveCaseId(demoId);
      setActiveTab("workspace");
      return;
    }
    const seedMatch = SEED_CASES.find((c) => c.id === demoId);
    if (seedMatch) {
      setCases((prev) => [seedMatch, ...prev]);
      setActiveCaseId(seedMatch.id);
      setActiveTab("workspace");
    }
  };

  const handleResetDemo = () => {
    const freshSeeds = resetSeedCases();
    setCases(freshSeeds);
    setActiveCaseId(freshSeeds[0].id);
    setActiveTab("queue");
  };

  const handleDeleteCase = (caseId: string) => {
    setCases((prev) => {
      const next = prev.filter((c) => c.id !== caseId);
      if (activeCaseId === caseId && next.length > 0) {
        setActiveCaseId(next[0].id);
      }
      return next;
    });
  };

  const handleUpdateTitle = (title: string) => {
    updateActiveCase((c) => ({ ...c, title }));
  };

  const handleToggleConsent = (consented: boolean) => {
    updateActiveCase((c) => ({
      ...c,
      consent: {
        ...c.consent,
        consented,
        consentedAt: consented ? new Date().toISOString() : null,
      },
      auditEvents: [
        ...c.auditEvents,
        {
          id: `aud-${Date.now()}`,
          action: "consent",
          summary: consented
            ? "Caller recording consent recorded"
            : "Caller recording consent withdrawn",
          actor: c.caseworkerName,
          timestamp: new Date().toISOString(),
        },
      ],
    }));
  };

  const handleChangeLanguage = (language: LanguageCode) => {
    updateActiveCase((c) => ({
      ...c,
      language,
    }));
  };

  const handleAddSegment = useCallback(
    (payload: {
      speaker: "caller" | "caseworker";
      text: string;
      englishTranslation?: string;
      confidence?: number;
      unclearTokens?: string[];
      languageCode?: "hi-IN" | "te-IN" | "ta-IN" | "en-IN";
      languageLabel?: string;
    }) => {
      updateActiveCase((c) => {
        if (c.status === "approved") return c;
        const nextSeg: TranscriptSegment = {
          id: `seg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          sequence: c.segments.length + 1,
          speaker: payload.speaker,
          languageLabel:
            payload.languageLabel ||
            (c.language === "te-en"
              ? "తెలుగు + EN"
              : c.language === "hi-en"
              ? "हिन्दी + EN"
              : c.language === "ta-en"
              ? "தமிழ் + EN"
              : "EN / Mixed"),
          languageCode: payload.languageCode || "en-IN",
          text: payload.text,
          englishTranslation: payload.englishTranslation,
          originalText: payload.text,
          edited: false,
          confidence: payload.confidence ?? 0.9,
          unclearTokens: payload.unclearTokens,
          createdAt: new Date().toISOString(),
        };

        const withSeg: CaseRecord = {
          ...c,
          status: c.status === "draft" ? "reviewing" : c.status,
          segments: [...c.segments, nextSeg],
        };

        const extracted = runDeterministicExtraction(withSeg);
        const workerNameFact = extracted.facts.find(
          (f) => f.active && f.fieldKey === "worker_name"
        );
        const updatedTitle =
          c.title === "New Voice Intake" && workerNameFact
            ? `${workerNameFact.displayValue} — Wage intake`
            : c.title;

        return {
          ...withSeg,
          title: updatedTitle,
          facts: extracted.facts,
          conflicts: extracted.conflicts,
          auditEvents: [
            ...withSeg.auditEvents,
            {
              id: `aud-${Date.now()}`,
              action: "transcript_add",
              summary: `Added ${payload.speaker} transcript line (${
                extracted.newlyAddedCount
              } fact${extracted.newlyAddedCount === 1 ? "" : "s"} extracted)`,
              actor: c.caseworkerName,
              timestamp: new Date().toISOString(),
            },
          ],
        };
      });
    },
    [updateActiveCase]
  );

  const handleEditSegment = (segmentId: string, newText: string) => {
    updateActiveCase((c) => {
      if (c.status === "approved") return c;
      const updatedSegments = c.segments.map((seg) =>
        seg.id === segmentId
          ? { ...seg, text: newText, edited: true, confidence: 0.92, unclearTokens: undefined }
          : seg
      );
      const nextCase: CaseRecord = { ...c, segments: updatedSegments };
      const extracted = runDeterministicExtraction(nextCase);
      return {
        ...nextCase,
        facts: extracted.facts,
        conflicts: extracted.conflicts,
        auditEvents: [
          ...c.auditEvents,
          {
            id: `aud-${Date.now()}`,
            action: "transcript_edit",
            summary: "Edited transcript wording and re-ran extraction",
            actor: c.caseworkerName,
            timestamp: new Date().toISOString(),
          },
        ],
      };
    });
  };

  const handleReanalyze = () => {
    updateActiveCase((c) => {
      const extracted = runDeterministicExtraction(c);
      return {
        ...c,
        facts: extracted.facts,
        conflicts: extracted.conflicts,
        auditEvents: [
          ...c.auditEvents,
          {
            id: `aud-${Date.now()}`,
            action: "analyze",
            summary: `Re-ran deterministic extraction (${extracted.newlyAddedCount} new facts)`,
            actor: "Deterministic Extractor",
            timestamp: new Date().toISOString(),
          },
        ],
      };
    });
  };

  const handleSimulateNextLine = () => {
    if (!activeCase?.simulatedQueue || activeCase.simulatedQueue.length === 0) {
      return;
    }
    const [nextItem, ...rest] = activeCase.simulatedQueue;
    updateActiveCase((c) => ({
      ...c,
      simulatedQueue: rest,
    }));
    handleAddSegment({
      speaker: nextItem.speaker,
      text: nextItem.text,
      englishTranslation: nextItem.englishTranslation,
      confidence: nextItem.confidence,
      unclearTokens: nextItem.unclearTokens,
      languageCode: nextItem.languageCode,
      languageLabel: nextItem.languageLabel,
    });
  };

  const handleSimulateNoisyLine = () => {
    handleAddSegment({
      speaker: "caller",
      text: "Sir... background traffic noise... work started around 10 August or maybe 18 August, promised ₹14,500...",
      confidence: 0.46,
      unclearTokens: ["10 August or maybe 18 August", "₹14,500"],
      languageCode: "en-IN",
      languageLabel: "Low Clarity",
    });
  };

  const handleMarkFollowupAsked = (q: FollowupQuestion) => {
    updateActiveCase((c) => ({
      ...c,
      askedFollowupIds: Array.from(new Set([...c.askedFollowupIds, q.id])),
      segments: [
        ...c.segments,
        {
          id: `seg-q-${Date.now()}`,
          sequence: c.segments.length + 1,
          speaker: "caseworker",
          languageLabel: "Ask Next",
          languageCode: "en-IN",
          text: q.english,
          originalText: q.english,
          edited: false,
          confidence: 1,
          createdAt: new Date().toISOString(),
        },
      ],
      auditEvents: [
        ...c.auditEvents,
        {
          id: `aud-${Date.now()}`,
          action: "followup_asked",
          fieldKey: q.fieldKey,
          summary: `Asked follow-up: "${q.english}"`,
          actor: c.caseworkerName,
          timestamp: new Date().toISOString(),
        },
      ],
    }));
  };

  const handleEditFact = (
    fieldKey: FieldKey,
    factId: string | null,
    newValue: string
  ) => {
    updateActiveCase((c) => {
      if (c.status === "approved") return c;
      const spec = FIELD_SPEC_MAP[fieldKey];
      const canonical = canonicalizeFactValue(fieldKey, newValue);
      let nextFacts: CaseFact[];
      let oldVal: string | undefined;

      if (factId) {
        nextFacts = c.facts.map((f) => {
          if (f.id === factId) {
            oldVal = f.displayValue;
            return {
              ...f,
              displayValue: newValue,
              valueJson: canonical,
              origin: "caseworker",
              confidence: 1,
              evidenceStatus:
                f.evidenceStatus === "Verified" ? "Verified" : "Claimed",
            };
          }
          return f;
        });
      } else {
        const added: CaseFact = {
          id: `fact-cw-${fieldKey}-${Date.now()}`,
          fieldKey,
          valueJson: canonical,
          displayValue: newValue,
          sourceSegmentId: null,
          sourceQuote: null,
          confidence: 1,
          origin: "caseworker",
          evidenceStatus: "Claimed",
          active: true,
          createdAt: new Date().toISOString(),
        };
        nextFacts = [...c.facts, added];
      }

      const nextConflicts = detectConflicts(nextFacts, c.conflicts);

      return {
        ...c,
        facts: nextFacts,
        conflicts: nextConflicts,
        auditEvents: [
          ...c.auditEvents,
          {
            id: `aud-${Date.now()}`,
            action: "edit",
            fieldKey,
            summary: `Updated ${spec.label} to "${newValue}"`,
            oldValue: oldVal,
            newValue,
            actor: c.caseworkerName,
            timestamp: new Date().toISOString(),
          },
        ],
      };
    });
  };

  const handleVerifyFact = (factId: string, basis: string) => {
    updateActiveCase((c) => {
      if (c.status === "approved") return c;
      let targetKey: FieldKey | undefined;
      const nextFacts = c.facts.map((f) => {
        if (f.id === factId) {
          targetKey = f.fieldKey;
          return {
            ...f,
            evidenceStatus: "Verified" as const,
            verificationBasis: basis,
            verifiedBy: c.caseworkerName,
            verifiedAt: new Date().toISOString(),
          };
        }
        return f;
      });

      return {
        ...c,
        facts: nextFacts,
        auditEvents: [
          ...c.auditEvents,
          {
            id: `aud-${Date.now()}`,
            action: "verify",
            fieldKey: targetKey,
            factId,
            summary: `Verified field with basis: "${basis}"`,
            reason: basis,
            actor: c.caseworkerName,
            timestamp: new Date().toISOString(),
          },
        ],
      };
    });
  };

  const handleResolveConflict = (
    conflict: ConflictRecord,
    chosenFactId: string | null,
    resolvedValue: string,
    reason: string
  ) => {
    updateActiveCase((c) => {
      if (c.status === "approved") return c;
      const canonical = canonicalizeFactValue(conflict.fieldKey, resolvedValue);
      const ts = new Date().toISOString();

      // Mark older conflicting assertions inactive except chosen, or insert resolved assertion
      let matchedChosen = false;
      const updatedFacts = c.facts.map((f) => {
        if (f.fieldKey !== conflict.fieldKey || !f.active) return f;
        if (chosenFactId && f.id === chosenFactId) {
          matchedChosen = true;
          return {
            ...f,
            displayValue: resolvedValue,
            valueJson: canonical,
            evidenceStatus: "Claimed" as const,
          };
        }
        return { ...f, active: false };
      });

      if (!matchedChosen) {
        updatedFacts.push({
          id: `fact-resolved-${conflict.fieldKey}-${Date.now()}`,
          fieldKey: conflict.fieldKey,
          valueJson: canonical,
          displayValue: resolvedValue,
          sourceSegmentId: conflict.assertions[0]?.sourceSegmentId || null,
          sourceQuote: conflict.assertions[0]?.sourceQuote || null,
          confidence: 1,
          origin: "caseworker",
          evidenceStatus: "Claimed",
          active: true,
          createdAt: ts,
        });
      }

      const updatedConflicts = c.conflicts.map((conf) =>
        conf.id === conflict.id
          ? {
              ...conf,
              resolved: true,
              resolvedFactId: chosenFactId || undefined,
              resolvedValue,
              resolutionReason: reason,
              resolvedBy: c.caseworkerName,
              resolvedAt: ts,
            }
          : conf
      );

      return {
        ...c,
        facts: updatedFacts,
        conflicts: updatedConflicts,
        auditEvents: [
          ...c.auditEvents,
          {
            id: `aud-${Date.now()}`,
            action: "resolve",
            fieldKey: conflict.fieldKey,
            summary: `Resolved ${conflict.fieldLabel} conflict -> ${resolvedValue}`,
            reason,
            actor: c.caseworkerName,
            timestamp: ts,
          },
        ],
      };
    });
  };

  const handleConfirmApprove = ({
    approverName,
    overrideReason,
  }: {
    approverName: string;
    overrideReason?: string;
  }) => {
    const ts = new Date().toISOString();
    updateActiveCase((c) => ({
      ...c,
      status: "approved",
      approvedAt: ts,
      approvedBy: approverName,
      approvalOverrideReason: overrideReason || null,
      auditEvents: [
        ...c.auditEvents,
        {
          id: `aud-${Date.now()}`,
          action: "approve",
          summary: overrideReason
            ? `Approved with override: ${overrideReason}`
            : "Approved intake record and locked for export",
          reason: overrideReason,
          actor: approverName,
          timestamp: ts,
        },
      ],
    }));
    setApprovalOpen(false);
    setActiveTab("audit");
  };

  const handleReopenCase = () => {
    updateActiveCase((c) => ({
      ...c,
      status: "reviewing",
      approvedAt: null,
      approvedBy: null,
      auditEvents: [
        ...c.auditEvents,
        {
          id: `aud-${Date.now()}`,
          action: "reopen",
          summary: "Reopened approved record for editing",
          actor: c.caseworkerName,
          timestamp: new Date().toISOString(),
        },
      ],
    }));
  };

  // --- Guided Live Call Transcript Demo Runner ---
  const createLiveDemoSession = useCallback(
    (autoPlay = true) => {
      demoCancelRef.current += 1;
      const ts = new Date().toISOString();
      const freshDemo: CaseRecord = {
        id: "case-live-demo",
        caseNumber: "CC-2026-LIVE",
        title: "Ramesh Naik — Live Call Demo (Telugu-English)",
        caseworkerName: "Priya Sharma",
        status: "draft",
        language: "te-en",
        consent: {
          consented: false,
          consentedAt: null,
          caseworkerName: "Priya Sharma",
          disclosureVersion: "v1.2-helpline-consent",
        },
        segments: [],
        facts: [],
        conflicts: [],
        askedFollowupIds: [],
        auditEvents: [
          {
            id: `aud-live-${Date.now()}`,
            action: "create",
            summary: "Started Live Call Transcript Demo CC-2026-LIVE",
            actor: "Priya Sharma",
            timestamp: ts,
          },
        ],
        createdAt: ts,
        updatedAt: ts,
        approvedAt: null,
        approvedBy: null,
      };

      setCases((prev) => [
        freshDemo,
        ...prev.filter((c) => c.id !== "case-live-demo"),
      ]);
      setActiveCaseId("case-live-demo");
      setActiveTab("workspace");
      setDemoStreaming(false);
      setDemoInterimText("");
      setLiveDemoStep(0);
      setLiveDemoActive(true);
      setLiveDemoAutoPlay(autoPlay);
    },
    []
  );

  const streamSpeechLine = useCallback(
    async (
      runToken: number,
      payload: {
        speaker: "caller" | "caseworker";
        text: string;
        englishTranslation?: string;
        confidence: number;
        unclearTokens?: string[];
        languageCode: "hi-IN" | "te-IN" | "ta-IN" | "en-IN";
        languageLabel: string;
      }
    ) => {
      setDemoStreaming(true);
      const words = payload.text.split(" ");
      let acc = "";
      for (let i = 0; i < words.length; i++) {
        if (demoCancelRef.current !== runToken) {
          setDemoStreaming(false);
          setDemoInterimText("");
          return false;
        }
        acc = acc ? `${acc} ${words[i]}` : words[i];
        setDemoInterimText(acc);
        setDemoAudioLevels(
          Array.from({ length: 10 }, () => 0.25 + Math.random() * 0.72)
        );
        await new Promise((r) => setTimeout(r, 42));
      }
      if (demoCancelRef.current !== runToken) {
        setDemoStreaming(false);
        setDemoInterimText("");
        return false;
      }
      setDemoInterimText("");
      setDemoStreaming(false);
      handleAddSegment(payload);
      return true;
    },
    [handleAddSegment]
  );

  const advanceLiveDemoStep = useCallback(async () => {
    if (demoStreaming || !liveDemoActive) return;
    const runToken = demoCancelRef.current;

    if (liveDemoStep === 0) {
      // Step 1: Record consent + stream initial Telugu-English intro & ₹15,000 promise
      if (!activeCase?.consent.consented) {
        handleToggleConsent(true);
      }
      setLiveDemoStep(1);
      const ok1 = await streamSpeechLine(runToken, {
        speaker: "caller",
        languageLabel: "తెలుగు + EN",
        languageCode: "te-IN",
        text: "నమస్తే మేడం, నా పేరు Ramesh Naik. నేను Madhapur, Hyderabad లో construction mason గా పని చేస్తున్నాను.",
        englishTranslation:
          "Hello madam, my name is Ramesh Naik. I am working as a construction mason in Madhapur, Hyderabad.",
        confidence: 0.94,
      });
      if (!ok1) return;
      await streamSpeechLine(runToken, {
        speaker: "caller",
        languageLabel: "తెలుగు + EN",
        languageCode: "te-IN",
        text: "Mesthri Venkat Rao నన్ను Cyberabad Tower B site దగ్గర పనిలో పెట్టారు. నెలకు ₹15,000 జీతం అని చెప్పారు, మూడు నెలలు పని చేశాను.",
        englishTranslation:
          "Contractor Venkat Rao put me to work at Cyberabad Tower B site. He promised ₹15,000 per month salary, and I worked for three months.",
        confidence: 0.91,
      });
      return;
    }

    if (liveDemoStep === 1) {
      // Step 2: Stream contradiction (₹12,000 vs ₹15,000) + low-clarity noise line
      setLiveDemoStep(2);
      const ok3 = await streamSpeechLine(runToken, {
        speaker: "caller",
        languageLabel: "తెలుగు + EN",
        languageCode: "te-IN",
        text: "కానీ మొన్న అడిగితే ₹12,000 మాత్రమే అని అంటున్నారు. ఇప్పటివరకు ₹5,000 మాత్రమే cash ఇచ్చారు. నా ఫోన్ నంబర్ 98490 22114.",
        englishTranslation:
          "But when I asked recently, he says only ₹12,000. So far he paid only ₹5,000 in cash. My phone number is 98490 22114.",
        confidence: 0.89,
      });
      if (!ok3) return;
      await streamSpeechLine(runToken, {
        speaker: "caller",
        languageLabel: "తెలుగు + EN",
        languageCode: "te-IN",
        text: "పని August లో ఎప్పుడో start చేశాను, exact date గుర్తులేదు... నా దగ్గర WhatsApp messages ఉన్నాయి. బకాయి జీతం ఇప్పించండి మేడం.",
        englishTranslation:
          "I started work sometime in August, I don't remember the exact date... I have WhatsApp messages. Please help recover my pending salary.",
        confidence: 0.54,
        unclearTokens: ["August లో ఎప్పుడో", "exact date గుర్తులేదు"],
      });
      return;
    }

    if (liveDemoStep === 2) {
      // Step 3: Ask Next follow-up + caller reply filling phone, Oct 10, ₹40,000 owed, Suresh
      setLiveDemoStep(3);
      if (activeFollowups[0]) {
        handleMarkFollowupAsked(activeFollowups[0]);
      }
      await new Promise((r) => setTimeout(r, 450));
      if (demoCancelRef.current !== runToken) return;
      await streamSpeechLine(runToken, {
        speaker: "caller",
        languageLabel: "తెలుగు + EN",
        languageCode: "te-IN",
        text: "అవును మేడం, Mesthri Venkat Rao phone number 98661 44509. Last payment October 10 నాడు ఇచ్చారు. మేము August 14 న పని start చేశాము. Total ₹40,000 బకాయి రావాలి. Co-worker Suresh కూడా అక్కడే పని చేశాడు.",
        englishTranslation:
          "Yes madam, contractor Venkat Rao's phone number is 98661 44509. Last payment was on October 10. We started work on August 14. Total ₹40,000 balance is owed. Co-worker Suresh also worked there.",
        confidence: 0.92,
      });
      return;
    }

    if (liveDemoStep === 3) {
      // Step 4: Caseworker resolves conflict & verifies promised wage with basis
      setLiveDemoStep(4);
      const openConflict = activeCase?.conflicts.find((c) => !c.resolved);
      if (openConflict) {
        const chosen =
          openConflict.assertions.find((a) =>
            a.displayValue.includes("15,000")
          ) || openConflict.assertions[0];
        handleResolveConflict(
          openConflict,
          chosen?.id || null,
          chosen?.displayValue || "₹15,000 / month",
          "Caller confirmed ₹15,000 was agreed initially before contractor offered ₹12,000"
        );
        if (chosen) {
          setTimeout(() => {
            if (demoCancelRef.current !== runToken) return;
            handleVerifyFact(
              chosen.id,
              "Caller confirmed verbally + WhatsApp chat screenshot"
            );
          }, 250);
        }
      }
      return;
    }

    if (liveDemoStep === 4) {
      // Step 5: Highlight Approve & Export readiness
      setLiveDemoStep(5);
      setLiveDemoAutoPlay(false);
    }
  }, [
    activeCase,
    activeFollowups,
    demoStreaming,
    handleMarkFollowupAsked,
    handleResolveConflict,
    handleVerifyFact,
    liveDemoActive,
    liveDemoStep,
    streamSpeechLine,
  ]);

  useEffect(() => {
    if (!liveDemoActive || !liveDemoAutoPlay || demoStreaming) return;
    if (liveDemoStep >= 5) {
      setLiveDemoAutoPlay(false);
      return;
    }
    const delay = liveDemoStep === 0 ? 1100 : 2100;
    const t = setTimeout(() => {
      advanceLiveDemoStep();
    }, delay);
    return () => clearTimeout(t);
  }, [
    advanceLiveDemoStep,
    demoStreaming,
    liveDemoActive,
    liveDemoAutoPlay,
    liveDemoStep,
  ]);

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F4EE] dark:bg-[#141414] lg:h-screen lg:overflow-hidden">
      <TopTitlebar
        sidebarCollapsed={sidebarCollapsed}
        themeMode={themeMode}
        onChangeTheme={setThemeMode}
        onToggleSidebar={() => setSidebarCollapsed((v) => !v)}
        onOpenAudit={() => setActiveTab("audit")}
        onOpenSettings={() => setActiveTab("mic-languages")}
      />

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row lg:overflow-hidden">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          activeCase={activeCase}
          onResetDemo={handleResetDemo}
          totalCases={cases.length}
          collapsed={sidebarCollapsed}
          themeMode={themeMode}
          onChangeTheme={setThemeMode}
        />

        {/* Wispr Flow Main Rounded Sheet Container */}
        <main className="min-h-0 flex-1 px-2 pb-2 sm:px-3 sm:pb-3 lg:overflow-hidden">
          <div className="h-full overflow-y-auto rounded-[18px] border border-[#EAE7DF] bg-white shadow-[0_2px_18px_rgba(26,26,26,0.03)] dark:border-[#2B2B2B] dark:bg-[#1D1D1D] dark:shadow-none">
            {activeTab === "queue" && (
              <CaseQueueView
                cases={cases}
                onOpenCase={(id) => {
                  if (id !== "case-live-demo") {
                    demoCancelRef.current += 1;
                    setLiveDemoActive(false);
                    setLiveDemoAutoPlay(false);
                    setDemoStreaming(false);
                    setDemoInterimText("");
                  }
                  handleOpenCase(id);
                }}
                onNewCase={() => {
                  demoCancelRef.current += 1;
                  setLiveDemoActive(false);
                  handleNewCase();
                }}
                onLoadDemo={(id) => {
                  demoCancelRef.current += 1;
                  setLiveDemoActive(false);
                  handleLoadDemo(id);
                }}
                onStartLiveDemo={() => createLiveDemoSession(true)}
                onDeleteCase={handleDeleteCase}
              />
            )}

            {activeTab === "workspace" && activeCase && activeCompleteness && (
              <IntakeWorkspace
                caseRecord={activeCase}
                completeness={activeCompleteness}
                followups={activeFollowups}
                sidebarCollapsed={sidebarCollapsed}
                liveDemoActive={
                  liveDemoActive && activeCase.id === "case-live-demo"
                }
                liveDemoStep={liveDemoStep}
                liveDemoAutoPlay={liveDemoAutoPlay}
                demoStreaming={demoStreaming}
                demoInterimText={demoInterimText}
                demoAudioLevels={demoAudioLevels}
                onToggleDemoAutoPlay={() =>
                  setLiveDemoAutoPlay((v) => !v)
                }
                onNextDemoStep={advanceLiveDemoStep}
                onRestartDemo={() => createLiveDemoSession(false)}
                onExitDemo={() => {
                  demoCancelRef.current += 1;
                  setLiveDemoActive(false);
                  setLiveDemoAutoPlay(false);
                  setDemoStreaming(false);
                  setDemoInterimText("");
                }}
                onBackToQueue={() => setActiveTab("queue")}
                onUpdateTitle={handleUpdateTitle}
                onToggleConsent={handleToggleConsent}
                onChangeLanguage={handleChangeLanguage}
                onAddSegment={handleAddSegment}
                onEditSegment={handleEditSegment}
                onReanalyze={handleReanalyze}
                onSimulateNextLine={handleSimulateNextLine}
                onSimulateNoisyLine={handleSimulateNoisyLine}
                onMarkFollowupAsked={handleMarkFollowupAsked}
                onEditFact={handleEditFact}
                onVerifyFact={handleVerifyFact}
                onResolveConflict={handleResolveConflict}
                onOpenApproval={() => setApprovalOpen(true)}
                onReopenCase={handleReopenCase}
                onOpenExport={() => setActiveTab("audit")}
                onOpenMicTest={() => setActiveTab("mic-languages")}
              />
            )}

            {activeTab === "mic-languages" && (
              <MicLanguagesView
                selectedLanguage={activeCase?.language || "te-en"}
                onSelectLanguage={handleChangeLanguage}
                onBackToWorkspace={() => setActiveTab("workspace")}
              />
            )}

            {activeTab === "audit" && (
              <AuditExportView
                caseRecord={activeCase}
                completeness={activeCompleteness}
                onOpenApproval={() => setApprovalOpen(true)}
                onReopenCase={handleReopenCase}
                onBackToWorkspace={() => setActiveTab("workspace")}
              />
            )}
          </div>
        </main>
      </div>

      {activeCase && activeCompleteness && (
        <ApprovalDialog
          open={approvalOpen}
          caseRecord={activeCase}
          completeness={activeCompleteness}
          onClose={() => setApprovalOpen(false)}
          onConfirmApprove={handleConfirmApprove}
        />
      )}
    </div>
  );
}
