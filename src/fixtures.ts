/**
 * The five rules pages saved as fixtures (see test/fixtures/SOURCES.md).
 * Used by the tests, the bench, and the demo's "pick a fixture" option.
 */
import { readFileSync } from "node:fs";

export interface FixtureInfo {
  name: string;
  label: string;
  source: string;
  /** Static URL literal so the Vercel file tracer bundles the fixture with the server. */
  file: URL;
}

export const FIXTURE_LIST: readonly FixtureInfo[] = [
  { name: "dev-sentry-rules.html", file: new URL("../test/fixtures/dev-sentry-rules.html", import.meta.url), label: "DEV Sentry challenge contest rules", source: "https://dev.to/page/sentry-2026-12-02-contest-rules" },
  { name: "dev-sentry-challenge.html", file: new URL("../test/fixtures/dev-sentry-challenge.html", import.meta.url), label: "DEV Sentry challenge page", source: "https://dev.to/challenges/sentry-2026-12-02" },
  { name: "qloo-devpost-rules.html", file: new URL("../test/fixtures/qloo-devpost-rules.html", import.meta.url), label: "Qloo hackathon rules (Devpost)", source: "https://qloo.devpost.com/rules" },
  { name: "kiroween-devpost-rules.html", file: new URL("../test/fixtures/kiroween-devpost-rules.html", import.meta.url), label: "Kiroween rules (Devpost)", source: "https://kiroween.devpost.com/rules" },
  { name: "learn-ai-basics-devpost-rules.html", file: new URL("../test/fixtures/learn-ai-basics-devpost-rules.html", import.meta.url), label: "Learn AI Basics rules (Devpost)", source: "https://learn-ai-basics.devpost.com/rules" },
];

export function findFixture(name: string): FixtureInfo | undefined {
  return FIXTURE_LIST.find((f) => f.name === name);
}

/** Read a fixture by its listed name only, so callers cannot read arbitrary files. */
export function readFixture(name: string): string {
  const info = findFixture(name);
  if (!info) throw new Error(`Unknown fixture: ${name}`);
  return readFileSync(info.file, "utf8");
}
