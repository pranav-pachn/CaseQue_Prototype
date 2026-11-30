function normalizeToken(token: string): string {
  return token
    .toLowerCase()
    .replace(/^[.,!?;:'"“”‘’()\[\]]+|[.,!?;:'"“”‘’()\[\]।]+$/g, "")
    .trim();
}

/**
 * Merges sequential overlapping chunk transcripts into one continuous text,
 * deduplicating shared word sequences across chunk boundaries.
 */
export function mergeOverlappingTranscripts(
  chunkTexts: ReadonlyArray<string>
): string {
  const cleaned = chunkTexts.map((t) => t.trim()).filter(Boolean);
  if (cleaned.length === 0) return "";
  if (cleaned.length === 1) return cleaned[0];

  let mergedTokens = cleaned[0].split(/\s+/);

  for (let idx = 1; idx < cleaned.length; idx += 1) {
    const nextTokens = cleaned[idx].split(/\s+/);
    const maxOverlap = Math.min(12, mergedTokens.length, nextTokens.length);
    let bestOverlap = 0;

    for (let k = maxOverlap; k >= 1; k -= 1) {
      let matched = true;
      for (let j = 0; j < k; j += 1) {
        const left = normalizeToken(mergedTokens[mergedTokens.length - k + j]);
        const right = normalizeToken(nextTokens[j]);
        if (!left || !right || left !== right) {
          matched = false;
          break;
        }
      }

      if (matched) {
        // Require >=2 tokens for overlap, or 1 long/numeric token (>=4 chars) to avoid accidental stopword trimming
        const singleToken =
          k === 1 ? normalizeToken(nextTokens[0]) : "";
        if (k >= 2 || singleToken.length >= 4 || /\d/.test(singleToken)) {
          bestOverlap = k;
          break;
        }
      }
    }

    mergedTokens = mergedTokens.concat(nextTokens.slice(bestOverlap));
  }

  return mergedTokens.join(" ");
}
