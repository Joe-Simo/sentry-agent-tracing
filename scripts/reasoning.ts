/**
 * npm run reasoning
 * One page, evidence strategy, live model: compares the saved baseline (model default reasoning)
 * with the same run under RULECHECK_REASONING. Prints the SDK's own record of what it sent to Sentry.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import * as Sentry from "@sentry/node";
import { runRulecheck } from "../src/agent.js";
import { llmFromEnv } from "../src/config.js";
import { readFixture } from "../src/fixtures.js";
import { GOLD } from "../src/gold.js";

const NAME = "dev-sentry-rules.html";
const sent = { transactions: 0, ok200: 0, spans: 0, ops: {} as Record<string, number> };
Sentry.getClient()?.on("afterSendEvent", (event, response) => {
  if (event.type !== "transaction") return;
  sent.transactions += 1;
  if (response?.statusCode === 200) sent.ok200 += 1;
  for (const s of event.spans ?? []) {
    sent.spans += 1;
    const op = s.op ?? "none";
    sent.ops[op] = (sent.ops[op] ?? 0) + 1;
  }
});

async function main(): Promise<void> {
  const llm = llmFromEnv(process.env);
  const effort = process.env.RULECHECK_REASONING ?? "default";
  const report = await runRulecheck({ input: readFixture(NAME), llm, strategy: "evidence", conversationId: "reasoning-" + effort });
  const gold = GOLD[NAME] ?? {};
  const firm = report.lines.filter((l) => gold[l.id]?.firm);
  const calls = report.lines.filter((l) => l.call);
  const out = {
    generatedAt: new Date().toISOString(),
    model: report.model,
    reasoningEffort: effort,
    fixture: NAME,
    strategy: "evidence",
    modelCalls: calls.length,
    promptTokens: report.usage.inputTokens,
    completionTokens: report.usage.outputTokens,
    judgeLatencyMs: Math.round(calls.reduce((t, l) => t + (l.call?.latencyMs ?? 0), 0)),
    accuracy: { scored: firm.length, correct: firm.filter((l) => gold[l.id]?.verdict === l.verdict).length },
    downgraded: report.lines.filter((l) => l.downgraded && l.downgraded !== "no_evidence").map((l) => l.id + ":" + l.downgraded),
    verdicts: report.lines.map((l) => l.id + ":" + l.verdict),
    perCall: calls.map((l) => ({ line: l.id, completionTokens: l.call?.outputTokens, latencyMs: Math.round(l.call?.latencyMs ?? 0) })),
  };
  await Sentry.flush(10000);
  mkdirSync("results", { recursive: true });
  writeFileSync("results/reasoning-" + effort + "-" + new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }) + ".json", JSON.stringify({ ...out, sentSdkRecord: sent }, null, 2) + "\n");
  console.log(JSON.stringify({ ...out, sentSdkRecord: sent }, null, 1));
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
