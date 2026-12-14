# Rulecheck

An agent that reads one hackathon's official rules page and answers a 9-line eligibility checklist. Every answer is PASS, FAIL or UNSURE, and every PASS or FAIL carries a quote copied from the page. If the page does not settle a line, the answer is UNSURE. The agent is traced with Sentry Agent Tracing: every tool call, model call and token count lands in Sentry.

Built for the DEV Sentry Agent Tracing Challenge (Dec 9 to Dec 27, 2026).

Live demo: https://rulecheck-drab.vercel.app (no login). Pick one of the 5 saved rules pages or paste a rules URL.

Sentry project: `rulecheck-agent` (Node.js) in org `rulecheck-joesimo`. Tracing is sent with `@sentry/node` v11 and no extra wiring beyond `Sentry.init({ tracesSampleRate: 1.0 })`, plus manual `gen_ai.invoke_agent` and `gen_ai.execute_tool` spans around the agent and its three tools.

## How it works

```
invoke_agent Rulecheck            gen_ai.invoke_agent   (manual, ours)
  execute_tool fetch_page         gen_ai.execute_tool   (manual, URL input only)
  execute_tool extract_text       gen_ai.execute_tool   (manual)
  for each of the 9 lines:
    execute_tool find_evidence    gen_ai.execute_tool   (manual)
    invoke_agent                  gen_ai.invoke_agent   (added by Sentry's vercelAIIntegration)
      generate_content <model>    gen_ai.generate_content (added by vercelAIIntegration, tokens and latency)
        POST openrouter.ai        http.client
```

1. `fetch_page` downloads the rules page.
2. `extract_text` strips the HTML and splits the text into sentence spans.
3. `find_evidence` ranks the spans that bear on one checklist line.
4. The judge model gets the line plus its candidate spans and replies with JSON: verdict, quote, reason.
5. Fail-closed checks: an unparseable reply, a missing quote, or a quote that is not on the page turns the answer into UNSURE. The overall verdict is PASS only when all 9 lines pass.

