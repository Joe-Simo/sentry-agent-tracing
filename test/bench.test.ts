import { describe, expect, it } from "vitest";
import { benchMarkdown, runBench } from "../src/bench.js";
import { createFakeJudge } from "../src/fake-judge.js";
import { FIXTURE_LIST, readFixture } from "../src/fixtures.js";
import { FakeLlm } from "../src/llm.js";

const inputs = FIXTURE_LIST.map((f) => ({ name: f.name, source: f.source, html: readFixture(f.name) }));

describe("bench harness", () => {
  it("runs both strategies on all 5 fixtures with per-line numbers", async () => {
    const r = await runBench(inputs, createFakeJudge(), new Date("2026-12-14T15:00:00Z"));
    expect(r.fixtures).toHaveLength(5);
    expect(r.judge.fake).toBe(true);
    expect(r.judge.tokensEstimated).toBe(true);
    expect(r.judge.note).toMatch(/FAKE JUDGE/);
    for (const f of r.fixtures) {
      for (const s of ["full-page", "evidence"] as const) {
        const run = f.runs[s];
        expect(run.lines.map((l) => l.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
        expect(run.promptTokens).toBe(run.lines.reduce((t, l) => t + l.promptTokens, 0));
        expect(run.modelCalls).toBe(run.lines.filter((l) => l.modelCalled).length);
        for (const l of run.lines) if (!l.modelCalled) expect(l.promptTokens).toBe(0);
      }
      expect(f.runs["full-page"].modelCalls).toBe(9);
      expect(f.agreement.total).toBe(9);
      expect(f.agreement.agree).toBe(f.agreement.lines.filter((l) => l.agree).length);
    }
    expect(r.totals.total).toBe(45);
    expect(r.totals.evidence.promptTokens).toBeLessThan(r.totals["full-page"].promptTokens);
  });

  it("counts disagreement when the strategies differ", async () => {
    // FAIL with an on-page quote when given candidate spans, UNSURE when given the whole page.
    const llm = new FakeLlm((req) => {
      const payload = JSON.parse(req.prompt.slice(req.prompt.indexOf("INPUT:") + 6)) as { candidates?: { text: string }[] };
      const first = payload.candidates?.[0];
      return first
        ? JSON.stringify({ verdict: "FAIL", quote: first.text, reason: "x" })
        : JSON.stringify({ verdict: "UNSURE", quote: "", reason: "y" });
    });
    const r = await runBench(inputs.slice(0, 1), llm);
    const f = r.fixtures[0]!;
    const evidenceCalls = f.runs.evidence.modelCalls;
    expect(evidenceCalls).toBeGreaterThan(0);
    expect(f.agreement.agree).toBe(9 - evidenceCalls);
    expect(f.agreement.lines.filter((l) => !l.agree).every((l) => l.fullPage === "UNSURE" && l.evidence === "FAIL")).toBe(true);
  });

  it("writes a markdown report that labels fake-judge numbers as estimates", async () => {
    const r = await runBench(inputs.slice(0, 2), createFakeJudge(), new Date("2026-12-14T15:00:00Z"));
    const md = benchMarkdown(r);
    expect(md).toContain("fake/fake-judge-v1");
    expect(md).toContain("Prompt est. tokens");
    expect(md).toMatch(/Verdict agreement between strategies: \d+ of 18 lines/);
    expect(md).not.toMatch(/\u2014/);
  });
});
