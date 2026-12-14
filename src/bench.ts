/**
 * Measurement harness: run both prompt strategies over the saved fixtures and
 * record per-line prompt and completion tokens, judge latency, and whether the
 * two strategies reach the same verdict on each line.
 */
import { runRulecheck, type Strategy } from "./agent.js";
import { CHECKLIST } from "./checklist.js";
import { GOLD } from "./gold.js";
import type { LineAnswer, Verdict } from "./judge.js";
import type { LlmClient } from "./llm.js";

export const STRATEGIES: readonly Strategy[] = ["full-page", "evidence"];

export interface BenchLine {
  id: number;
  key: string;
  verdict: Verdict;
  modelCalled: boolean;
  promptTokens: number;
  completionTokens: number;
  promptChars: number;
  latencyMs: number;
  downgraded: string | null;
  quote: string | null;
}

export interface BenchRun {
  strategy: Strategy;
  overall: Verdict;
  modelCalls: number;
  promptTokens: number;
  completionTokens: number;
  promptChars: number;
  judgeLatencyMs: number;
  wallMs: number;
  /** Firm hand-labelled lines only (see src/gold.ts). */
  accuracy: { scored: number; correct: number };
  downgradedLines: number;
  lines: BenchLine[];
}

export interface BenchFixture {
  name: string;
  source: string;
  pageChars: number;
  runs: Record<Strategy, BenchRun>;
  agreement: { agree: number; total: number; lines: { id: number; fullPage: Verdict; evidence: Verdict; agree: boolean }[] };
}

export interface BenchResult {
  generatedAt: string;
  judge: { provider: string; model: string; fake: boolean; tokensEstimated: boolean; note: string };
  fixtures: BenchFixture[];
  totals: Record<Strategy, { modelCalls: number; promptTokens: number; completionTokens: number; promptChars: number; judgeLatencyMs: number; scored: number; correct: number; downgradedLines: number }> & {
    agree: number;
    total: number;
  };
}

export interface BenchInput {
  name: string;
  source: string;
  html: string;
}

const round = (n: number): number => Math.round(n * 100) / 100;

function toBenchLine(l: LineAnswer): BenchLine {
  return {
    id: l.id,
    key: l.key,
    verdict: l.verdict,
    modelCalled: l.call !== undefined,
    promptTokens: l.call?.inputTokens ?? 0,
    completionTokens: l.call?.outputTokens ?? 0,
    promptChars: l.call?.promptChars ?? 0,
    latencyMs: l.call?.latencyMs ?? 0,
    downgraded: l.downgraded,
    quote: l.quote,
  };
}

async function runOne(input: BenchInput, strategy: Strategy, llm: LlmClient): Promise<{ run: BenchRun; pageChars: number; estimated: boolean }> {
  const started = performance.now();
  const report = await runRulecheck({ input: input.html, llm, strategy, conversationId: `bench-${input.name}-${strategy}` });
  const lines = report.lines.map(toBenchLine);
  const gold = GOLD[input.name];
  const firm = gold ? report.lines.filter((l) => gold[l.id]?.firm) : [];
  return {
    pageChars: report.pageChars,
    estimated: report.usage.estimated,
    run: {
      strategy,
      overall: report.overall,
      modelCalls: report.usage.llmCalls,
      promptTokens: report.usage.inputTokens,
      completionTokens: report.usage.outputTokens,
      promptChars: report.usage.promptChars,
      judgeLatencyMs: round(lines.reduce((s, l) => s + l.latencyMs, 0)),
      wallMs: round(performance.now() - started),
      accuracy: { scored: firm.length, correct: firm.filter((l) => gold?.[l.id]?.verdict === l.verdict).length },
      downgradedLines: report.lines.filter((l) => l.downgraded && l.downgraded !== "no_evidence").length,
      lines,
    },
  };
}

