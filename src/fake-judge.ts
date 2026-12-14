/**
 * Deterministic stand-in for the model, used by tests and by `--fake` runs.
 * It is a keyword matcher, not a judge: it only shows the pipeline, the traces
 * and the fail-closed rules working without a network or an API key.
 */
import { splitSpans } from "./extract.js";
import { FakeLlm, type LlmRequest } from "./llm.js";

const RULES: Record<number, { fail: RegExp[]; pass: RegExp[] }> = {
  1: {
    fail: [/entry fee of/i, /credit card (is )?required/i, /requires? a paid/i],
    pass: [/no (entry fee|purchase( or payment)? necessary)/i],
  },
  2: { fail: [/phone verification (is )?required/i], pass: [] },
  3: {
    fail: [/show your face/i, /on camera/i],
    pass: [/either a video or a working link/i],
  },
  4: { fail: [/live pitch/i, /exit interview/i, /demo day/i], pass: [] },
  5: { fail: [/team[- ]matching (meeting|call)/i], pass: [] },
  6: { fail: [/uploaded to and made publicly visible on YouTube(?! or)/i], pass: [] },
  7: { fail: [], pass: [] },
  8: { fail: [/W-?9 (is )?required (to enter|before)/i], pass: [] },
  9: { fail: [], pass: [] },
};

interface Payload {
  line: number;
  candidates?: { n: number; text: string }[];
  page?: string;
}

export function fakeJudgeReply(request: LlmRequest): string {
  const marker = request.prompt.indexOf("INPUT:");
  const payload = JSON.parse(request.prompt.slice(marker + "INPUT:".length)) as Payload;
  const rules = RULES[payload.line] ?? { fail: [], pass: [] };
  // full-page strategy: scan every sentence of the page with the same keyword rules.
  const candidates = payload.candidates ?? (payload.page ? splitSpans(payload.page).map((text, i) => ({ n: i + 1, text })) : []);
  for (const c of candidates) {
    const m = rules.fail.map((r) => r.exec(c.text)).find(Boolean);
    if (m) return JSON.stringify({ verdict: "FAIL", quote: c.text, reason: `Matched "${m[0]}".` });
  }
  for (const c of candidates) {
    const m = rules.pass.map((r) => r.exec(c.text)).find(Boolean);
    if (m) return JSON.stringify({ verdict: "PASS", quote: c.text, reason: `Matched "${m[0]}".` });
  }
  return JSON.stringify({ verdict: "UNSURE", quote: "", reason: "No keyword rule matched." });
}

export function createFakeJudge(): FakeLlm {
  return new FakeLlm(fakeJudgeReply);
}
