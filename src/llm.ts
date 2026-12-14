/**
 * The model sits behind a small interface so tests run with a deterministic fake
 * and no network. The real client uses the Vercel AI SDK, which Sentry's
 * vercelAIIntegration instruments automatically (it is on by default when
 * tracing is enabled), so that client does not add its own chat span.
 */
import { generateText } from "ai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";

export interface LlmRequest {
  system: string;
  prompt: string;
}

export interface LlmUsage {
  inputTokens?: number;
  outputTokens?: number;
  /** True when counts are estimates (the fake client), not provider-reported. */
  estimated?: boolean;
}

export interface LlmResponse {
  text: string;
  model: string;
  usage: LlmUsage;
  finishReason?: string;
}

export interface LlmClient {
  provider: string;
  model: string;
  /** True when Sentry already creates the gen_ai.chat span for this client. */
  autoInstrumented: boolean;
  complete(request: LlmRequest): Promise<LlmResponse>;
}

/** Rough token estimate (about 4 characters per token). Used only by the fake client. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export class FakeLlm implements LlmClient {
  readonly provider = "fake";
  readonly autoInstrumented = false;
  constructor(
    private readonly respond: (request: LlmRequest) => string,
    readonly model = "fake-judge-v1",
  ) {}

  complete(request: LlmRequest): Promise<LlmResponse> {
    const text = this.respond(request);
    return Promise.resolve({
      text,
      model: this.model,
      usage: {
        inputTokens: estimateTokens(request.system + request.prompt),
        outputTokens: estimateTokens(text),
        estimated: true,
      },
      finishReason: "stop",
    });
  }
}

export type ReasoningEffort = "high" | "medium" | "low" | "minimal" | "none";

export class OpenRouterLlm implements LlmClient {
  readonly provider = "openrouter";
  readonly autoInstrumented = true;
  private readonly openrouter;

  constructor(
    apiKey: string,
    readonly model: string,
    private readonly reasoningEffort?: ReasoningEffort,
  ) {
    this.openrouter = createOpenRouter({ apiKey });
  }

  async complete(request: LlmRequest): Promise<LlmResponse> {
    const result = await generateText({
      model: this.reasoningEffort
        ? this.openrouter(this.model, { reasoning: { effort: this.reasoningEffort } })
        : this.openrouter(this.model),
      system: request.system,
      prompt: request.prompt,
      temperature: 0,
    });
    return {
      text: result.text,
      model: this.model,
      usage: { inputTokens: result.usage.inputTokens, outputTokens: result.usage.outputTokens },
      finishReason: result.finishReason,
    };
  }
}
