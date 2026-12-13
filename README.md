# Rulecheck

An agent that reads one hackathon's official rules page and answers a 9-line eligibility checklist. Every answer is PASS, FAIL or UNSURE, and every PASS or FAIL carries a quote copied from the page. If the page does not settle a line, the answer is UNSURE. The agent is traced with Sentry Agent Tracing: every tool call, model call and token count lands in Sentry.

Built for the DEV Sentry Agent Tracing Challenge (Dec 9 to Dec 27, 2026).

> Status: work in progress. The agent core, the tracing and the tests are in place. The Sentry project, the live demo, the measured before/after run and the DEV post are still to come. No trace numbers are reported here yet because none have been measured.

## How it works

```
invoke_agent Rulecheck            gen_ai.invoke_agent
  execute_tool fetch_page         gen_ai.execute_tool   (URL input only)
  execute_tool extract_text       gen_ai.execute_tool
  for each of the 9 lines:
    execute_tool find_evidence    gen_ai.execute_tool
    chat <model>                  gen_ai.chat           (skipped when no span matches)
```

1. `fetch_page` downloads the rules page.
2. `extract_text` strips the HTML and splits the text into sentence spans.
3. `find_evidence` ranks the spans that bear on one checklist line.
4. The judge model gets the line plus its candidate spans and replies with JSON: verdict, quote, reason.
5. Fail-closed checks: an unparseable reply, a missing quote, or a quote that is not on the page turns the answer into UNSURE. The overall verdict is PASS only when all 9 lines pass.

The tool order is fixed in code; the model only judges. Spans follow the documented manual instrumentation for Node.js (https://docs.sentry.io/platforms/javascript/guides/node/ai-agent-monitoring/manual-instrumentation/). With a real model the AI SDK call is traced by Sentry's `vercelAIIntegration`, which is on by default when tracing is enabled (https://docs.sentry.io/platforms/javascript/guides/node/configuration/integrations/vercelai/), so the app does not add a second chat span for it.

Two prompt strategies exist so the cost of context can be measured on the same pages: `evidence` (default, candidate spans only) and `full-page` (the whole extracted page per line).

## Run it

Node 20 or newer.

```bash
npm install
npm test
npm run check -- https://dev.to/page/sentry-2026-12-02-contest-rules --fake
npm run check -- test/fixtures/kiroween-devpost-rules.html --fake --json
npm run dev   # http://localhost:3000
```

Environment (see `.env.example`): `SENTRY_DSN` is optional, and without it nothing is sent. `OPENROUTER_API_KEY` plus `RULECHECK_MODEL` switch from the fake judge to a real model through OpenRouter.

`--fake` uses a deterministic keyword matcher in place of the model. It exists so tests run offline. It is not a judge and its answers are not the agent's answers.

## Tests

Vitest runs against five rules pages saved as fixtures (see `test/fixtures/SOURCES.md`). The tests check that every line gets an answer, that every PASS or FAIL quote is really on the page, that invented quotes fail closed, and that the expected Sentry spans and token attributes are emitted.

## What the traces showed

To be written from real traces after the first runs.

## What it does not claim

- It does not replace reading the rules. It helps a person or a bot find the lines that matter, and it fails closed.
- It does not give legal advice or decide eligibility for anyone.
- The fake judge used in tests is a keyword matcher, not the agent's model.
- No latency, token or cost numbers are claimed until they are measured from Sentry traces.

## AI use disclosure

This project was built with help from AI coding assistants (Grok Bot), which wrote code and docs under Joe Simo's direction; the work was reviewed and tested before commit. At run time the agent uses a language model (through OpenRouter) to judge each checklist line.

## Credits

Sentry JavaScript SDK (`@sentry/node`), Vercel AI SDK (`ai`), OpenRouter AI SDK provider, Zod, Vitest. Fixture pages belong to their publishers (DEV, Devpost) and are kept only as test inputs.

## License

MIT
