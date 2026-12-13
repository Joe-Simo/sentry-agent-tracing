/**
 * Thin helpers over the documented Sentry manual agent instrumentation:
 * https://docs.sentry.io/platforms/javascript/guides/node/ai-agent-monitoring/manual-instrumentation/
 *
 * invoke_agent {agent}  (gen_ai.invoke_agent)
 *   execute_tool {tool} (gen_ai.execute_tool)
 *   chat {model}        (gen_ai.chat)
 */
import * as Sentry from "@sentry/node";

export const AGENT_NAME = "Rulecheck";

export type SpanAttributes = Record<string, string | number | boolean | undefined>;

export interface SpanHandle {
  setAttribute(key: string, value: string | number | boolean | undefined): void;
}

function errorType(err: unknown): string {
  if (err instanceof Error) return err.name || "Error";
  return "unknown_error";
}

async function runSpan<T>(
  op: string,
  name: string,
  attributes: SpanAttributes,
  fn: (span: SpanHandle) => T | Promise<T>,
): Promise<T> {
  return Sentry.startSpan({ op, name, attributes }, async (span) => {
    const handle: SpanHandle = {
      setAttribute: (key, value) => {
        if (value !== undefined) span.setAttribute(key, value);
      },
    };
    try {
      return await fn(handle);
    } catch (err) {
      span.setStatus({ code: 2, message: "internal_error" });
      span.setAttribute("error.type", errorType(err));
      throw err;
    }
  });
}

export function agentSpan<T>(
  attributes: SpanAttributes,
  fn: (span: SpanHandle) => T | Promise<T>,
): Promise<T> {
  return runSpan(
    "gen_ai.invoke_agent",
    `invoke_agent ${AGENT_NAME}`,
    { "gen_ai.operation.name": "invoke_agent", "gen_ai.agent.name": AGENT_NAME, ...attributes },
    fn,
  );
}

export function toolSpan<T>(
  tool: { name: string; description: string },
  args: unknown,
  fn: (span: SpanHandle) => T | Promise<T>,
): Promise<T> {
  return runSpan(
    "gen_ai.execute_tool",
    `execute_tool ${tool.name}`,
    {
      "gen_ai.operation.name": "execute_tool",
      "gen_ai.agent.name": AGENT_NAME,
      "gen_ai.tool.name": tool.name,
      "gen_ai.tool.description": tool.description,
      "gen_ai.tool.call.arguments": JSON.stringify(args),
    },
    fn,
  );
}

export function chatSpan<T>(
  request: { provider: string; model: string; system: string; prompt: string },
  fn: (span: SpanHandle) => T | Promise<T>,
): Promise<T> {
  return runSpan(
    "gen_ai.chat",
    `chat ${request.model}`,
    {
      "gen_ai.operation.name": "chat",
      "gen_ai.provider.name": request.provider,
      "gen_ai.request.model": request.model,
      "gen_ai.agent.name": AGENT_NAME,
      "gen_ai.system_instructions": request.system,
      "gen_ai.input.messages": JSON.stringify([
        { role: "user", parts: [{ type: "text", content: request.prompt }] },
      ]),
    },
    fn,
  );
}
