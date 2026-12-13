import { readFileSync } from "node:fs";
import * as Sentry from "@sentry/node";
import { runRulecheck, type Strategy } from "./agent.js";
import { llmFromEnv } from "./config.js";
import { formatReport } from "./format.js";

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const fake = args.includes("--fake");
  const json = args.includes("--json");
  const strategy: Strategy = args.includes("--full-page") ? "full-page" : "evidence";
  const target = args.find((a) => !a.startsWith("--"));
  if (!target) {
    console.error("Usage: npm run check -- <rules-url | path/to/page.html> [--fake] [--full-page] [--json]");
    process.exitCode = 2;
    return;
  }
  const input = /^https?:\/\//i.test(target) ? target : readFileSync(target, "utf8");
  const report = await runRulecheck({ input, llm: llmFromEnv(process.env, fake), strategy });
  console.log(json ? JSON.stringify(report, null, 2) : formatReport(report));
}

main()
  .catch((err: unknown) => {
    Sentry.captureException(err);
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => Sentry.flush(5000));
