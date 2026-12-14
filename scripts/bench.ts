/**
 * npm run bench [-- --fake]
 * Runs full-page vs evidence over the 5 saved fixtures and writes
 * results/bench-<date>.json and results/bench-<date>.md.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import * as Sentry from "@sentry/node";
import { benchMarkdown, runBench } from "../src/bench.js";
import { llmFromEnv } from "../src/config.js";
import { FIXTURE_LIST, readFixture } from "../src/fixtures.js";

async function main(): Promise<void> {
  const fake = process.argv.includes("--fake");
  const llm = llmFromEnv(process.env, fake);
  const only = process.argv.find((a) => a.startsWith("--fixtures="))?.slice(11).split(",");
  const tag = process.argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "";
  const inputs = FIXTURE_LIST.filter((f) => !only || only.includes(f.name)).map((f) => ({ name: f.name, source: f.source, html: readFixture(f.name) }));
  const result = await runBench(inputs, llm);
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  mkdirSync("results", { recursive: true });
  const base = `results/bench-${tag ? tag + "-" : ""}${day}`;
  writeFileSync(`${base}.json`, JSON.stringify(result, null, 2) + "\n");
  const md = benchMarkdown(result);
  writeFileSync(`${base}.md`, md);
  console.log(md);
  console.log(`Wrote ${base}.json and ${base}.md`);
}

main()
  .catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => Sentry.flush(5000));
