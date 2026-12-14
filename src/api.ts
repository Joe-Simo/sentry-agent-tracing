/**
 * The /api/check handler, kept free of HTTP plumbing so it runs the same in
 * the local server, the Vercel function and the tests.
 *
 * Body: {"url": "https://..."} or {"fixture": "<saved fixture name>"}, optional "strategy".
 */
import { isIP } from "node:net";
import * as Sentry from "@sentry/node";
import { runRulecheck, isUrl, type RulecheckReport, type Strategy } from "./agent.js";
import { llmFromEnv } from "./config.js";
import { FIXTURE_LIST, findFixture, readFixture } from "./fixtures.js";
import type { LlmClient } from "./llm.js";

export interface CheckResponse {
  status: number;
  body: (RulecheckReport & { judge: { fake: boolean; label: string }; fixture?: string }) | { error: string };
}

export interface CheckDeps {
  env?: NodeJS.ProcessEnv;
  llm?: LlmClient;
  fetchImpl?: typeof fetch;
}

/** Only public http(s) hosts: no localhost, no private or link-local IP literals. */
export function isPublicHttpUrl(raw: string): boolean {
  if (!isUrl(raw)) return false;
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return false;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return false;
  if (u.username || u.password) return false;
  const host = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal") || host.endsWith(".local")) return false;
  const kind = isIP(host);
  if (kind === 4) {
    const [a = 0, b = 0] = host.split(".").map(Number);
    if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)) return false;
  }
  if (kind === 6) return false;
  return true;
}

function judgeLabel(llm: LlmClient): { fake: boolean; label: string } {
  if (llm.provider === "fake") {
    return { fake: true, label: "Fake judge: a keyword matcher, not a model. No model key is set on this deployment." };
  }
  return { fake: false, label: `Model: ${llm.provider}/${llm.model}` };
}

export async function handleCheck(rawBody: string, deps: CheckDeps = {}): Promise<CheckResponse> {
  let body: { url?: unknown; fixture?: unknown; strategy?: unknown };
  try {
    body = JSON.parse(rawBody) as typeof body;
  } catch {
    return { status: 400, body: { error: "Body must be JSON." } };
  }
  if (typeof body !== "object" || body === null) return { status: 400, body: { error: "Body must be a JSON object." } };
  const strategy: Strategy = body.strategy === "full-page" ? "full-page" : "evidence";
  const llm = deps.llm ?? llmFromEnv(deps.env ?? process.env);

  let input: string;
  let fixture: string | undefined;
  if (typeof body.fixture === "string") {
    if (!findFixture(body.fixture)) {
      return { status: 400, body: { error: `Unknown fixture. Pick one of: ${FIXTURE_LIST.map((f) => f.name).join(", ")}` } };
    }
    fixture = body.fixture;
    try {
      input = readFixture(body.fixture);
    } catch (err) {
      Sentry.captureException(err);
      return { status: 500, body: { error: "Could not read the saved page." } };
    }
  } else if (typeof body.url === "string") {
    if (!isPublicHttpUrl(body.url)) return { status: 400, body: { error: "Send a public http(s) rules page URL." } };
    input = body.url.trim();
  } else {
    return { status: 400, body: { error: 'Send {"url": "https://..."} or {"fixture": "<name>"}.' } };
  }

  try {
    const report = await runRulecheck({ input, llm, strategy, fetchImpl: deps.fetchImpl, maxPageBytes: 3_000_000, conversationId: `web-${crypto.randomUUID()}` });
    if (fixture) report.source = findFixture(fixture)?.source ?? report.source;
    return { status: 200, body: { ...report, judge: judgeLabel(llm), ...(fixture ? { fixture } : {}) } };
  } catch (err) {
    Sentry.captureException(err);
    return { status: 502, body: { error: err instanceof Error ? err.message : "The check failed." } };
  }
}

export function fixtureMenu(): { name: string; label: string; source: string }[] {
  return FIXTURE_LIST.map(({ name, label, source }) => ({ name, label, source }));
}
