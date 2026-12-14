import * as Sentry from "@sentry/node";
import { CHECKLIST, type ChecklistLine } from "./checklist.js";
import { findEvidence, type EvidenceSpan } from "./evidence.js";
import { htmlToText, looksLikeHtml, normalizeText, splitSpans } from "./extract.js";
import {
  JUDGE_SYSTEM,
  buildJudgePrompt,
  overallVerdict,
  parseJudgeReply,
  settleLine,
  type LineAnswer,
  type Verdict,
} from "./judge.js";
import type { LlmClient, LlmResponse } from "./llm.js";
import { agentSpan, chatSpan, toolSpan } from "./tracing.js";

/**
 * evidence: send each line only the ranked candidate spans (default).
 * full-page: send each line the whole extracted page text (baseline for the before/after run).
 */
export type Strategy = "evidence" | "full-page";

export interface RulecheckOptions {
  /** A rules page URL (http/https) or the page text or HTML itself. */
  input: string;
  llm: LlmClient;
  strategy?: Strategy;
  fetchImpl?: typeof fetch;
  /** Optional chat/session id; grouped in Sentry Conversations when set. */
  conversationId?: string;
  maxPageBytes?: number;
}

export interface RulecheckReport {
  source: string;
  strategy: Strategy;
  model: string;
  provider: string;
  pageChars: number;
  spanCount: number;
  lines: LineAnswer[];
  overall: Verdict;
  usage: { llmCalls: number; inputTokens: number; outputTokens: number; estimated: boolean; promptChars: number };
  durationMs: number;
}

const TOOLS = {
  fetch_page: { name: "fetch_page", description: "Download the official rules page over HTTP." },
  extract_text: { name: "extract_text", description: "Strip HTML and split the page into sentence spans." },
  find_evidence: { name: "find_evidence", description: "Rank page spans that bear on one checklist line." },
} as const;

export function isUrl(input: string): boolean {
  return /^https?:\/\/\S+$/i.test(input.trim());
}

async function fetchPage(url: string, fetchImpl: typeof fetch, maxBytes: number): Promise<string> {
  return toolSpan(TOOLS.fetch_page, { url }, async (span) => {
    const res = await fetchImpl(url, {
      headers: { "user-agent": "rulecheck/0.1 (+https://github.com/Joe-Simo)" },
      redirect: "follow",
      signal: AbortSignal.timeout(20_000),
    });
    span.setAttribute("http.response.status_code", res.status);
    if (!res.ok) throw new Error(`fetch_page got HTTP ${res.status}`);
    const body = (await res.text()).slice(0, maxBytes);
    span.setAttribute("rulecheck.page_bytes", body.length);
    span.setAttribute("gen_ai.tool.call.result", JSON.stringify({ status: res.status, bytes: body.length }));
    return body;
  });
}

async function extract(raw: string): Promise<{ text: string; spans: string[] }> {
  return toolSpan(TOOLS.extract_text, { chars: raw.length, html: looksLikeHtml(raw) }, (span) => {
    const text = looksLikeHtml(raw) ? htmlToText(raw) : normalizeText(raw);
    const spans = splitSpans(text);
    span.setAttribute("rulecheck.text_chars", text.length);
    span.setAttribute("gen_ai.tool.call.result", JSON.stringify({ chars: text.length, spans: spans.length }));
    return { text, spans };
  });
}

async function evidenceFor(spans: string[], line: ChecklistLine): Promise<EvidenceSpan[]> {
  return toolSpan(TOOLS.find_evidence, { line: line.id, key: line.key }, (span) => {
    const found = findEvidence(spans, line);
    span.setAttribute("rulecheck.candidates", found.length);
    span.setAttribute("gen_ai.tool.call.result", JSON.stringify(found.map((f) => f.index)));
    return found;
  });
}

