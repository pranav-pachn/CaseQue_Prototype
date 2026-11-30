import { CandidateFactInput } from "@/core/grounding";
import { formatInrAmount, parseCurrencyAmount } from "@/core/normalizers";
import { TranscriptSegmentDto } from "@/types/intake";

function getClauseContext(txt: string, start: number, end: number): string {
  const beforeSlice = txt.slice(Math.max(0, start - 50), start);
  const afterSlice = txt.slice(end, Math.min(txt.length, end + 50));
  const lastBreak = Math.max(
    beforeSlice.lastIndexOf(","),
    beforeSlice.lastIndexOf("।"),
    beforeSlice.lastIndexOf("."),
    beforeSlice.lastIndexOf(";")
  );
  const nextBreakCandidates = [
    afterSlice.indexOf(","),
    afterSlice.indexOf("।"),
    afterSlice.indexOf("."),
    afterSlice.indexOf(";"),
  ].filter((idx) => idx !== -1);
  const firstBreak =
    nextBreakCandidates.length > 0
      ? Math.min(...nextBreakCandidates)
      : afterSlice.length;

  const left = lastBreak >= 0 ? beforeSlice.slice(lastBreak + 1) : beforeSlice;
  const right = afterSlice.slice(0, firstBreak);
  return `${left} ${right}`.toLowerCase();
}

function classifyMoneyField(
  ctx: string
): "amount_received" | "amount_owed" | "promised_wage" {
  if (/(promised|agreed|बोला|तय|చెప్పారు)/i.test(ctx)) {
    return "promised_wage";
  }
  if (
    /\b(owed|pending|due|balance|unpaid)\b|बाकी|बकाया|బకాయి/i.test(ctx)
  ) {
    return "amount_owed";
  }
  if (
    /\b(paid|received|mila|cash|given|upi)\b|मिला|ఇచ్చారు|అందింది/i.test(ctx)
  ) {
    return "amount_received";
  }
  return "promised_wage";
}

function addIfMissingQuote(
  out: CandidateFactInput[],
  seen: Set<string>,
  candidate: CandidateFactInput
) {
  const key = `${candidate.fieldKey}::${candidate.displayValue.toLowerCase()}::${
    candidate.sourceSegmentId ?? ""
  }`;
  if (seen.has(key)) return;
  seen.add(key);
  out.push(candidate);
}

