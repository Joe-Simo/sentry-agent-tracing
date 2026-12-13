import { describe, expect, it, vi } from "vitest";
import { runRulecheck } from "../src/agent.js";
import { createFakeJudge } from "../src/fake-judge.js";
import { htmlToText } from "../src/extract.js";
import { quoteIsOnPage } from "../src/judge.js";
import { FakeLlm } from "../src/llm.js";
import { FIXTURES, fixture } from "./helpers.js";

describe("runRulecheck on saved rules pages", () => {
  it.each(FIXTURES)("answers all 9 lines with on-page quotes for %s", async (name) => {
    const html = fixture(name);
    const report = await runRulecheck({ input: html, llm: createFakeJudge() });
    expect(report.lines.map((l) => l.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const text = htmlToText(html);
    for (const l of report.lines) {
      if (l.verdict !== "UNSURE") expect(l.quote && quoteIsOnPage(l.quote, text)).toBe(true);
    }
    if (report.overall === "PASS") expect(report.lines.every((l) => l.verdict === "PASS")).toBe(true);
    expect(report.usage.llmCalls).toBeGreaterThan(0);
    expect(report.usage.inputTokens).toBeGreaterThan(0);
  });

  it("passes line 1 on the Sentry challenge rules with the no-purchase quote", async () => {
    const report = await runRulecheck({ input: fixture("dev-sentry-rules.html"), llm: createFakeJudge() });
    const l1 = report.lines[0]!;
    expect(l1.verdict).toBe("PASS");
    expect(l1.quote).toMatch(/NO (ENTRY FEE|PURCHASE NECESSARY)/);
    expect(report.overall).not.toBe("PASS");
  });

  it("fails Kiroween on the YouTube-only video rule", async () => {
    const report = await runRulecheck({ input: fixture("kiroween-devpost-rules.html"), llm: createFakeJudge() });
    const l6 = report.lines.find((l) => l.key === "accounts")!;
    expect(l6.verdict).toBe("FAIL");
    expect(l6.quote).toMatch(/publicly visible on YouTube/);
    expect(report.overall).toBe("FAIL");
  });

  it("does not fail Learn AI Basics on video hosting, since Vimeo is allowed there", async () => {
    const report = await runRulecheck({ input: fixture("learn-ai-basics-devpost-rules.html"), llm: createFakeJudge() });
    expect(report.lines.find((l) => l.key === "accounts")!.verdict).not.toBe("FAIL");
  });

  it("fails closed when the model invents quotes", async () => {
    const liar = new FakeLlm(() => JSON.stringify({ verdict: "PASS", quote: "Joe never has to do anything at all.", reason: "trust me" }));
    const report = await runRulecheck({ input: fixture("qloo-devpost-rules.html"), llm: liar });
    expect(report.lines.every((l) => l.verdict === "UNSURE")).toBe(true);
    expect(report.overall).toBe("UNSURE");
  });

  it("fetches URLs through fetch_page and skips fetching for inline text", async () => {
    const fetchImpl = vi.fn(() => Promise.resolve(new Response(fixture("dev-sentry-rules.html"), { status: 200 })));
    const report = await runRulecheck({ input: "https://dev.to/page/sentry-2026-12-02-contest-rules", llm: createFakeJudge(), fetchImpl });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(report.source).toBe("https://dev.to/page/sentry-2026-12-02-contest-rules");
    expect(report.lines[0]!.verdict).toBe("PASS");
  });

  it("surfaces fetch errors instead of guessing", async () => {
    const fetchImpl = vi.fn(() => Promise.resolve(new Response("nope", { status: 403 })));
    await expect(runRulecheck({ input: "https://example.com/rules", llm: createFakeJudge(), fetchImpl })).rejects.toThrow(/HTTP 403/);
  });

  it("full-page strategy sends far more prompt text than the evidence strategy", async () => {
    const html = fixture("kiroween-devpost-rules.html");
    const evidence = await runRulecheck({ input: html, llm: createFakeJudge(), strategy: "evidence" });
    const full = await runRulecheck({ input: html, llm: createFakeJudge(), strategy: "full-page" });
    expect(full.usage.promptChars).toBeGreaterThan(evidence.usage.promptChars * 5);
  });
});
