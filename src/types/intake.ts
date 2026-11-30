export type CaseStatus = "draft" | "reviewing" | "approved";

export type { QueueFilterKey, WorkflowStatus } from "@/core/workflow-status";

export type IntakeLanguage = "auto" | "te-en" | "hi-en" | "ta-en" | "en";

export type SegmentLanguageCode = "en-IN" | "hi-IN" | "te-IN" | "ta-IN";

export type SpeakerRole = "caller" | "caseworker";

export type SegmentSourceType = "manual" | "stt" | "seed";

export type FactOrigin = "rule" | "llm" | "mock" | "caseworker";

export type EvidenceStatus = "Claimed" | "Verified" | "Unclear" | "Conflicting";

export type AuditAction =
  | "create"
  | "consent"
  | "transcript_add"
  | "transcript_edit"
  | "transcript_delete"
  | "transcribe"
  | "analyze"
  | "fact_edit"
  | "fact_verify"
  | "conflict_resolve"
  | "approve"
  | "reopen"
  | "export";

export interface TranscriptSegmentDto {
  id: string;
  caseId: string;
  sequence: number;
  speaker: SpeakerRole;
  languageCode: SegmentLanguageCode;
  languageLabel: string;
  text: string;
  originalText: string;
  englishTranslation: string | null;
  edited: boolean;
  confidence: number;
  unclearTokens: string[];
  sourceType: SegmentSourceType;
  createdAt: string;
}

export interface FactDto {
  id: string;
  caseId: string;
  fieldKey: string;
  valueJson: string;
  displayValue: string;
  sourceSegmentId: string | null;
  sourceQuote: string | null;
  confidence: number;
  origin: FactOrigin;
  evidenceStatus: EvidenceStatus;
  verificationBasis: string | null;
  verifiedBy: string | null;
  verifiedAt: string | null;
  conflictGroupId: string | null;
  resolutionReason: string | null;
  resolvedBy: string | null;
  resolvedAt: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuditEventDto {
  id: string;
  caseId: string;
  action: AuditAction;
  fieldKey: string | null;
  factId: string | null;
  summary: string;
  oldValue: string | null;
  newValue: string | null;
  reason: string | null;
  actor: string;
  createdAt: string;
}

export interface CaseSummaryDto {
  id: string;
  caseNumber: string;
  title: string;
  caseworkerName: string;
  status: CaseStatus;
  language: IntakeLanguage;
  consented: boolean;
  consentedAt: string | null;
  disclosureVersion: string;
  approvedAt: string | null;
  approvedBy: string | null;
  segmentCount: number;
  factCount: number;
  requiredComplete: number;
  requiredTotal: number;
  importantComplete: number;
  importantTotal: number;
  weightedScore: number;
  conflictCount: number;
  unclearCount: number;
  workflowStatus: import("@/core/workflow-status").WorkflowStatus;
  queueBucket: Exclude<import("@/core/workflow-status").QueueFilterKey, "all">;
  wasReopened: boolean;
  urgencyRank: number;
  complaintType: string | null;
  nextSuggestedAction: string;
  createdAt: string;
  updatedAt: string;
}

export interface CaseDetailDto
  extends Omit<
    CaseSummaryDto,
    | "segmentCount"
    | "factCount"
    | "requiredComplete"
    | "requiredTotal"
    | "importantComplete"
    | "importantTotal"
    | "weightedScore"
    | "conflictCount"
    | "unclearCount"
    | "workflowStatus"
    | "queueBucket"
    | "wasReopened"
    | "urgencyRank"
    | "complaintType"
    | "nextSuggestedAction"
  > {
  approvalOverrideReason: string | null;
  segments: TranscriptSegmentDto[];
  facts: FactDto[];
  auditEvents: AuditEventDto[];
}

export const INTAKE_LANGUAGE_OPTIONS: ReadonlyArray<{
  value: IntakeLanguage;
  label: string;
  shortLabel: string;
  defaultSegmentLang: SegmentLanguageCode;
}> = [
  {
    value: "auto",
    label: "Auto / Mixed Indic",
    shortLabel: "Mixed Indic",
    defaultSegmentLang: "en-IN",
  },
  {
    value: "te-en",
    label: "Telugu + English",
    shortLabel: "తెలుగు + EN",
    defaultSegmentLang: "te-IN",
  },
  {
    value: "hi-en",
    label: "Hindi + English",
    shortLabel: "हिन्दी + EN",
    defaultSegmentLang: "hi-IN",
  },
  {
    value: "ta-en",
    label: "Tamil + English",
    shortLabel: "தமிழ் + EN",
    defaultSegmentLang: "ta-IN",
  },
  {
    value: "en",
    label: "English (IN)",
    shortLabel: "English",
    defaultSegmentLang: "en-IN",
  },
];

export const SEGMENT_LANGUAGE_OPTIONS: ReadonlyArray<{
  code: SegmentLanguageCode;
  label: string;
}> = [
  { code: "en-IN", label: "EN / Mixed" },
  { code: "hi-IN", label: "हिन्दी + EN" },
  { code: "te-IN", label: "తెలుగు + EN" },
  { code: "ta-IN", label: "தமிழ் + EN" },
];

export function getSegmentLanguageLabel(code: SegmentLanguageCode): string {
  return (
    SEGMENT_LANGUAGE_OPTIONS.find((item) => item.code === code)?.label ??
    "EN / Mixed"
  );
}

export function getDefaultSegmentLanguage(
  intakeLanguage: IntakeLanguage
): SegmentLanguageCode {
  return (
    INTAKE_LANGUAGE_OPTIONS.find((item) => item.value === intakeLanguage)
      ?.defaultSegmentLang ?? "en-IN"
  );
}

export function getIntakeLanguageShortLabel(language: IntakeLanguage): string {
  return (
    INTAKE_LANGUAGE_OPTIONS.find((item) => item.value === language)
      ?.shortLabel ?? "Mixed Indic"
  );
}
