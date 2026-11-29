/**
 * Deterministic normalizers for Indian spoken currency, dates, and phone numbers
 * across Hindi, Telugu, Tamil, and English transliterated / native script utterances.
 */

const SPOKEN_NUMBER_MAP: Array<[RegExp, number]> = [
  [/\b(?:pandrah|pandhra|padhihenu|padhinainthu|fifteen)\s*(?:hazaar|hazar|vela|velu|aayiram|k)\b/i, 15000],
  [/\b(?:baara|barah|pannendu|pannirendu|twelve)\s*(?:hazaar|hazar|vela|velu|aayiram|k)\b/i, 12000],
  [/\b(?:das|padi|pathu|ten)\s*(?:hazaar|hazar|vela|velu|aayiram|k)\b/i, 10000],
  [/\b(?:paanch|panch|ayidu|aidu|aindhu|five)\s*(?:hazaar|hazar|vela|velu|aayiram|k)\b/i, 5000],
  [/\b(?:chaar|char|naalugu|naanku|four)\s*(?:hazaar|hazar|vela|velu|aayiram|k)\b/i, 4000],
  [/\b(?:bees|iravai|irupathu|twenty)\s*(?:hazaar|hazar|vela|velu|aayiram|k)\b/i, 20000],
  [/\b(?:chalis|nalabhai|naarpadhu|forty)\s*(?:hazaar|hazar|vela|velu|aayiram|k)\b/i, 40000],
  [/\b(?:tees|muppai|muppathu|thirty)\s*(?:hazaar|hazar|vela|velu|aayiram|k)\b/i, 30000],
  [/\b(?:ek|oka|oru|one)\s*(?:lakh|laksha)\b/i, 100000],
];

export function formatINR(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function extractSpokenOrNumericAmounts(text: string): Array<{
  amount: number;
  formatted: string;
  rawMatch: string;
}> {
  const results: Array<{ amount: number; formatted: string; rawMatch: string }> = [];
  const seen = new Set<string>();

  // 1. Explicit numeric currency patterns: ₹15,000 | Rs. 12000 | 15k | 15000 rupees
  const numericRegex =
    /(?:₹|rs\.?|inr)\s*(\d[\d,]*)(?:\s*k)?|\b(\d{1,3}(?:,\d{2,3})+|\d{4,6})\b(?:\s*(?:rupees|rupaye|rupai|rs|\/-))?|\b(\d{1,3})\s*k\b/gi;
  let match: RegExpExecArray | null;
  while ((match = numericRegex.exec(text)) !== null) {
    const raw = match[0];
    // Skip 10-digit phone numbers
    const digitsOnly = raw.replace(/[^\d]/g, "");
    if (digitsOnly.length >= 10) continue;

    let value = 0;
    if (match[3]) {
      value = parseInt(match[3], 10) * 1000;
    } else {
      const numStr = (match[1] || match[2] || "").replace(/,/g, "");
      value = parseInt(numStr, 10);
      if (raw.toLowerCase().includes("k") && value < 1000) {
        value *= 1000;
      }
    }

    if (value >= 500 && value <= 500000 && !seen.has(`${value}:${raw}`)) {
      seen.add(`${value}:${raw}`);
      results.push({
        amount: value,
        formatted: formatINR(value),
        rawMatch: raw.trim(),
      });
    }
  }

  // 2. Spoken Indic number words
  for (const [pattern, val] of SPOKEN_NUMBER_MAP) {
    const spokenMatch = pattern.exec(text);
    if (spokenMatch && !seen.has(`${val}:${spokenMatch[0]}`)) {
      seen.add(`${val}:${spokenMatch[0]}`);
      results.push({
        amount: val,
        formatted: formatINR(val),
        rawMatch: spokenMatch[0].trim(),
      });
    }
  }

  return results;
}

export function extractIndianPhoneNumbers(text: string): string[] {
  const matches = text.match(/(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}/g) || [];
  return Array.from(
    new Set(matches.map((m) => m.replace(/[^\d]/g, "").slice(-10)))
  );
}

export function normalizeDateMention(text: string): string | null {
  const explicitDate = text.match(
    /\b(\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*(?:\s+\d{4})?|(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2}(?:,?\s*\d{4})?|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b/i
  );
  if (explicitDate) return explicitDate[0];

  const relativeDuration = text.match(
    /\b(\d+|two|three|four|five|six|teen|do|chaar|mudu|moodu|nalugu|moonu)\s+(?:months?|mahine|nela|nelalu|maasam|weeks?|hafte)\b/i
  );
  if (relativeDuration) return `Approx. ${relativeDuration[0]} ago`;

  return null;
}

export function canonicalizeFactValue(fieldKey: string, displayValue: string): string {
  const cleaned = displayValue.trim().toLowerCase();
  if (
    fieldKey === "promised_wage" ||
    fieldKey === "amount_received" ||
    fieldKey === "amount_owed"
  ) {
    const digits = cleaned.replace(/[^\d]/g, "");
    return digits || cleaned;
  }
  if (fieldKey === "worker_contact" || fieldKey === "contractor_contact") {
    return cleaned.replace(/[^\d]/g, "").slice(-10);
  }
  return cleaned.replace(/\s+/g, " ");
}
