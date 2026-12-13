import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const FIXTURES = [
  "dev-sentry-rules.html",
  "dev-sentry-challenge.html",
  "qloo-devpost-rules.html",
  "kiroween-devpost-rules.html",
  "learn-ai-basics-devpost-rules.html",
] as const;

export function fixture(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), "utf8");
}
