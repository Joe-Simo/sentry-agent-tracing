import { createFakeJudge } from "./fake-judge.js";
import { OpenRouterLlm, type LlmClient } from "./llm.js";

/** Pick the model client from env. Falls back to the deterministic fake when no key is set. */
export function llmFromEnv(env: NodeJS.ProcessEnv = process.env, forceFake = false): LlmClient {
  if (forceFake || !env.OPENROUTER_API_KEY) return createFakeJudge();
  const model = env.RULECHECK_MODEL;
  if (!model) throw new Error("Set RULECHECK_MODEL (an OpenRouter model id) when OPENROUTER_API_KEY is set.");
  return new OpenRouterLlm(env.OPENROUTER_API_KEY, model);
}
