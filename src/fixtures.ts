/**
 * The five rules pages saved as fixtures (see test/fixtures/SOURCES.md).
 * Used by the tests, the bench, and the demo's "pick a fixture" option.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

export interface FixtureInfo {
  name: string;
  label: string;
  source: string;
}

export const FIXTURE_LIST: readonly FixtureInfo[] = [
  { name: "dev-sentry-rules.html", label: "DEV Sentry challenge contest rules", source: "https://dev.to/page/sentry-2026-12-02-contest-rules" },
  { name: "dev-sentry-challenge.html", label: "DEV Sentry challenge page", source: "https://dev.to/challenges/sentry-2026-12-02" },
  { name: "qloo-devpost-rules.html", label: "Qloo hackathon rules (Devpost)", source: "https://qloo.devpost.com/rules" },
  { name: "kiroween-devpost-rules.html", label: "Kiroween rules (Devpost)", source: "https://kiroween.devpost.com/rules" },
  { name: "learn-ai-basics-devpost-rules.html", label: "Learn AI Basics rules (Devpost)", source: "https://learn-ai-basics.devpost.com/rules" },
];

export function findFixture(name: string): FixtureInfo | undefined {
  return FIXTURE_LIST.find((f) => f.name === name);
}

/** Read a fixture by its listed name only, so callers cannot read arbitrary files. */
export function readFixture(name: string, root: string = process.cwd()): string {
  const info = findFixture(name);
  if (!info) throw new Error(`Unknown fixture: ${name}`);
  return readFileSync(join(root, "test", "fixtures", info.name), "utf8");
}
