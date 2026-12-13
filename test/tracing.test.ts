import { beforeEach, describe, expect, it, vi } from "vitest";

interface Recorded {
  op: string;
  name: string;
  attributes: Record<string, unknown>;
  status?: unknown;
}

const recorded: Recorded[] = [];

vi.mock("@sentry/node", () => ({
  setConversationId: vi.fn(),
  startSpan: async (
    opts: { op: string; name: string; attributes: Record<string, unknown> },
    fn: (span: unknown) => Promise<unknown>,
  ) => {
    const rec: Recorded = { op: opts.op, name: opts.name, attributes: { ...opts.attributes } };
    recorded.push(rec);
    const span = {
      setAttribute: (k: string, v: unknown) => {
        rec.attributes[k] = v;
      },
      setStatus: (s: unknown) => {
        rec.status = s;
      },
    };
    return fn(span);
  },
}));

const { runRulecheck } = await import("../src/agent.js");
const { createFakeJudge } = await import("../src/fake-judge.js");
const { fixture } = await import("./helpers.js");

describe("Sentry agent spans", () => {
  beforeEach(() => {
    recorded.length = 0;
  });

  it("emits invoke_agent, execute_tool and chat spans with token counts", async () => {
    const fetchImpl = vi.fn(() => Promise.resolve(new Response(fixture("dev-sentry-rules.html"), { status: 200 })));
    const report = await runRulecheck({ input: "https://dev.to/page/sentry-2026-12-02-contest-rules", llm: createFakeJudge(), fetchImpl });

    const agent = recorded.filter((r) => r.op === "gen_ai.invoke_agent");
    expect(agent).toHaveLength(1);
    expect(agent[0]!.name).toBe("invoke_agent Rulecheck");
    expect(agent[0]!.attributes["gen_ai.operation.name"]).toBe("invoke_agent");
    expect(agent[0]!.attributes["rulecheck.llm_calls"]).toBe(report.usage.llmCalls);

    const tools = recorded.filter((r) => r.op === "gen_ai.execute_tool").map((r) => r.attributes["gen_ai.tool.name"]);
    expect(tools.filter((t) => t === "fetch_page")).toHaveLength(1);
    expect(tools.filter((t) => t === "extract_text")).toHaveLength(1);
    expect(tools.filter((t) => t === "find_evidence")).toHaveLength(9);

    const chats = recorded.filter((r) => r.op === "gen_ai.chat");
    expect(chats).toHaveLength(report.usage.llmCalls);
    for (const c of chats) {
      expect(c.name).toBe("chat fake-judge-v1");
      expect(c.attributes["gen_ai.operation.name"]).toBe("chat");
      expect(c.attributes["gen_ai.agent.name"]).toBe("Rulecheck");
      expect(c.attributes["gen_ai.usage.input_tokens"]).toBeGreaterThan(0);
      expect(c.attributes["gen_ai.usage.output_tokens"]).toBeGreaterThan(0);
      expect(typeof c.attributes["gen_ai.input.messages"]).toBe("string");
    }
  });

  it("marks a failing tool span as an error", async () => {
    const fetchImpl = vi.fn(() => Promise.resolve(new Response("x", { status: 500 })));
    await expect(runRulecheck({ input: "https://example.com/r", llm: createFakeJudge(), fetchImpl })).rejects.toThrow();
    const fetchSpan = recorded.find((r) => r.attributes["gen_ai.tool.name"] === "fetch_page")!;
    expect(fetchSpan.status).toEqual({ code: 2, message: "internal_error" });
    expect(fetchSpan.attributes["error.type"]).toBe("Error");
  });

  it("does not add a manual chat span for auto-instrumented clients", async () => {
    const llm = {
      provider: "openrouter",
      model: "test-model",
      autoInstrumented: true,
      complete: () => Promise.resolve({ text: '{"verdict":"UNSURE","quote":"","reason":"r"}', model: "test-model", usage: { inputTokens: 10, outputTokens: 5 } }),
    };
    await runRulecheck({ input: fixture("dev-sentry-rules.html"), llm });
    expect(recorded.filter((r) => r.op === "gen_ai.chat")).toHaveLength(0);
  });
});