The tool order is fixed in code; the model only judges. Spans follow the documented manual instrumentation for Node.js (https://docs.sentry.io/platforms/javascript/guides/node/ai-agent-monitoring/manual-instrumentation/). With a real model the AI SDK call is traced by Sentry's `vercelAIIntegration`, which is on by default when tracing is enabled (https://docs.sentry.io/platforms/javascript/guides/node/configuration/integrations/vercelai/), so the app does not add a second chat span for it. Only the offline fake judge gets a manual `gen_ai.chat` span, so tests can check the token attributes.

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

Environment (see `.env.example`): `SENTRY_DSN` is optional, and without it nothing is sent. `OPENROUTER_API_KEY` plus `RULECHECK_MODEL` switch from the fake judge to a real model through OpenRouter. `RULECHECK_REASONING` optionally sets the OpenRouter reasoning effort. `SENTRY_DEBUG=1` prints the SDK's span and envelope logs. `npm run trace-check` runs the agent once and prints what Sentry's ingest answered for each envelope (200 means accepted).

`--fake` uses a deterministic keyword matcher in place of the model. It exists so tests run offline. It is not a judge and its answers are not the agent's answers.

## Bench (live model, measured)

Run on Mon Dec 14, 2026 with `npm run bench -- --fixtures=dev-sentry-rules.html,dev-sentry-challenge.html --tag=live`. Full output: `results/bench-live-2026-12-14.md` and `.json`.

- Model: `nvidia/nemotron-3.5-lightning:free` through OpenRouter, free tier, $0 balance. Token counts are provider-reported. Cost is $0 and no dollar figure is claimed.
- Sample: 2 rules pages, 9 checklist lines each, both prompt strategies, 1 run each. That is 35 model calls in total (one line on one page had no candidate span, so no call). OpenRouter's free tier allows 50 model requests a day, which is why the sample is small.
- Accuracy is scored against hand labels in `src/gold.ts`, written by the AI assistant from reading each page before the live run,, on the 8 lines where a careful reader would not disagree (5 on the contest rules page, 3 on the challenge page). The other 10 lines are ambiguous and are not scored.

| Strategy | Model calls | Prompt tokens | Completion tokens | Total tokens | Model time | Mean per call | Correct on 8 firm lines | Lines downgraded by fail-closed checks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| full-page | 18 | 30,367 | 67,783 | 98,150 | 728.6 s | 40.5 s | 5 of 8 | 1 |
| evidence | 17 | 4,809 | 43,840 | 48,649 | 462.1 s | 27.2 s | 6 of 8 | 0 |

Evidence versus full-page: prompt tokens down 84.2%, completion tokens down 35.3%, total tokens down 50.4%, model time down 36.6%. The two strategies gave the same verdict on 13 of 18 lines. The one-line accuracy gap (6 of 8 versus 5 of 8) is inside the noise of this sample, so no accuracy advantage is claimed.

The surprise is where the tokens go. This is a reasoning model, and in the evidence runs it produced 9.1 times as many completion tokens as it was given in the prompt (43,840 versus 4,809). Cutting the prompt helped, but most of the spend is the model thinking.

Attempted fix: `RULECHECK_REASONING=low` (OpenRouter reasoning effort) on the evidence run of the contest rules page, 8 calls. It did not help on this model: completion tokens 20,734 versus 19,351 at the default (+7.1%), model time 253.5 s versus 212.2 s (+19.4%), correct on firm lines 4 of 5 in both. One run each, so treat the difference as noise; the point is that there was no saving. Saved in `results/reasoning-low-2026-12-14.json`.

The first bench, `results/bench-2026-12-14.md`, used the fake judge. Its token figures are character-count estimates and say nothing about a model. They are kept only as the offline test baseline.

## Web demo

`src/server.ts` serves `public/index.html` and `/api/check`. The same file is the Vercel entrypoint (Vercel detects it with zero config), so local and deployed behave the same.

- `GET /api/check` lists the saved fixtures.
- `POST /api/check` with `{"fixture": "<name>"}` or `{"url": "https://..."}` returns the 9 answers. Each PASS or FAIL has a quote from the page. A line with no quote is UNSURE.
- URLs must be public http(s) hosts. Localhost, private IP ranges and URLs with credentials are refused before any fetch.
- The deployed demo has no model key, so checks on saved pages and pasted URLs use the fake judge and the page says so in a yellow banner. The traces it sends to Sentry (environment `production`) are real tool spans, with fake-judge model spans.
- `GET /api/recorded` and the "recorded live-model run" picker replay the 4 live runs above (2 pages, 2 strategies), including quotes, tokens and latency per line. They are recordings, not live calls, and the page says so.

## Tests

Vitest runs against five rules pages saved as fixtures (see `test/fixtures/SOURCES.md`). The tests check that every line gets an answer, that every PASS or FAIL quote is really on the page, that invented quotes fail closed, that the expected Sentry spans and token attributes are emitted, that the bench records per-line numbers for both strategies, and that `/api/check` labels the fake judge and refuses private URLs.

## What the traces showed

- **Spans arrive.** `npm run trace-check` prints the HTTP status Sentry's ingest returned for each span envelope the SDK sent. With the fake judge, every envelope answered 200. With the live model (1 model call), both envelopes answered 200 (`results/trace-check-live-2026-12-14.json`). See also `results/trace-evidence-2026-12-14.md`. I have not read the traces back through the Sentry API; the screenshots in the DEV post come from the Sentry UI.
- **Span shape.** The live-model run produced `gen_ai.invoke_agent` (ours) wrapping `gen_ai.execute_tool` spans, and, per judged line, an `invoke_agent` and a `gen_ai.generate_content` span added by Sentry's Vercel AI integration, with an `http.client` span for the OpenRouter request.
- **Completion tokens dominate, not prompt tokens.** See the bench above: completion (reasoning) tokens were 9.1 times the prompt tokens in the evidence runs.
- **Broken model calls.** Three of the six free models I smoke-tested first (`google/gemma-4-31b-it:free`, `z-ai/glm-5.3:free`, `google/gemma-4-26b-a4b-it:free`) failed all 3 attempts with "temporarily rate-limited upstream". Those errors were traced. The first version of the agent would have thrown and lost the whole run, so a failed model call now becomes an UNSURE line with `downgraded: model_error` (test: `test/model-error.test.ts`).
- **Fail-closed catches.** In the full-page run on the challenge page, one answer came back without a quote and was downgraded to UNSURE (`missing_quote`).
- **A trace quirk.** The AI SDK integration adds its own `invoke_agent` span inside ours, so one agent run shows more than one `invoke_agent` span.

## Screenshots

Sentry UI screenshots are in `docs/screenshots/`. They are also used in `post/devpost.md`, which describes what each one shows.

| File | View |
| --- | --- |
| [01-traces-list-bench.png](docs/screenshots/01-traces-list-bench.png) | Explore, Agents, Traces tab, environment selector "bench", 24H, 63 agent runs |
| [02-trace-waterfall-evidence.png](docs/screenshots/02-trace-waterfall-evidence.png) | Waterfall scrolled to the evidence run of the contest rules page (root 3.54 min, with `find_evidence` spans) |
| [02b-trace-waterfall-full-page.png](docs/screenshots/02b-trace-waterfall-full-page.png) | The same trace scrolled to the full-page run of the contest rules page (root 5.86 min, no `find_evidence` spans) |
| [03-generate-content-nemotron-tokens.png](docs/screenshots/03-generate-content-nemotron-tokens.png) | A `generate_content` span with model and rounded token counts |
| [04a-find-evidence-input.png](docs/screenshots/04a-find-evidence-input.png) | A `find_evidence` tool span, Input tab |
| [04b-find-evidence-output.png](docs/screenshots/04b-find-evidence-output.png) | The same tool span, Output tab |
| [05-llm-calls-bench.png](docs/screenshots/05-llm-calls-bench.png) | Explore, Agents, LLM Calls tab, environment bench |
| [06-errored-gemma-rate-limited.png](docs/screenshots/06-errored-gemma-rate-limited.png) | A rate-limited `generate_content` span, environment development |
| [07-conversations-evidence-vs-full-page.png](docs/screenshots/07-conversations-evidence-vs-full-page.png) | Explore, Agents, Conversations tab, environment bench |

## What it does not claim

- It does not replace reading the rules. It helps a person or a bot find the lines that matter, and it fails closed.
- It does not give legal advice or decide eligibility for anyone.
- The fake judge used in tests is a keyword matcher, not the agent's model.
- The bench is small: one model, 2 pages, 1 run per strategy, 35 model calls. No claim is made about other models, other pages, or accuracy beyond the 8 firm lines labelled by hand.
- No dollar cost is claimed. The model was on OpenRouter's free tier.
- Sentry's own dashboards (cost, model comparison) are not reproduced here; the post uses screenshots from the Sentry UI.
- The demo does not check every possible rules page format. Pages that load their text with JavaScript may come back mostly UNSURE.

## AI use disclosure

AI use: this project was built with help from an AI coding assistant (Grok Bot), which wrote code and docs under Joe Simo's direction. The work was reviewed and tested before commit. At run time the agent uses a language model (`nvidia/nemotron-3.5-lightning:free` through OpenRouter) to judge each checklist line. The hand labels in `src/gold.ts` were written by the assistant after reading each page, before the live run.

## Credits

Sentry JavaScript SDK (`@sentry/node`), Vercel AI SDK (`ai`), OpenRouter AI SDK provider, Zod, Vitest. Fixture pages belong to their publishers (DEV, Devpost) and are kept only as test inputs.

## License

MIT
