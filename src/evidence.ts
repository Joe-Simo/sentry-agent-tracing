import type { ChecklistLine } from "./checklist.js";

export interface EvidenceSpan {
  /** Index of the span in the page span list. */
  index: number;
  text: string;
  score: number;
}

export interface FindEvidenceOptions {
  /** Max spans returned per line. Keeps the judge prompt small. */
  limit?: number;
  /** Spans longer than this are clipped around the first hit. */
  maxChars?: number;
}

function clipAroundHit(text: string, patterns: RegExp[], maxChars: number): string {
  if (text.length <= maxChars) return text;
  let hit = 0;
  for (const p of patterns) {
    const m = p.exec(text);
    if (m) {
      hit = m.index;
      break;
    }
  }
  const start = Math.max(0, Math.min(hit - Math.floor(maxChars / 3), text.length - maxChars));
  return text.slice(start, start + maxChars);
}

/**
 * Rank page spans by how many of the line's evidence patterns they match.
 * Every returned text is a verbatim substring of a page span.
 */
export function findEvidence(
  spans: readonly string[],
  line: ChecklistLine,
  options: FindEvidenceOptions = {},
): EvidenceSpan[] {
  const limit = options.limit ?? 6;
  const maxChars = options.maxChars ?? 400;
  const scored: EvidenceSpan[] = [];
  spans.forEach((span, index) => {
    let score = 0;
    for (const p of line.evidence) if (p.test(span)) score += 1;
    for (const p of line.strong ?? []) if (p.test(span)) score += 3;
    if (score > 0) scored.push({ index, text: clipAroundHit(span, [...(line.strong ?? []), ...line.evidence], maxChars), score });
  });
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.slice(0, limit);
}
