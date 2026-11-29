import {
  CaseFact,
  CaseRecord,
  ConflictRecord,
  FieldKey,
  TranscriptSegment,
} from "./types";
import { FIELD_SPEC_MAP } from "./fields";
import {
  canonicalizeFactValue,
  extractIndianPhoneNumbers,
  extractSpokenOrNumericAmounts,
  formatINR,
  normalizeDateMention,
} from "./normalizers";

interface CandidateFact {
  fieldKey: FieldKey;
  displayValue: string;
  sourceSegmentId: string;
  sourceQuote: string;
  confidence: number;
}

/**
 * Deterministic rule-based extractor for English, Hinglish, Tenglish, and Tamil-English
 * helpline transcripts. Preserves exact source quotes, flags low-confidence segments (< 0.6)
 * as Unclear, and preserves conflicting assertions without silently overwriting.
 */
export function extractFactsFromSegments(
  segments: TranscriptSegment[]
): CandidateFact[] {
  const candidates: CandidateFact[] = [];

  for (const seg of segments) {
    if (seg.speaker === "caseworker" && seg.text.trim().endsWith("?")) {
      // Avoid extracting facts purely from caseworker's unanswered questions
      continue;
    }

    const text = seg.englishTranslation
      ? `${seg.text} | ${seg.englishTranslation}`
      : seg.text;
    const lower = text.toLowerCase();
    const conf = seg.confidence;

    // 1. Worker Name
    const nameMatch = text.match(
      /(?:my name is|i am|this is|naam|peru|naa peru|ennoda peru|मेरा नाम|నా పేరు|என் பெயர்)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?|[\u0900-\u097F]+(?:\s+[\u0900-\u097F]+)?|[\u0C00-\u0C7F]+(?:\s+[\u0C00-\u0C7F]+)?|[\u0B80-\u0BFF]+(?:\s+[\u0B80-\u0BFF]+)?)/i
    );
    if (nameMatch?.[1]) {
      candidates.push({
        fieldKey: "worker_name",
        displayValue: nameMatch[1].trim(),
        sourceSegmentId: seg.id,
        sourceQuote: text.trim(),
        confidence: conf,
      });
    }

    // 2. Phone numbers (Worker vs Contractor)
    const phones = extractIndianPhoneNumbers(text);
    for (const phone of phones) {
      if (
        lower.includes("contractor") ||
        lower.includes("mesthri") ||
        lower.includes("thekedar") ||
        lower.includes("maistry") ||
        lower.includes("employer") ||
        lower.includes("owner") ||
        lower.includes("uska") ||
        lower.includes("ayana") ||
        lower.includes("ठेकेदार")
      ) {
        candidates.push({
          fieldKey: "contractor_contact",
          displayValue: `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`,
          sourceSegmentId: seg.id,
          sourceQuote: text.trim(),
          confidence: conf,
        });
      } else {
        candidates.push({
          fieldKey: "worker_contact",
          displayValue: `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`,
          sourceSegmentId: seg.id,
          sourceQuote: text.trim(),
          confidence: conf,
        });
      }
    }

    // 3. Employer / Contractor Name
    const contractorMatch = text.match(
      /(?:contractor|mesthri|maistry|thekedar|malik|boss|owner|ठेकेदार|మేస్త్రి)\s*(?:name\s*(?:is)?|called|hai|garu|peru)?\s*[:\-]?\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i
    );
    if (contractorMatch?.[1]) {
      const cleanedName = contractorMatch[1].replace(/\b(garu|ji|sir|bhai)\b/gi, "").trim();
      if (cleanedName.length >= 3) {
        candidates.push({
          fieldKey: "employer_contractor",
          displayValue: cleanedName,
          sourceSegmentId: seg.id,
          sourceQuote: text.trim(),
          confidence: conf,
        });
      }
    }

    // 4. Worker Location / Workplace
    const locMatch = text.match(
      /(?:from|staying in|live in|rehta hoon|unnanu|site at|site in|working at|working in)\s+([A-Za-z][a-zA-Z]+(?:\s+[A-Za-z][a-zA-Z]+)?(?:\s*,\s*[A-Za-z][a-zA-Z]+)?)/i
    );
    if (locMatch?.[1]) {
      const place = locMatch[1]
        .replace(/\b(लो|में|mein|lo|la|for|as|and|since)\b.*$/i, "")
        .trim();
      if (place.length >= 3) {
        if (
          lower.includes("site") ||
          lower.includes("factory") ||
          lower.includes("hub") ||
          lower.includes("building") ||
          lower.includes("apartment")
        ) {
          candidates.push({
            fieldKey: "workplace",
            displayValue: place,
            sourceSegmentId: seg.id,
            sourceQuote: text.trim(),
            confidence: conf,
          });
        } else {
          candidates.push({
            fieldKey: "worker_location",
            displayValue: place,
            sourceSegmentId: seg.id,
            sourceQuote: text.trim(),
            confidence: conf,
          });
        }
      }
    }

    // 5. Job Type
    const jobKeywords: Array<[RegExp, string]> = [
      [/\b(mason|masonry|rajmistri|mistri|taapi|మేస్త్రీ పని|construction)\b/i, "Construction worker / Mason"],
      [/\b(helper|coolie|labour|labor|mazdoor|kaamgar)\b/i, "Construction / Site helper"],
      [/\b(domestic|housemaid|maid|cook|cleaning|kaamwali|ghar ka kaam)\b/i, "Domestic worker"],
      [/\b(factory|garment|tailor|stitching|textile|unit|machine)\b/i, "Factory / Garment worker"],
      [/\b(delivery|rider|driver|gig|warehouse|parcel|zepto|swiggy|zomato|blinkit)\b/i, "Gig / Delivery & warehouse worker"],
      [/\b(security|guard|watchman)\b/i, "Security guard"],
    ];
    for (const [regex, label] of jobKeywords) {
      if (regex.test(text)) {
        candidates.push({
          fieldKey: "job_type",
          displayValue: label,
          sourceSegmentId: seg.id,
          sourceQuote: text.trim(),
          confidence: conf,
        });
        break;
      }
    }

    // 6. Wages, Received, Owed (handles mixed scripts & spoken numbers!)
    const amounts = extractSpokenOrNumericAmounts(text);
    for (const amt of amounts) {
      const isMonthly =
        lower.includes("month") ||
        lower.includes("mahina") ||
        lower.includes("nelaku") ||
        lower.includes("maasam") ||
        lower.includes("per month") ||
        lower.includes("promised") ||
        lower.includes("bola") ||
        lower.includes("cheppadu") ||
        lower.includes("agreed") ||
        lower.includes("salary") ||
        lower.includes("wage") ||
        lower.includes("pagaar") ||
        lower.includes("jeetham") ||
        lower.includes("sambalam");

      const isReceived =
        lower.includes("paid") ||
        lower.includes("received") ||
        lower.includes("gave") ||
        lower.includes("diya") ||
        lower.includes("diye") ||
        lower.includes("mila") ||
        lower.includes("ichadu") ||
        lower.includes("iccharu") ||
        lower.includes("kuduthaanga") ||
        lower.includes("only got") ||
        lower.includes("sirf");

      const isOwed =
        lower.includes("owed") ||
        lower.includes("due") ||
        lower.includes("pending") ||
        lower.includes("baaki") ||
        lower.includes("baki") ||
        lower.includes("balance") ||
        text.includes("బకాయి") ||
        text.includes("బాకీ") ||
        text.includes("बकाया") ||
        text.includes("बाकी") ||
        text.includes("பாக்கி");

      if (isOwed) {
        candidates.push({
          fieldKey: "amount_owed",
          displayValue: amt.formatted,
          sourceSegmentId: seg.id,
          sourceQuote: text.trim(),
          confidence: conf,
        });
      } else if (isReceived && !lower.includes("instead of") && amt.amount <= 20000) {
        candidates.push({
          fieldKey: "amount_received",
          displayValue: amt.formatted,
          sourceSegmentId: seg.id,
          sourceQuote: text.trim(),
          confidence: conf,
        });
      } else if (isMonthly || lower.includes("later") || lower.includes("now saying")) {
        candidates.push({
          fieldKey: "promised_wage",
          displayValue: `${amt.formatted} / month`,
          sourceSegmentId: seg.id,
          sourceQuote: text.trim(),
          confidence: conf,
        });
      }
    }

    // 7. Dates & Work Period
    const dateMention = normalizeDateMention(text);
    if (dateMention) {
      if (
        lower.includes("last payment") ||
        lower.includes("paid on") ||
        lower.includes("last time") ||
        lower.includes("diya tha")
      ) {
        candidates.push({
          fieldKey: "last_payment_date",
          displayValue: dateMention,
          sourceSegmentId: seg.id,
          sourceQuote: text.trim(),
          confidence: conf,
        });
      } else if (
        lower.includes("stopped") ||
        lower.includes("left") ||
        lower.includes("ended") ||
        lower.includes("chhoda") ||
        lower.includes("last day")
      ) {
        candidates.push({
          fieldKey: "work_end_date",
          displayValue: dateMention,
          sourceSegmentId: seg.id,
          sourceQuote: text.trim(),
          confidence: conf,
        });
      } else if (
        lower.includes("start") ||
        lower.includes("started") ||
        lower.includes("begin") ||
        lower.includes("joined") ||
        lower.includes("working for") ||
        lower.includes("shuru") ||
        lower.includes("months") ||
        lower.includes("nelalu") ||
        lower.includes("mahine")
      ) {
        candidates.push({
          fieldKey: "work_start_date",
          displayValue: dateMention,
          sourceSegmentId: seg.id,
          sourceQuote: text.trim(),
          confidence: conf,
        });
      }
    }

    // 8. Evidence available
    const evidenceHits: string[] = [];
    if (/\bwhatsapp\b/i.test(text)) evidenceHits.push("WhatsApp messages");
    if (/\b(upi|gpay|phonepe|paytm|bank)\b/i.test(text)) evidenceHits.push("UPI / bank payment record");
    if (/\b(photo|selfie|picture|video)\b/i.test(text)) evidenceHits.push("Site photos");
    if (/\b(register|muster|attendance|card|slip|parchi)\b/i.test(text)) evidenceHits.push("Attendance register / slip");
    if (/\b(recording|call record|voice note)\b/i.test(text)) evidenceHits.push("Voice note / call log");
    if (evidenceHits.length > 0) {
      candidates.push({
        fieldKey: "evidence_available",
        displayValue: evidenceHits.join(", "),
        sourceSegmentId: seg.id,
        sourceQuote: text.trim(),
        confidence: conf,
      });
    }

    // 9. Witnesses
    if (
      lower.includes("co-worker") ||
      lower.includes("coworker") ||
      lower.includes("along with me") ||
      lower.includes("witness") ||
      lower.includes("saath mein") ||
      lower.includes("naa tho paatu")
    ) {
      const prefixWitness = text.match(
        /(?:co-?worker|coworker|witness)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i
      );
      const suffixWitness = text.match(
        /\b([A-Z][a-z]+)\s+(?:also worked|was there|saw|knows)/
      );
      const witnessName = prefixWitness?.[1] || suffixWitness?.[1];
      candidates.push({
        fieldKey: "witnesses",
        displayValue: witnessName
          ? `${witnessName.trim()} (co-worker)`
          : "Co-workers on site (names to confirm)",
        sourceSegmentId: seg.id,
        sourceQuote: text.trim(),
        confidence: conf,
      });
    }

    // 10. Requested Assistance
    if (
      lower.includes("help") ||
      lower.includes("recover") ||
      lower.includes("settlement") ||
      lower.includes("notice") ||
      lower.includes("complaint") ||
      lower.includes("chahiye") ||
      lower.includes("kaavali")
    ) {
      if (lower.includes("unpaid") || lower.includes("wage") || lower.includes("money") || lower.includes("paise") || lower.includes("dabbulu")) {
        candidates.push({
          fieldKey: "requested_assistance",
          displayValue: "Wage recovery mediation & contractor outreach",
          sourceSegmentId: seg.id,
          sourceQuote: text.trim(),
          confidence: conf,
        });
      }
    }
  }

  return candidates;
}

