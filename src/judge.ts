import { z } from "zod";
import type { ChecklistLine } from "./checklist.js";
import type { EvidenceSpan } from "./evidence.js";
import { normalizeText } from "./extract.js";

export type Verdict = "PASS" | "FAIL" | "UNSURE";

export const JUDGE_SYSTEM = [
  "You check one line of a hackathon eligibility checklist against the official rules page.",
  "Each line is a yes/no question about a step the entrant would have to take.",
  "PASS means the page clearly shows the answer is no. FAIL means the page shows the answer is yes.",
  "UNSURE means the page does not settle it. When in doubt, answer UNSURE.",
  "Copy the quote exactly, character for character, from the page material you were given. Never paraphrase it.",
  'Reply with JSON only: {"verdict":"PASS"|"FAIL"|"UNSURE","quote":"<exact text or empty>","reason":"<one sentence>"}',
].join("\n");

export interface JudgeInput {
  line: ChecklistLine;
  /** Candidate spans (evidence strategy) or the whole page (full-page strategy). */
  candidates?: EvidenceSpan[];
  page?: string;
}

export function buildJudgePrompt(input: JudgeInput): string {
  const payload: Record<string, unknown> = {
    line: input.line.id,
    question: input.line.question,
  };
  if (input.line.context) payload.context = input.line.context;
  if (input.candidates) payload.candidates = input.candidates.map((c, i) => ({ n: i + 1, text: c.text }));
  if (input.page !== undefined) payload.page = input.page;
  return `INPUT:\n${JSON.stringify(payload)}`;
}

const JudgeReply = z.object({
  verdict: z.enum(["PASS", "FAIL", "UNSURE"]),
  quote: z.string().optional().default(""),
  reason: z.string().optional().default(""),
});

export type ParsedReply = z.infer<typeof JudgeReply>;

/** Parse the model reply. Returns null when it is not the JSON we asked for. */
export function parseJudgeReply(text: string): ParsedReply | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    const parsed = JudgeReply.safeParse(JSON.parse(text.slice(start, end + 1)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function squash(s: string): string {
  return normalizeText(s).replace(/\s+/g, " ").toLowerCase();
}

/** A quote counts only if it appears verbatim (ignoring case and whitespace) in the page text. */
export function quoteIsOnPage(quote: string, pageText: string): boolean {
  const q = squash(quote);
  if (q.length < 8) return false;
  return squash(pageText).includes(q);
}

export interface LineAnswer {
  id: number;
  key: string;
  question: string;
  verdict: Verdict;
  quote: string | null;
  reason: string;
  /** What the model said before fail-closed checks, for the trace story. */
  modelVerdict: Verdict | null;
  downgraded: string | null;
  /** Per-line model call metrics. Absent when no model call was made for the line. */
  call?: LineCall;
}

export interface LineCall {
  inputTokens: number;
  outputTokens: number;
  /** True when the token counts are estimates (fake judge), not provider-reported. */
  estimated: boolean;
  promptChars: number;
  latencyMs: number;
}

/**
 * Apply fail-closed rules to a model reply:
 * - unparseable reply: UNSURE
 * - PASS or FAIL without a quote that is really on the page: UNSURE
 */
export function settleLine(line: ChecklistLine, reply: ParsedReply | null, pageText: string): LineAnswer {
  const base = { id: line.id, key: line.key, question: line.question };
  if (!reply) {
    return { ...base, verdict: "UNSURE", quote: null, reason: "Model reply was not valid JSON.", modelVerdict: null, downgraded: "unparseable_reply" };
  }
  const quote = reply.quote.trim();
  const onPage = quote.length > 0 && quoteIsOnPage(quote, pageText);
  if (reply.verdict !== "UNSURE" && !onPage) {
    return {
      ...base,
      verdict: "UNSURE",
      quote: null,
      reason: `Model said ${reply.verdict} but its quote is not on the page.`,
      modelVerdict: reply.verdict,
      downgraded: quote.length === 0 ? "missing_quote" : "quote_not_on_page",
    };
  }
  return {
    ...base,
    verdict: reply.verdict,
    quote: onPage ? quote : null,
    reason: reply.reason,
    modelVerdict: reply.verdict,
    downgraded: null,
  };
}

export function overallVerdict(lines: readonly LineAnswer[]): Verdict {
  if (lines.some((l) => l.verdict === "FAIL")) return "FAIL";
  if (lines.length > 0 && lines.every((l) => l.verdict === "PASS")) return "PASS";
  return "UNSURE";
}
