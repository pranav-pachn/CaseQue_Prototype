export type CaseStatus = "draft" | "reviewing" | "approved";

export type LanguageCode =
  | "auto"
  | "te-en"
  | "hi-en"
  | "ta-en"
  | "en";

export type FieldTier = "required" | "important" | "optional";

export type FieldKey =
  | "worker_name"
  | "worker_location"
  | "employer_contractor"
  | "job_type"
  | "work_start_date"
  | "promised_wage"
  | "complaint_description"
  | "worker_contact"
  | "contractor_contact"
  | "workplace"
  | "work_end_date"
  | "amount_received"
  | "amount_owed"
  | "last_payment_date"
  | "evidence_available"
  | "requested_assistance"
  | "witnesses"
  | "timeline_events";

export type EvidenceStatus =
  | "Claimed"
  | "Verified"
  | "Unclear"
  | "Conflicting";

export type FieldCompletenessStatus =
  | "Missing"
  | "Unclear"
  | "Needs confirmation"
  | "Conflicting"
  | "Complete";

export type FactOrigin = "rule" | "llm" | "caseworker";

export interface FieldSpec {
  key: FieldKey;
  label: string;
  tier: FieldTier;
  weight: 3 | 2 | 1;
  group: "worker" | "contractor_work" | "wages" | "evidence_next";
  placeholder: string;
  conflictSensitive?: boolean;
  missingChipLabel: string;
}

export interface ConsentRecord {
  consented: boolean;
  consentedAt: string | null;
  caseworkerName: string;
  disclosureVersion: string;
}

export interface TranscriptSegment {
  id: string;
  sequence: number;
  speaker: "caller" | "caseworker";
  languageLabel: string;
  languageCode: "hi-IN" | "te-IN" | "ta-IN" | "en-IN";
  text: string;
  englishTranslation?: string;
  originalText: string;
  edited: boolean;
  confidence: number; // 0..1; < 0.6 triggers low-confidence warning & dotted underline
  unclearTokens?: string[];
  createdAt: string;
}

export type SpeechEngineMode =
  | "local-whisper"
  | "browser-web-speech"
  | "groq"
  | "gemini"
  | "sarvam";

export interface SpeechEngineSettings {
  engine: SpeechEngineMode;
  whisperModel: "Xenova/whisper-tiny" | "Xenova/whisper-base" | "Xenova/whisper-small";
  autoTranslateToEnglish: boolean;
  groqApiKey: string;
  geminiApiKey: string;
  sarvamApiKey: string;
}

export interface CaseFact {
  id: string;
  fieldKey: FieldKey;
  valueJson: string; // normalized canonical representation
  displayValue: string;
  sourceSegmentId: string | null;
  sourceQuote: string | null;
  confidence: number;
  origin: FactOrigin;
  evidenceStatus: EvidenceStatus;
  verificationBasis?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  active: boolean;
  createdAt: string;
}

export interface ConflictRecord {
  id: string;
  fieldKey: FieldKey;
  fieldLabel: string;
  tier: FieldTier;
  assertions: CaseFact[];
  resolved: boolean;
  resolvedFactId?: string;
  resolvedValue?: string;
  resolutionReason?: string;
  resolvedBy?: string;
  resolvedAt?: string;
}

export interface FollowupQuestion {
  id: string;
  fieldKey: FieldKey;
  priorityRank: number; // 1..5 per blueprint section 8
  reasonLabel: string;
  english: string;
  hindi: string;
  telugu: string;
  tamil: string;
  templateLabel: "Prepared template (reviewed)" | "Prepared template (unverified)";
  asked: boolean;
  askedAt?: string;
}

export interface AuditEvent {
  id: string;
  action:
    | "create"
    | "consent"
    | "transcript_add"
    | "transcript_edit"
    | "analyze"
    | "edit"
    | "verify"
    | "resolve"
    | "followup_asked"
    | "approve"
    | "reopen"
    | "export";
  fieldKey?: FieldKey;
  factId?: string;
  summary: string;
  oldValue?: string;
  newValue?: string;
  reason?: string;
  actor: string;
  timestamp: string;
}

export interface CompletenessSummary {
  weightedScore: number; // 0..100
  requiredComplete: number;
  requiredTotal: number;
  importantComplete: number;
  importantTotal: number;
  optionalComplete: number;
  optionalTotal: number;
  fieldStatuses: Record<FieldKey, FieldCompletenessStatus>;
  missingChips: Array<{ fieldKey: FieldKey; label: string; tier: FieldTier }>;
  blockerReasons: string[];
}

export interface CaseRecord {
  id: string;
  caseNumber: string;
  title: string;
  caseworkerName: string;
  status: CaseStatus;
  language: LanguageCode;
  consent: ConsentRecord;
  segments: TranscriptSegment[];
  facts: CaseFact[];
  conflicts: ConflictRecord[];
  askedFollowupIds: string[];
  auditEvents: AuditEvent[];
  simulatedQueue?: Array<{
    speaker: "caller" | "caseworker";
    languageLabel: string;
    languageCode: "hi-IN" | "te-IN" | "ta-IN" | "en-IN";
    text: string;
    englishTranslation?: string;
    confidence: number;
    unclearTokens?: string[];
  }>;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  approvedBy: string | null;
  approvalOverrideReason?: string | null;
}

export type AppFeedbackTone = "calm" | "listening" | "warning" | "conflict" | "success";

export interface CopilotStatusMessage {
  tone: AppFeedbackTone;
  text: string;
}