export async function runBench(inputs: readonly BenchInput[], llm: LlmClient, now: Date = new Date()): Promise<BenchResult> {
  const fake = llm.provider === "fake";
  let estimated = false;
  const fixtures: BenchFixture[] = [];
  for (const input of inputs) {
    const full = await runOne(input, "full-page", llm);
    const ev = await runOne(input, "evidence", llm);
    estimated ||= full.estimated || ev.estimated;
    const lines = CHECKLIST.map((c) => {
      const fullPage = full.run.lines.find((l) => l.id === c.id)?.verdict ?? "UNSURE";
      const evidence = ev.run.lines.find((l) => l.id === c.id)?.verdict ?? "UNSURE";
      return { id: c.id, fullPage, evidence, agree: fullPage === evidence };
    });
    fixtures.push({
      name: input.name,
      source: input.source,
      pageChars: ev.pageChars,
      runs: { "full-page": full.run, evidence: ev.run },
      agreement: { agree: lines.filter((l) => l.agree).length, total: lines.length, lines },
    });
  }
  const sum = (s: Strategy) => ({
    modelCalls: fixtures.reduce((t, f) => t + f.runs[s].modelCalls, 0),
    promptTokens: fixtures.reduce((t, f) => t + f.runs[s].promptTokens, 0),
    completionTokens: fixtures.reduce((t, f) => t + f.runs[s].completionTokens, 0),
    promptChars: fixtures.reduce((t, f) => t + f.runs[s].promptChars, 0),
    judgeLatencyMs: round(fixtures.reduce((t, f) => t + f.runs[s].judgeLatencyMs, 0)),
    scored: fixtures.reduce((t, f) => t + f.runs[s].accuracy.scored, 0),
    correct: fixtures.reduce((t, f) => t + f.runs[s].accuracy.correct, 0),
    downgradedLines: fixtures.reduce((t, f) => t + f.runs[s].downgradedLines, 0),
  });
  return {
    generatedAt: now.toISOString(),
    judge: {
      provider: llm.provider,
      model: llm.model,
      fake,
      tokensEstimated: estimated,
      note: fake
        ? "FAKE JUDGE: a deterministic keyword matcher, not a model. Token counts are estimates (characters / 4) of the prompt that would be sent. Latency is local compute only, not model latency. Verdict agreement here only shows that both strategies surface the same keyword lines; it says nothing about model quality."
        : "Live model through OpenRouter. Token counts are provider-reported.",
    },
    fixtures,
    totals: {
      "full-page": sum("full-page"),
      evidence: sum("evidence"),
      agree: fixtures.reduce((t, f) => t + f.agreement.agree, 0),
      total: fixtures.reduce((t, f) => t + f.agreement.total, 0),
    },
  };
}

function pct(part: number, whole: number): string {
  if (whole === 0) return "n/a";
  return `${Math.round((part / whole) * 1000) / 10}%`;
}

function counts(run: BenchRun): string {
  const c = { PASS: 0, FAIL: 0, UNSURE: 0 };
  for (const l of run.lines) c[l.verdict] += 1;
  return `${c.PASS}/${c.FAIL}/${c.UNSURE}`;
}

export function benchMarkdown(r: BenchResult): string {
  const tok = r.judge.tokensEstimated ? "est. tokens" : "tokens";
  const out: string[] = [];
  out.push(`# Rulecheck bench, ${r.generatedAt}`);
  out.push("");
  out.push(`Judge: ${r.judge.provider}/${r.judge.model}`);
  out.push("");
  out.push(`> ${r.judge.note}`);
  out.push("");
  out.push("## Per fixture and strategy");
  out.push("");
  out.push(`| Fixture | Strategy | Model calls | Prompt ${tok} | Completion ${tok} | Judge latency ms | Wall ms | PASS/FAIL/UNSURE | Overall |`);
  out.push("| --- | --- | ---: | ---: | ---: | ---: | ---: | --- | --- |");
  for (const f of r.fixtures) {
    for (const s of STRATEGIES) {
      const run = f.runs[s];
      out.push(`| ${f.name} | ${s} | ${run.modelCalls} | ${run.promptTokens} | ${run.completionTokens} | ${run.judgeLatencyMs} | ${run.wallMs} | ${counts(run)} | ${run.overall} |`);
    }
  }
  out.push("");
  out.push("## Totals");
  out.push("");
  out.push(`| Strategy | Model calls | Prompt ${tok} | Completion ${tok} | Judge latency ms | Mean ms per call | Correct on firm gold lines | Lines downgraded by fail-closed checks |`);
  out.push("| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |");
  for (const s of STRATEGIES) {
    const t = r.totals[s];
    const mean = t.modelCalls > 0 ? round(t.judgeLatencyMs / t.modelCalls) : 0;
    out.push(`| ${s} | ${t.modelCalls} | ${t.promptTokens} | ${t.completionTokens} | ${t.judgeLatencyMs} | ${mean} | ${t.correct} of ${t.scored} | ${t.downgradedLines} |`);
  }
  const fp = r.totals["full-page"].promptTokens;
  const ev = r.totals.evidence.promptTokens;
  out.push("");
  out.push(`Evidence prompt ${tok} as a share of full-page: ${pct(ev, fp)}.`);
  out.push(`Verdict agreement between strategies: ${r.totals.agree} of ${r.totals.total} lines (${pct(r.totals.agree, r.totals.total)}).`);
  out.push("");
  out.push("## Per line");
  out.push("");
  out.push(`| Fixture | Line | Full-page prompt ${tok} | Evidence prompt ${tok} | Full-page verdict | Evidence verdict | Agree |`);
  out.push("| --- | ---: | ---: | ---: | --- | --- | --- |");
  for (const f of r.fixtures) {
    for (const a of f.agreement.lines) {
      const fl = f.runs["full-page"].lines.find((l) => l.id === a.id);
      const el = f.runs.evidence.lines.find((l) => l.id === a.id);
      const evTok = el?.modelCalled ? String(el.promptTokens) : "0 (no call)";
      out.push(`| ${f.name} | ${a.id} | ${fl?.promptTokens ?? 0} | ${evTok} | ${a.fullPage} | ${a.evidence} | ${a.agree ? "yes" : "no"} |`);
    }
  }
  out.push("");
  return out.join("\n");
}