export function extractFactsWithRules(
  segments: ReadonlyArray<TranscriptSegmentDto>
): CandidateFactInput[] {
  const candidates: CandidateFactInput[] = [];
  const seen = new Set<string>();

  for (const seg of segments) {
    const sourceText = seg.text;
    const searchTexts = seg.englishTranslation
      ? [seg.text, seg.englishTranslation]
      : [seg.text];

    for (const txt of searchTexts) {
      // 1. Worker name
      const nameMatch =
        txt.match(
          /(?:my name is|name is|मेरा नाम|నా పేరు|என் பெயர்)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i
        ) ?? txt.match(/([A-Z][a-z]+\s+[A-Z][a-z]+)\s+(?:है|हूँ|అని)/);
      if (nameMatch?.[1]) {
        const val = nameMatch[1].trim();
        addIfMissingQuote(out(candidates), seen, {
          fieldKey: "worker_name",
          displayValue: val,
          sourceSegmentId: seg.id,
          sourceQuote: nameMatch[0].trim(),
          confidence: Math.min(0.88, seg.confidence),
          origin: "rule",
        });
      }

      // 2. Employer / contractor name
      const contractorMatch = txt.match(
        /(?:contractor|employer|mesthri|maistry|ठेकेदार|మేస్త్రి)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i
      );
      if (contractorMatch?.[1]) {
        addIfMissingQuote(candidates, seen, {
          fieldKey: "employer_contractor",
          displayValue: contractorMatch[1].trim(),
          sourceSegmentId: seg.id,
          sourceQuote: contractorMatch[0].trim(),
          confidence: Math.min(0.86, seg.confidence),
          origin: "rule",
        });
      }

      // 3. Location (common Indian city/area pattern)
      const locMatch = txt.match(
        /\b([A-Z][a-z]+(?:\s+Phase\s+\d+)?,\s*[A-Z][a-z]+)\b/
      );
      if (locMatch?.[1]) {
        addIfMissingQuote(candidates, seen, {
          fieldKey: "worker_location",
          displayValue: locMatch[1].trim(),
          sourceSegmentId: seg.id,
          sourceQuote: locMatch[1].trim(),
          confidence: Math.min(0.85, seg.confidence),
          origin: "rule",
        });
      }

      // 4. Job type
      const jobMatch = txt.match(
        /\b(construction mason|construction worker|factory helper|domestic cook|domestic worker|delivery rider|security guard|helper|mason|painter|electrician|plumber|carpenter)\b/i
      );
      if (jobMatch?.[1]) {
        const job =
          jobMatch[1].charAt(0).toUpperCase() + jobMatch[1].slice(1).toLowerCase();
        addIfMissingQuote(candidates, seen, {
          fieldKey: "job_type",
          displayValue: job,
          sourceSegmentId: seg.id,
          sourceQuote: jobMatch[1],
          confidence: Math.min(0.86, seg.confidence),
          origin: "rule",
        });
      }

      // 5. Phone numbers (worker vs contractor context)
      const phoneMatches = txt.matchAll(/(?:\+91[\s-]?)?(\d{5}[\s-]?\d{5})\b/g);
      for (const pm of phoneMatches) {
        const rawPhone = pm[1];
        const idx = pm.index ?? 0;
        const contextBefore = txt.slice(Math.max(0, idx - 50), idx).toLowerCase();
        const isContractor = /(contractor|employer|mesthri|ठेकेदार|మేస్త్రి)/.test(
          contextBefore
        );
        addIfMissingQuote(candidates, seen, {
          fieldKey: isContractor ? "contractor_contact" : "worker_contact",
          displayValue: rawPhone.trim(),
          sourceSegmentId: seg.id,
          sourceQuote: rawPhone.trim(),
          confidence: Math.min(0.88, seg.confidence),
          origin: "rule",
        });
      }

      // 6. Currency amounts (spoken or ₹/Rs)
      const spokenRegex =
        /\b(pandrah hazaar|barah hazaar|das hazaar|paanch hazaar|panch hazaar|bees hazaar|chaar hazaar|padihenu velu|pannendu velu|padi velu)\b/gi;
      for (const sm of txt.matchAll(spokenRegex)) {
        const phrase = sm[1];
        const parsed = parseCurrencyAmount(phrase);
        if (parsed !== null) {
          const idx = sm.index ?? 0;
          const ctx = getClauseContext(txt, idx, idx + phrase.length);
          const fieldKey = classifyMoneyField(ctx);

          addIfMissingQuote(candidates, seen, {
            fieldKey,
            displayValue: formatInrAmount(parsed),
            sourceSegmentId: seg.id,
            sourceQuote: phrase,
            confidence: Math.min(0.84, seg.confidence),
            origin: "rule",
          });
        }
      }

      const moneyRegex = /(?:₹|Rs\.?|INR)\s*\d+(?:,\d+)*(?:\s*k)?/gi;
      for (const mm of txt.matchAll(moneyRegex)) {
        const quote = mm[0].trim();
        const parsed = parseCurrencyAmount(quote);
        if (parsed !== null) {
          const idx = mm.index ?? 0;
          const ctx = getClauseContext(txt, idx, idx + quote.length);
          const fieldKey = classifyMoneyField(ctx);

          addIfMissingQuote(candidates, seen, {
            fieldKey,
            displayValue: formatInrAmount(parsed),
            sourceSegmentId: seg.id,
            sourceQuote: quote,
            confidence: Math.min(0.88, seg.confidence),
            origin: "rule",
          });
        }
      }

      // 7. Wage frequency
      const freqMatch = txt.match(
        /\b(monthly|per month|mahina|daily|per day|weekly|per week|महीना|నెలకు)\b/i
      );
      if (freqMatch?.[1]) {
        const val = /(month|mahina|महीना|నెలకు)/i.test(freqMatch[1])
          ? "Monthly"
          : /(week)/i.test(freqMatch[1])
          ? "Weekly"
          : "Daily";
        addIfMissingQuote(candidates, seen, {
          fieldKey: "wage_frequency",
          displayValue: val,
          sourceSegmentId: seg.id,
          sourceQuote: freqMatch[1],
          confidence: Math.min(0.85, seg.confidence),
          origin: "rule",
        });
      }

      // 8. Dates (start / end / last payment)
      const dateRegex =
        /\b(\d{1,2}\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)(?:\s+\d{4})?|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})\b/gi;
      for (const dm of txt.matchAll(dateRegex)) {
        const dateText = dm[1];
        const idx = dm.index ?? 0;
        const ctx = txt
          .slice(Math.max(0, idx - 45), Math.min(txt.length, idx + dateText.length + 35))
          .toLowerCase();
        const fieldKey = /(last payment|last paid|आख़िरी|చివరి)/.test(ctx)
          ? "last_payment_date"
          : /(end|stopped|until|till|तक|ఆపేశారు)/.test(ctx)
          ? "work_end_date"
          : "work_start_date";

        addIfMissingQuote(candidates, seen, {
          fieldKey,
          displayValue: dateText,
          sourceSegmentId: seg.id,
          sourceQuote: dateText,
          confidence: Math.min(0.84, seg.confidence),
          origin: "rule",
        });
      }

      // 9. Evidence mentioned
      const evMatch = txt.match(
        /\b(WhatsApp\s+(?:messages?|chats?|screenshots?)|UPI\s+(?:history|receipts?)|attendance\s+register|voice\s+recording)\b/i
      );
      if (evMatch?.[1]) {
        addIfMissingQuote(candidates, seen, {
          fieldKey: "evidence_available",
          displayValue: evMatch[1],
          sourceSegmentId: seg.id,
          sourceQuote: evMatch[1],
          confidence: Math.min(0.85, seg.confidence),
          origin: "rule",
        });
      }

      // 10. Requested assistance
      const reqMatch = txt.match(
        /\b(legal notice|recover (?:my )?(?:pending )?(?:salary|wages)|labour department complaint|mediation)\b/i
      );
      if (reqMatch?.[1]) {
        addIfMissingQuote(candidates, seen, {
          fieldKey: "requested_assistance",
          displayValue: reqMatch[1],
          sourceSegmentId: seg.id,
          sourceQuote: reqMatch[1],
          confidence: Math.min(0.83, seg.confidence),
          origin: "rule",
        });
      }
    }

    // 11. Complaint summary from first substantial caller wage complaint segment
    if (
      seg.speaker === "caller" &&
      /(wage|salary|paid|owed|जीతం|बकाया|पैसे|salary|unpaid|బకాయి)/i.test(
        `${sourceText} ${seg.englishTranslation ?? ""}`
      )
    ) {
      const summary = (seg.englishTranslation || sourceText).slice(0, 180);
      addIfMissingQuote(candidates, seen, {
        fieldKey: "complaint_description",
        displayValue: summary,
        sourceSegmentId: seg.id,
        sourceQuote: sourceText.slice(0, 120),
        confidence: Math.min(0.82, seg.confidence),
        origin: "rule",
      });
    }
  }

  return candidates;
}

function out(arr: CandidateFactInput[]): CandidateFactInput[] {
  return arr;
}
