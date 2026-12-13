import type { RulecheckReport } from "./agent.js";

export function formatReport(report: RulecheckReport): string {
  const out: string[] = [];
  out.push(`Source: ${report.source}`);
  out.push(`Model: ${report.provider}/${report.model}  Strategy: ${report.strategy}`);
  for (const line of report.lines) {
    out.push(`${line.id}. [${line.verdict}] ${line.question}`);
    out.push(line.quote ? `   Quote: "${line.quote}"` : "   Quote: none");
    out.push(`   Why: ${line.reason}`);
  }
  const u = report.usage;
  out.push(`Overall: ${report.overall}`);
  out.push(
    `LLM calls: ${u.llmCalls}  input tokens: ${u.inputTokens}  output tokens: ${u.outputTokens}${u.estimated ? " (estimated)" : ""}  time: ${report.durationMs} ms`,
  );
  return out.join("\n");
}
