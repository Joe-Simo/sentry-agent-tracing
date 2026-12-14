/**
 * npm run trace-check [-- --fake]
 * Runs the agent once on a short inline rules text and records what the Sentry transport answered
 * for every envelope the SDK sent. Status 200 means Sentry's ingest accepted the spans.
 * It does not read anything back from Sentry, so look at the Sentry UI for the traces themselves.
 */
import * as Sentry from "@sentry/node";
import { runRulecheck } from "../src/agent.js";
import { llmFromEnv } from "../src/config.js";

type Env = [unknown, [{ type: string }, unknown][]];
const transport = Sentry.getClient()?.getTransport() as unknown as { send: (e: unknown) => Promise<unknown> } | undefined;
if (!transport) throw new Error("Set SENTRY_DSN first.");
const original = transport.send.bind(transport);
const sent: { status: number | undefined; items: string[] }[] = [];
transport.send = async (envelope) => {
  const res = (await original(envelope)) as { statusCode?: number } | undefined;
  sent.push({ status: res?.statusCode, items: (envelope as Env)[1].map((i) => i[0].type) });
  return res;
};

const TEXT = process.env.TRACE_TEXT ??
  "No purchase necessary to enter. Entries must include a short demo video or a working link. Winners are chosen by a panel of judges.";

async function main(): Promise<void> {
  const fake = process.argv.includes("--fake");
  const llm = llmFromEnv(process.env, fake);
  const report = await runRulecheck({ input: TEXT, llm, conversationId: "trace-check" });
  await Sentry.flush(10000);
  console.log(
    JSON.stringify({ judge: llm.provider + "/" + llm.model, modelCalls: report.usage.llmCalls, envelopes: sent }, null, 1),
  );
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
