# Rulecheck

An agent that reads one hackathon's official rules page and answers a 9-line eligibility checklist. Every answer is PASS, FAIL or UNSURE, and every PASS or FAIL carries a quote copied from the page. If the page does not settle a line, the answer is UNSURE. The agent is traced with Sentry Agent Tracing: every tool call, model call and token count lands in Sentry.

Built for the DEV Sentry Agent Tracing Challenge (Dec 9 to Dec 27, 2026).

Live demo: https://rulecheck-drab.vercel.app (no login). Pick one of the 5 saved rules pages or paste a rules URL.

> Status: work in progress. The agent core, the tracing, the tests, the bench harness and the live demo are in place. The Sentry project, live-model bench numbers and the DEV post are still to come. The demo has no model key yet, so it runs the fake judge and says so on the page.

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
npm run bench # full-page vs evidence on the 5 fixtures, writes results/bench-<date>.json and .md
```

Environment (see `.env.example`): `SENTRY_DSN` is optional, and without it nothing is sent. `OPENROUTER_API_KEY` plus `RULECHECK_MODEL` switch from the fake judge to a real model through OpenRouter.

`--fake` uses a deterministic keyword matcher in place of the model. It exists so tests run offline. It is not a judge and its answers are not the agent's answers.

## Web demo

`src/server.ts` serves `public/index.html` and `/api/check`. The same file is the Vercel entrypoint (Vercel detects it with zero config), so local and deployed behave the same.

- `GET /api/check` lists the saved fixtures.
- `POST /api/check` with `{"fixture": "<name>"}` or `{"url": "https://..."}` returns the 9 answers. Each PASS or FAIL has a quote from the page. A line with no quote is UNSURE.
- URLs must be public http(s) hosts. Localhost, private IP ranges and URLs with credentials are refused before any fetch.
- With no `OPENROUTER_API_KEY` the demo uses the fake judge, and the page shows a yellow "Fake judge" banner on every result.

## Bench

`npm run bench` runs both strategies over the 5 fixtures and writes `results/bench-<date>.json` plus a markdown table: per-line prompt and completion tokens, judge latency, and whether the two strategies gave the same verdict. Add `--fake` to force the fake judge.

First run, Mon Dec 14, 2026 (`results/bench-2026-12-14.md`), fake judge, because no OpenRouter key is set up for this project yet:

| Strategy | Judge calls | Prompt tokens (estimated) | Completion tokens (estimated) |
| --- | ---: | ---: | ---: |
| full-page | 45 | 283,881 | 896 |
| evidence | 44 | 16,215 | 879 |

These are estimates of prompt size (characters divided by 4), not provider-reported tokens. They show that sending the whole page costs about 17 times more prompt text than sending candidate spans. They do not show answer quality: the fake judge is a keyword matcher, so the 45 of 45 verdict agreement only means both strategies surfaced the same keyword lines. The real comparison needs a live model run and Sentry traces.

## Tests

Vitest runs against five rules pages saved as fixtures (see `test/fixtures/SOURCES.md`). The tests check that every line gets an answer, that every PASS or FAIL quote is really on the page, that invented quotes fail closed, that the expected Sentry spans and token attributes are emitted, that the bench records per-line numbers for both strategies, and that `/api/check` labels the fake judge and refuses private URLs.

## What the traces showed

To be written from real traces after the first runs.

## What it does not claim

- It does not replace reading the rules. It helps a person or a bot find the lines that matter, and it fails closed.
- It does not give legal advice or decide eligibility for anyone.
- The fake judge used in tests is a keyword matcher, not the agent's model.
- The bench numbers in this README are fake-judge estimates of prompt size. No model latency, model token or cost numbers are claimed until they are measured with a live model and Sentry traces.
- The demo does not check every possible rules page format. Pages that load their text with JavaScript may come back mostly UNSURE.

## AI use disclosure

AI use: this project was built with help from an AI coding assistant (Grok Bot), which wrote code and docs under Joe Simo's direction. The work was reviewed and tested before commit. At run time the agent uses a language model (through OpenRouter) to judge each checklist line.

## Credits

Sentry JavaScript SDK (`@sentry/node`), Vercel AI SDK (`ai`), OpenRouter AI SDK provider, Zod, Vitest. Fixture pages belong to their publishers (DEV, Devpost) and are kept only as test inputs.

## License

MIT