/**
 * Merges newly extracted candidates into existing CaseRecord facts without overwriting
 * human-verified or manually edited facts, while preserving conflicting assertions
 * on conflict-sensitive fields.
 */
export function runDeterministicExtraction(caseRecord: CaseRecord): {
  facts: CaseFact[];
  conflicts: ConflictRecord[];
  newlyAddedCount: number;
  newConflictCount: number;
} {
  const candidates = extractFactsFromSegments(caseRecord.segments);
  const existingFacts = [...caseRecord.facts];
  let newlyAddedCount = 0;

  for (const cand of candidates) {
    // Rule from prompt.md §6: Never auto-fill a field cleanly from low-confidence (< 0.6) text;
    // mark it Unclear so the caseworker sees the warning and source quote.
    const isLowConfidence = cand.confidence < 0.6;
    const spec = FIELD_SPEC_MAP[cand.fieldKey];
    const canonical = canonicalizeFactValue(cand.fieldKey, cand.displayValue);

    const activeForField = existingFacts.filter(
      (f) => f.active && f.fieldKey === cand.fieldKey
    );

    // Check if an identical canonical value already exists
    const duplicate = activeForField.some(
      (f) =>
        canonicalizeFactValue(f.fieldKey, f.displayValue) === canonical ||
        (f.sourceSegmentId === cand.sourceSegmentId && f.origin === "rule")
    );
    if (duplicate) continue;

    // If a caseworker already Verified or manually edited a single resolved value, don't override silently
    const hasVerified = activeForField.some((f) => f.evidenceStatus === "Verified");
    if (hasVerified && !spec.conflictSensitive) continue;

    const newFact: CaseFact = {
      id: `fact-${cand.fieldKey}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fieldKey: cand.fieldKey,
      valueJson: canonical,
      displayValue: isLowConfidence
        ? `${cand.displayValue} (low audio clarity)`
        : cand.displayValue,
      sourceSegmentId: cand.sourceSegmentId,
      sourceQuote: cand.sourceQuote,
      confidence: cand.confidence,
      origin: "rule",
      evidenceStatus: isLowConfidence ? "Unclear" : "Claimed",
      active: true,
      createdAt: new Date().toISOString(),
    };

    if (activeForField.length === 0) {
      existingFacts.push(newFact);
      newlyAddedCount++;
    } else if (spec.conflictSensitive) {
      // Preserve both assertions and mark Conflicting!
      for (const f of activeForField) {
        if (f.evidenceStatus !== "Verified") {
          f.evidenceStatus = "Conflicting";
        }
      }
      newFact.evidenceStatus = "Conflicting";
      existingFacts.push(newFact);
      newlyAddedCount++;
    }
  }

  // Synthesize complaint description if missing and we have caller segments
  const hasComplaint = existingFacts.some(
    (f) => f.active && f.fieldKey === "complaint_description"
  );
  if (!hasComplaint && caseRecord.segments.length >= 2) {
    const callerLines = caseRecord.segments.filter((s) => s.speaker === "caller");
    if (callerLines.length > 0) {
      existingFacts.push({
        id: `fact-complaint-${Date.now()}`,
        fieldKey: "complaint_description",
        valueJson: "unpaid-wage-dispute",
        displayValue: "Worker reports unpaid / underpaid wages and contractor dispute.",
        sourceSegmentId: callerLines[0].id,
        sourceQuote: callerLines[0].text,
        confidence: callerLines[0].confidence,
        origin: "rule",
        evidenceStatus: callerLines[0].confidence < 0.6 ? "Unclear" : "Claimed",
        active: true,
        createdAt: new Date().toISOString(),
      });
      newlyAddedCount++;
    }
  }

  // Synthesize chronological timeline events from captured dates/payments unless manually edited
  const hasManualTimeline = existingFacts.some(
    (f) => f.active && f.fieldKey === "timeline_events" && f.origin === "caseworker"
  );
  if (!hasManualTimeline) {
    const startFact = existingFacts.find((f) => f.active && f.fieldKey === "work_start_date");
    const lastPayFact = existingFacts.find((f) => f.active && f.fieldKey === "last_payment_date");
    const recFact = existingFacts.find((f) => f.active && f.fieldKey === "amount_received");
    const endFact = existingFacts.find((f) => f.active && f.fieldKey === "work_end_date");
    const parts: string[] = [];
    if (startFact) parts.push(`Started: ${startFact.displayValue}`);
    if (lastPayFact || recFact) {
      parts.push(
        `Payment${lastPayFact ? ` (${lastPayFact.displayValue})` : ""}: ${recFact ? recFact.displayValue : "partial"}`
      );
    }
    if (endFact) parts.push(`Stopped: ${endFact.displayValue}`);
    if (parts.length >= 2) {
      const timelineStr = parts.join(" → ");
      const existingRuleTimeline = existingFacts.find(
        (f) => f.active && f.fieldKey === "timeline_events" && f.origin === "rule"
      );
      if (existingRuleTimeline) {
        existingRuleTimeline.displayValue = timelineStr;
        existingRuleTimeline.valueJson = timelineStr.toLowerCase();
      } else {
        existingFacts.push({
          id: `fact-timeline-${Date.now()}`,
          fieldKey: "timeline_events",
          valueJson: timelineStr.toLowerCase(),
          displayValue: timelineStr,
          sourceSegmentId: startFact?.sourceSegmentId || lastPayFact?.sourceSegmentId || null,
          sourceQuote: startFact?.sourceQuote || lastPayFact?.sourceQuote || null,
          confidence: 0.85,
          origin: "rule",
          evidenceStatus: "Claimed",
          active: true,
          createdAt: new Date().toISOString(),
        });
      }
    }
  }

  // Recompute conflicts deterministically
  const conflicts = detectConflicts(existingFacts, caseRecord.conflicts);
  const newConflictCount = conflicts.filter((c) => !c.resolved).length;

  return {
    facts: existingFacts,
    conflicts,
    newlyAddedCount,
    newConflictCount,
  };
}

export function detectConflicts(
  facts: CaseFact[],
  existingConflicts: ConflictRecord[]
): ConflictRecord[] {
  const byField = new Map<FieldKey, CaseFact[]>();
  for (const f of facts) {
    if (!f.active) continue;
    const list = byField.get(f.fieldKey) || [];
    list.push(f);
    byField.set(f.fieldKey, list);
  }

  const nextConflicts: ConflictRecord[] = [];

  for (const [fieldKey, fieldFacts] of byField.entries()) {
    const spec = FIELD_SPEC_MAP[fieldKey];
    if (!spec.conflictSensitive) continue;

    const distinctCanonicals = new Set(
      fieldFacts.map((f) => canonicalizeFactValue(fieldKey, f.displayValue))
    );

    const prior = existingConflicts.find((c) => c.fieldKey === fieldKey);

    if (distinctCanonicals.size > 1) {
      if (prior?.resolved) {
        nextConflicts.push({
          ...prior,
          assertions: fieldFacts,
        });
      } else {
        for (const f of fieldFacts) {
          f.evidenceStatus = "Conflicting";
        }
        nextConflicts.push({
          id: prior?.id || `conf-${fieldKey}`,
          fieldKey,
          fieldLabel: spec.label,
          tier: spec.tier,
          assertions: fieldFacts,
          resolved: false,
        });
      }
    } else if (prior?.resolved) {
      nextConflicts.push(prior);
    }
  }

  return nextConflicts;
}
