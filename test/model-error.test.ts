import { describe, expect, it } from "vitest";
import { runRulecheck } from "../src/agent.js";
import type { LlmClient } from "../src/llm.js";
import { fixture } from "./helpers.js";

describe("model errors fail closed", () => {
  it("turns a failing model call into UNSURE with downgraded=model_error instead of crashing the run", async () => {
    let calls = 0;
    const llm: LlmClient = {
      provider: "openrouter",
      model: "free-model:free",
      autoInstrumented: true,
      complete: () => {
        calls += 1;
        return Promise.reject(new Error("temporarily rate-limited upstream"));
      },
    };
    const report = await runRulecheck({ input: fixture("dev-sentry-rules.html"), llm });
    expect(calls).toBeGreaterThan(0);
    expect(report.lines).toHaveLength(9);
    expect(report.overall).toBe("UNSURE");
    const failed = report.lines.filter((l) => l.downgraded === "model_error");
    expect(failed).toHaveLength(calls);
    for (const l of failed) {
      expect(l.verdict).toBe("UNSURE");
      expect(l.quote).toBeNull();
      expect(l.reason).toMatch(/rate-limited/);
    }
  });
});
