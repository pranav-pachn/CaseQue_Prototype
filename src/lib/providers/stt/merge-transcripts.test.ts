import { describe, expect, it } from "vitest";
import { mergeOverlappingTranscripts } from "@/lib/providers/stt/merge-transcripts";

describe("mergeOverlappingTranscripts", () => {
  it("deduplicates overlapping phrases across sequential chunks including punctuation", () => {
    const merged = mergeOverlappingTranscripts([
      "My name is Raju Verma, working under Contractor Anil Yadav promised ₹15,000.",
      "promised ₹15,000 per month for three months in Okhla Phase 2, Delhi.",
      "Okhla Phase 2, Delhi, and he paid only ₹5,000 so far.",
    ]);

    expect(merged).toBe(
      "My name is Raju Verma, working under Contractor Anil Yadav promised ₹15,000. per month for three months in Okhla Phase 2, Delhi. and he paid only ₹5,000 so far."
    );
  });

  it("deduplicates Indic + English code-mixed overlaps cleanly", () => {
    const merged = mergeOverlappingTranscripts([
      "मेरा नाम Kavita Devi है, मैंने Indirapuram में काम किया",
      "Indirapuram में काम किया और मुझे ₹10,000 monthly बोला था।",
    ]);

    expect(merged).toBe(
      "मेरा नाम Kavita Devi है, मैंने Indirapuram में काम किया और मुझे ₹10,000 monthly बोला था।"
    );
  });

  it("joins cleanly without dropping words when chunks do not overlap", () => {
    const merged = mergeOverlappingTranscripts([
      "Hello madam, my name is Ramesh.",
      "I worked at Cyberabad Tower B site.",
    ]);

    expect(merged).toBe(
      "Hello madam, my name is Ramesh. I worked at Cyberabad Tower B site."
    );
  });
});