async function callModel(llm: LlmClient, prompt: string): Promise<LlmResponse> {
  const request = { system: JUDGE_SYSTEM, prompt };
  if (llm.autoInstrumented) return llm.complete(request);
  return chatSpan({ provider: llm.provider, model: llm.model, ...request }, async (span) => {
    const res = await llm.complete(request);
    span.setAttribute("gen_ai.response.model", res.model);
    span.setAttribute("gen_ai.usage.input_tokens", res.usage.inputTokens);
    span.setAttribute("gen_ai.usage.output_tokens", res.usage.outputTokens);
    span.setAttribute("rulecheck.usage_estimated", res.usage.estimated === true);
    span.setAttribute(
      "gen_ai.output.messages",
      JSON.stringify([{ role: "assistant", parts: [{ type: "text", content: res.text }] }]),
    );
    if (res.finishReason) span.setAttribute("gen_ai.response.finish_reasons", JSON.stringify([res.finishReason]));
    return res;
  });
}

export async function runRulecheck(options: RulecheckOptions): Promise<RulecheckReport> {
  const strategy = options.strategy ?? "evidence";
  const fetchImpl = options.fetchImpl ?? fetch;
  const maxPageBytes = options.maxPageBytes ?? 2_000_000;
  const started = Date.now();
  const source = isUrl(options.input) ? options.input.trim() : "inline text";
  if (options.conversationId) Sentry.setConversationId(options.conversationId);

  return agentSpan(
    {
      "gen_ai.provider.name": options.llm.provider,
      "gen_ai.request.model": options.llm.model,
      "rulecheck.strategy": strategy,
      "rulecheck.source": source,
    },
    async (agent) => {
      const raw = isUrl(options.input) ? await fetchPage(options.input.trim(), fetchImpl, maxPageBytes) : options.input;
      const { text, spans } = await extract(raw);

      const usage = { llmCalls: 0, inputTokens: 0, outputTokens: 0, estimated: false, promptChars: 0 };
      const lines: LineAnswer[] = [];
      for (const line of CHECKLIST) {
        let prompt: string;
        if (strategy === "full-page") {
          prompt = buildJudgePrompt({ line, page: text });
        } else {
          const candidates = await evidenceFor(spans, line);
          if (candidates.length === 0) {
            lines.push({
              id: line.id,
              key: line.key,
              question: line.question,
              verdict: "UNSURE",
              quote: null,
              reason: "No span on the page mentions this topic.",
              modelVerdict: null,
              downgraded: "no_evidence",
            });
            continue;
          }
          prompt = buildJudgePrompt({ line, candidates });
        }
        const callStarted = performance.now();
        let res: LlmResponse;
        try {
          res = await callModel(options.llm, prompt);
        } catch (err) {
          // Fail closed: a model error (rate limit, timeout) never becomes a PASS or FAIL.
          usage.llmCalls += 1;
          lines.push({
            id: line.id,
            key: line.key,
            question: line.question,
            verdict: "UNSURE",
            quote: null,
            reason: "The model call failed: " + (err instanceof Error ? err.message.slice(0, 160) : "unknown error"),
            modelVerdict: null,
            downgraded: "model_error",
          });
          continue;
        }
        const call = {
          inputTokens: res.usage.inputTokens ?? 0,
          outputTokens: res.usage.outputTokens ?? 0,
          estimated: res.usage.estimated === true,
          promptChars: JUDGE_SYSTEM.length + prompt.length,
          latencyMs: Math.round((performance.now() - callStarted) * 100) / 100,
        };
        usage.llmCalls += 1;
        usage.promptChars += call.promptChars;
        usage.inputTokens += call.inputTokens;
        usage.outputTokens += call.outputTokens;
        usage.estimated ||= call.estimated;
        lines.push({ ...settleLine(line, parseJudgeReply(res.text), text), call });
      }

      const overall = overallVerdict(lines);
      agent.setAttribute("rulecheck.overall", overall);
      agent.setAttribute("rulecheck.llm_calls", usage.llmCalls);
      agent.setAttribute("rulecheck.prompt_chars", usage.promptChars);
      agent.setAttribute("rulecheck.total_input_tokens", usage.inputTokens);
      agent.setAttribute("rulecheck.total_output_tokens", usage.outputTokens);
      agent.setAttribute("rulecheck.downgraded_lines", lines.filter((l) => l.downgraded).length);
      return {
        source,
        strategy,
        model: options.llm.model,
        provider: options.llm.provider,
        pageChars: text.length,
        spanCount: spans.length,
        lines,
        overall,
        usage,
        durationMs: Date.now() - started,
      };
    },
  );
}
