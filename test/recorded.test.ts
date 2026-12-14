import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GOLD } from "../src/gold.js";

interface RecordedLine { id: number; verdict: string; quote: string | null; modelCalled: boolean; promptTokens: number }
interface Recorded { model: string; runs: { fixture: string; strategy: string; modelCalls: number; promptTokens: number; lines: RecordedLine[] }[] }
const recorded = JSON.parse(readFileSync(new URL("../public/recorded-live-run.json", import.meta.url), "utf8")) as Recorded;

describe("recorded live run shown by the demo", () => {
  it("holds both strategies for the two labelled pages, 9 lines each, from a real model", () => {
    expect(recorded.model).not.toMatch(/fake/);
    expect(recorded.runs.map((r) => r.fixture + "|" + r.strategy).sort()).toEqual([
      "dev-sentry-challenge.html|evidence",
      "dev-sentry-challenge.html|full-page",
      "dev-sentry-rules.html|evidence",
      "dev-sentry-rules.html|full-page",
    ]);
    for (const r of recorded.runs) {
      expect(r.lines.map((l) => l.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
      expect(r.modelCalls).toBe(r.lines.filter((l) => l.modelCalled).length);
      expect(r.promptTokens).toBe(r.lines.reduce((t, l) => t + l.promptTokens, 0));
      for (const l of r.lines) if (l.verdict !== "UNSURE") expect(l.quote).toBeTruthy();
    }
  });

  it("has a gold label for every line of each labelled page", () => {
    for (const name of ["dev-sentry-rules.html", "dev-sentry-challenge.html"]) {
      expect(Object.keys(GOLD[name] ?? {}).map(Number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    }
  });
});
