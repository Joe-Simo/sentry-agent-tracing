/**
 * npm run recorded
 * Turns the saved live bench (results/bench-live-<date>.json) into public/recorded-live-run.json,
 * which the demo page shows as "recorded live run". Nothing here calls a model.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { CHECKLIST } from "../src/checklist.js";
import type { BenchResult } from "../src/bench.js";

const src = process.argv[2] ?? "results/bench-live-2026-12-14.json";
const bench = JSON.parse(readFileSync(src, "utf8")) as BenchResult;
const runs = bench.fixtures.flatMap((f) =>
  (["evidence", "full-page"] as const).map((strategy) => {
    const run = f.runs[strategy];
    return {
      id: f.name + "|" + strategy,
      fixture: f.name,
      source: f.source,
      strategy,
      overall: run.overall,
      modelCalls: run.modelCalls,
      promptTokens: run.promptTokens,
      completionTokens: run.completionTokens,
      judgeLatencyMs: run.judgeLatencyMs,
      lines: run.lines.map((l) => ({
        id: l.id,
        question: CHECKLIST.find((c) => c.id === l.id)?.question ?? "",
        verdict: l.verdict,
        quote: l.quote,
        modelCalled: l.modelCalled,
        promptTokens: l.promptTokens,
        completionTokens: l.completionTokens,
        latencyMs: l.latencyMs,
        downgraded: l.downgraded,
      })),
    };
  }),
);
writeFileSync(
  "public/recorded-live-run.json",
  JSON.stringify({ generatedAt: bench.generatedAt, provider: bench.judge.provider, model: bench.judge.model, runs }, null, 1) + "\n",
);
console.log("wrote public/recorded-live-run.json with " + runs.length + " runs");
