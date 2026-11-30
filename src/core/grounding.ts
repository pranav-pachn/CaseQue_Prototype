import {
  EvidenceStatus,
  FactOrigin,
  TranscriptSegmentDto,
} from "@/types/intake";
import { FieldKey, isValidFieldKey } from "./fields";
import { canonicalizeFactValue, normalizeDisplayValue } from "./normalizers";

export interface CandidateFactInput {
  fieldKey: FieldKey;
  displayValue: string;
  sourceSegmentId?: string | null;
  sourceQuote?: string | null;
  confidence?: number;
  origin: FactOrigin;
}

export interface GroundedCandidateFact {
  fieldKey: FieldKey;
  valueJson: string;
  displayValue: string;
  sourceSegmentId: string | null;
  sourceQuote: string | null;
  confidence: number;
  origin: FactOrigin;
  evidenceStatus: EvidenceStatus;
}

export type GroundingResult =
  | { grounded: true; fact: GroundedCandidateFact }
  | { grounded: false; reason: string };

function normalizeForMatch(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

function segmentContainsQuote(
  segment: TranscriptSegmentDto,
  quote: string
): boolean {
  const normQuote = normalizeForMatch(quote);
  if (!normQuote) return false;

  const textNorm = normalizeForMatch(segment.text);
  const origNorm = normalizeForMatch(segment.originalText);
  const enNorm = segment.englishTranslation
    ? normalizeForMatch(segment.englishTranslation)
    : "";

  return (
    textNorm.includes(normQuote) ||
    origNorm.includes(normQuote) ||
    (Boolean(enNorm) && enNorm.includes(normQuote))
  );
}

export function groundCandidateFact(
  candidate: CandidateFactInput,
  segments: ReadonlyArray<TranscriptSegmentDto>
): GroundingResult {
  if (!isValidFieldKey(candidate.fieldKey)) {
    return {
      grounded: false,
      reason: `Unknown field key "${candidate.fieldKey}".`,
    };
  }

  const displayValue = normalizeDisplayValue(
    candidate.fieldKey,
    candidate.displayValue
  );
  if (!displayValue) {
    return { grounded: false, reason: "Candidate displayValue is empty." };
  }

  const valueJson = canonicalizeFactValue(candidate.fieldKey, displayValue);
  const rawConfidence =
    typeof candidate.confidence === "number" &&
    Number.isFinite(candidate.confidence)
      ? Math.min(1, Math.max(0, candidate.confidence))
      : 0.85;

  // Caseworker manual edits/additions are human-entered and allowed without a segment quote
  if (candidate.origin === "caseworker") {
    const linked = candidate.sourceSegmentId
      ? segments.find((s) => s.id === candidate.sourceSegmentId) ?? null
      : null;

    return {
      grounded: true,
      fact: {
        fieldKey: candidate.fieldKey,
        valueJson,
        displayValue,
        sourceSegmentId: linked?.id ?? null,
        sourceQuote: candidate.sourceQuote?.trim() || null,
        confidence: 1,
        origin: "caseworker",
        evidenceStatus: "Claimed",
      },
    };
  }

  // AI / mock / rule facts must ground to a real transcript segment
  if (segments.length === 0) {
    return {
      grounded: false,
      reason: "No transcript segments exist to ground extracted fact.",
    };
  }

  let matchedSegment: TranscriptSegmentDto | null = candidate.sourceSegmentId
    ? segments.find((s) => s.id === candidate.sourceSegmentId) ?? null
    : null;

  const candidateQuote = candidate.sourceQuote?.trim() || "";

  if (matchedSegment && candidateQuote) {
    if (!segmentContainsQuote(matchedSegment, candidateQuote)) {
      // Try finding the segment that actually contains the quote
      const betterMatch = segments.find((s) =>
        segmentContainsQuote(s, candidateQuote)
      );
      if (betterMatch) {
        matchedSegment = betterMatch;
      } else if (!segmentContainsQuote(matchedSegment, displayValue)) {
        return {
          grounded: false,
          reason: `Source quote "${candidateQuote}" not found in segment ${matchedSegment.id}.`,
        };
      }
    }
  } else if (!matchedSegment && candidateQuote) {
    matchedSegment =
      segments.find((s) => segmentContainsQuote(s, candidateQuote)) ?? null;
  } else if (!matchedSegment && !candidateQuote) {
    // Fallback check: see if displayValue itself appears verbatim in any segment
    matchedSegment =
      segments.find((s) => segmentContainsQuote(s, displayValue)) ?? null;
  }

  if (!matchedSegment) {
    return {
      grounded: false,
      reason: `Fact "${displayValue}" could not be grounded to any transcript segment.`,
    };
  }

  // Verify either quote or value is present in matchedSegment (except summary field when segment exists)
  const hasQuoteInSeg =
    Boolean(candidateQuote) &&
    segmentContainsQuote(matchedSegment, candidateQuote);
  const hasValueInSeg = segmentContainsQuote(matchedSegment, displayValue);

  if (
    !hasQuoteInSeg &&
    !hasValueInSeg &&
    candidate.fieldKey !== "complaint_description"
  ) {
    return {
      grounded: false,
      reason: `Candidate "${displayValue}" is not supported by segment ${matchedSegment.id}.`,
    };
  }

  const effectiveConfidence = Math.min(rawConfidence, matchedSegment.confidence);
  // Claims are never auto-verified; low-confidence segments start as Unclear
  const evidenceStatus: EvidenceStatus =
    effectiveConfidence < 0.6 ? "Unclear" : "Claimed";

  return {
    grounded: true,
    fact: {
      fieldKey: candidate.fieldKey,
      valueJson,
      displayValue,
      sourceSegmentId: matchedSegment.id,
      sourceQuote: hasQuoteInSeg
        ? candidateQuote
        : matchedSegment.text.slice(0, 180),
      confidence: effectiveConfidence,
      origin: candidate.origin,
      evidenceStatus,
    },
  };
}

export function groundCandidateBatch(
  candidates: ReadonlyArray<CandidateFactInput>,
  segments: ReadonlyArray<TranscriptSegmentDto>
): {
  grounded: GroundedCandidateFact[];
  rejected: Array<{ candidate: CandidateFactInput; reason: string }>;
} {
  const grounded: GroundedCandidateFact[] = [];
  const rejected: Array<{ candidate: CandidateFactInput; reason: string }> = [];

  for (const candidate of candidates) {
    const res = groundCandidateFact(candidate, segments);
    if (res.grounded) {
      grounded.push(res.fact);
    } else {
      rejected.push({ candidate, reason: res.reason });
    }
  }

  return { grounded, rejected };
}
