---
title: Tracing a rules-reading agent with Sentry: where its tokens and time really go
published: true
tags: devchallenge, sentrychallenge, ai, observability
---

*This is a submission for the [Sentry Agent Tracing Challenge](https://dev.to/challenges/sentry-2026-12-02)*

## What I Built

Hackathon rules pages can hide eligibility requirements: a video may need to be on YouTube, an entrant may need an ID or card, or a submission may require a live pitch or tax form. People skim these pages, so I built Rulecheck to help surface those requirements.

Rulecheck reads one rules page and answers a fixed nine-line checklist: payment, KYC or ID, face or voice video, live pitch, team matching, extra accounts, API keys, tax forms, and anything else personal. Each answer is PASS, FAIL, or UNSURE. A PASS or FAIL must include a quote copied from the page. If it does not, the answer is downgraded to UNSURE. The overall result is PASS only when all nine lines pass.

### Originality and creativity

I made the model responsible for judging evidence, while the tool order stays fixed in code. I also built two prompt strategies to compare: `full-page` sends the whole extracted page for each checklist line, while `evidence` sends only ranked candidate spans.

This is a solo entry. I am Joe Simo, and I had no teammates.

## Demo

The [deployed Rulecheck demo](https://rulecheck-drab.vercel.app) needs no login. To test it: open the page, pick a saved rules page and press **Check saved page**, or paste a public rules URL and press **Check URL**. Those fresh checks use a labelled fake keyword-matching judge, because free model keys are rate limited (a yellow banner says so). To see the real model, pick an entry under **recorded live-model run** and press **Show recorded run**. It replays the live runs from my bench, with quotes, tokens and latency per line.

The recorded runs let judges inspect results from the live model. The fresh-check flow lets judges try the checklist without needing a model key.

## Code

The [public repository](https://github.com/Joe-Simo/sentry-agent-tracing) is public as of submission and is licensed under MIT.

I used Node, TypeScript, `@sentry/node` 11.27.0, the Vercel AI SDK `ai` 7.1.5, an OpenRouter provider, Zod, and Vitest. The app is deployed on Vercel. The live bench used `nvidia/nemotron-3.5-lightning:free` through the OpenRouter free tier.

The project has 46 passing Vitest tests. TypeScript and ESLint checks are clean.

## How I Traced My Agent with Sentry

### Meaningful use of Sentry Agent Tracing

I load `Sentry.init` first with `--import` and set `tracesSampleRate` to `1.0`. Following Sentry's Node manual instrumentation approach, I added an `invoke_agent Rulecheck` span with the `gen_ai.invoke_agent` operation. Its attributes include `gen_ai.agent.name`, provider, model, and `rulecheck.strategy`.

I also added `execute_tool <name>` spans with the `gen_ai.execute_tool` operation. These record the tool name, description, call arguments, and result. The tools are `fetch_page`, `extract_text`, and `find_evidence`. The last ranks sentence spans for each checklist line.

Sentry's `vercelAIIntegration`, on by default when tracing is enabled, adds its own `invoke_agent` span and a `gen_ai.generate_content` span for model calls. The model span records the model, tokens, and latency. An `http.client` span records the OpenRouter request. That integration means a run shows more than one `invoke_agent` span.

The resulting tree follows this shape:

```text
invoke_agent Rulecheck
├── execute_tool fetch_page (URL input only)
├── execute_tool extract_text
└── for each checklist line
    ├── execute_tool find_evidence
    └── invoke_agent
        └── generate_content <model>
            └── POST openrouter.ai
```

I call `Sentry.setConversationId` for each run so runs group in Conversations. Bench conversations use names in the form `bench-<page>-<strategy>`. The Sentry organization is `rulecheck-joesimo`, and the project is `rulecheck-agent`. I used `bench` for the live bench, `development` for initial smoke calls and failures, and `production` for the deployed demo.

## What the Traces Showed

### How clearly the traces are explained

On Monday, December 14, 2026, I ran both strategies once on each of two pages: the DEV Sentry challenge contest rules and the challenge page. That produced 18 checklist lines per strategy and 35 model calls in total. The evidence strategy made one fewer call because one line had no candidate span.

| Provider-reported measure | Full-page | Evidence |
| --- | ---: | ---: |
| Model calls | 18 | 17 |
| Prompt tokens | 30,367 | 4,809 |
| Completion tokens | 67,783 | 43,840 |
| Total tokens | 98,150 | 48,649 |
| Model time | 728.6 s | 462.1 s |
| Mean time per call | 40.5 s | 27.2 s |

Evidence selection reduced prompt tokens by 84.2%, completion tokens by 35.3%, total tokens by 50.4%, and model time by 36.6%. It was the biggest measured saving in this comparison. The runs used the free tier, so the cost was $0. I do not claim a dollar saving.

The strategies gave the same verdict on 13 of 18 lines. The AI assistant that helped me build this wrote the gold labels after reading the pages and before the live run. Eight lines had firm labels, five on one page and three on the other. I did not score the other ten ambiguous lines. Full-page got five of the eight firm lines correct, and evidence got six. That one-line gap is noise in this small bench, so I do not claim an accuracy advantage.

The fail-closed check also mattered: one full-page answer lacked a quote and was downgraded with `missing_quote`. The evidence runs had no such downgrades.

The trace data showed a limit to the prompt saving. Evidence runs used 43,840 completion tokens against 4,809 prompt tokens, or 9.1 times as many. The model is a reasoning model, and most of the spend was thinking.

I tried OpenRouter reasoning effort `low` on the evidence run for the contest rules page. Across eight calls, it used 20,734 completion tokens versus 19,351 at the default setting, up 7.1%. Model time was 253.5 seconds versus 212.2 seconds, up 19.4%. Both got four of five firm lines correct. With one run each, this is noise, but I found no saving and documented that result.

Three of six free models I smoke-tested failed all three attempts with “temporarily rate-limited upstream”: `google/gemma-4-31b-it:free`, `z-ai/glm-5.3:free`, and `google/gemma-4-26b-a4b-it:free`. Their errored model spans are in the development environment. My first agent version would have thrown and lost the whole run. I changed failed model calls to produce an UNSURE line with `downgraded=model_error` and added a test.

For a delivery check, `npm run trace-check` prints the HTTP status Sentry's ingest returned for each span envelope. In the fake-judge run every envelope was answered with 200. In a live-model run (1 model call) both envelopes were answered with 200. I did not read the traces back through the Sentry API. The screenshots below come from the Sentry UI.

## Traces and Screenshots

All screenshots are from the Sentry UI for project `rulecheck-agent`, taken on Dec 14, 2026.

![Explore, Agents, Traces tab: list of invoke_agent Rulecheck traces, environment bench](https://raw.githubusercontent.com/Joe-Simo/sentry-agent-tracing/main/docs/screenshots/01-traces-list-bench.png)

*1. Explore, Agents, Traces tab. The project filter is `rulecheck-agent`, the environment selector reads "bench", and the range is 24H. It shows 63 agent runs, 112 tool calls and an estimated cost of $0. The visible rows are Rulecheck traces with root durations from 6.36 s to 4.22 min, LLM call and tool call counts, total tokens (0 to 22K) and total cost of $0. The first row shows 4 errors.*

![Waterfall scrolled to the evidence run of the contest rules page, 3.54 min](https://raw.githubusercontent.com/Joe-Simo/sentry-agent-tracing/main/docs/screenshots/02-trace-waterfall-evidence.png)

*2. Waterfall of trace `60d819327d32` (131 spans; the header shows the whole trace's root duration of 5.86 min), scrolled to a later `invoke_agent Rulecheck` root that lasts 3.54 min. Under it are `execute_tool extract_text` and, before each model call, an `execute_tool find_evidence` span (0.80 ms, 0.54 ms, 0.56 ms, 1.47 ms). Each model call is a nested `invoke_agent` holding a `generate_content nvidia/nemotron-3.5-lightning:free` span and a `POST https://openrouter.ai` span. The first four model calls take 20.85 s, 21.72 s, 13.89 s and 7.19 s. The bench file (`results/bench-live-2026-12-14.json`) records the evidence run on the contest rules page at 212 s (3.54 min) with per-call latencies of 21, 22, 14 and 7 s, so this root is that evidence run.*

![Waterfall of the full-page run of the contest rules page, 5.86 min](https://raw.githubusercontent.com/Joe-Simo/sentry-agent-tracing/main/docs/screenshots/02b-trace-waterfall-full-page.png)

*2b. The same trace, scrolled to the top, showing the first `invoke_agent Rulecheck` root, which lasts 5.86 min. Each judged line is a nested `invoke_agent` span holding a `generate_content nvidia/nemotron-3.5-lightning:free` span and a `POST https://openrouter.ai` span, and no `find_evidence` span appears between them. The nine model calls take 12.87 s, 1.09 m, 25.08 s, 1.01 m, 29.50 s, 32.22 s, 35.16 s, 13.83 s and 1.28 m. The bench file records the full-page run on the contest rules page at 352 s (5.86 min) with per-call latencies of 13, 66, 25, 60, 30, 32, 35, 14 and 77 s, so this root is that full-page run. Compared with screenshot 2, the full-page root is longer (5.86 min against 3.54 min).*

![Details of a generate_content span: model, tokens, input](https://raw.githubusercontent.com/Joe-Simo/sentry-agent-tracing/main/docs/screenshots/03-generate-content-nemotron-tokens.png)

*3. The same trace with the second `generate_content` span open (1.09 m, slower than average). The panel shows the model `nvidia/nemotron-3.5-lightning:free`, "Tokens 1.2K in + 6.2K out = 7.5K total", and the system and user input. Sentry rounds the token counts here. The bench file (`results/bench-live-2026-12-14.json`) has the exact provider-reported counts: for line 2 of the full-page run on the contest rules page, 1,212 input and 6,290 output tokens.*

![execute_tool find_evidence span, Input tab](https://raw.githubusercontent.com/Joe-Simo/sentry-agent-tracing/main/docs/screenshots/04a-find-evidence-input.png)

*4a. An `execute_tool find_evidence` span (0.80 ms) with the Input tab open: `{"key": "payment", "line": 1}`. The panel also shows agent name Rulecheck, tool name `find_evidence` and a result size of 9 B.*

![execute_tool find_evidence span, Output tab](https://raw.githubusercontent.com/Joe-Simo/sentry-agent-tracing/main/docs/screenshots/04b-find-evidence-output.png)

*4b. The same span with the Output tab open: an array of 3 items, `[9, 10, 33]`, the indexes of the page spans it picked for line 1.*

![Explore, Agents, LLM Calls tab, environment bench](https://raw.githubusercontent.com/Joe-Simo/sentry-agent-tracing/main/docs/screenshots/05-llm-calls-bench.png)

*5. Explore, Agents, LLM Calls tab, filtered to `environment: is bench`. The rows list model calls with the model names `nvidia/nemotron-3.5-lightning:free` and `fake-judge-v1`, and the output messages of some calls. The `gen_ai.usage.total_tokens` column shows "(no value)" on every visible row, so this view does not show token counts. The token numbers in this post come from the bench file.*

![Errored generate_content span for google/gemma-4-26b-a4b-it:free](https://raw.githubusercontent.com/Joe-Simo/sentry-agent-tracing/main/docs/screenshots/06-errored-gemma-rate-limited.png)

*6. A trace in the `development` environment with a failed `generate_content` span for `google/gemma-4-26b-a4b-it:free` (153.80 ms). The panel shows the error `AI_APICallError`: "google/gemma-4-26b-a4b-it:free is temporarily rate-limited upstream". The trace has 7 spans.*

## Bonus

Conversations group each run using its conversation ID, including the named bench conversations. The development traces show the three rate-limited models that exposed the need to handle failed calls. The token measurements also show where the run spent work: completion tokens were 9.1 times prompt tokens in the evidence runs, and the `low` reasoning-effort setting did not show a saving.

![Explore, Agents, Conversations tab, environment bench](https://raw.githubusercontent.com/Joe-Simo/sentry-agent-tracing/main/docs/screenshots/07-conversations-evidence-vs-full-page.png)

*7. Explore, Agents, Conversations tab, filtered to `environment: is bench`. Each conversation is one checklist line of one run, tagged with its conversation ID. Visible IDs include `bench-dev-sentry-challenge.html-evidence`, `bench-dev-sentry-rules.html-evidence`, `bench-dev-sentry-challenge.html-full-page`, `bench-dev-sentry-rules.html-full-page` and `reasoning-low`. The first row shows 4 errors.*

## What this does not claim

Rulecheck is not legal advice and does not replace reading the rules. The bench covers one model, two pages, one run per strategy, and 35 calls. It does not establish results for other models or pages, or accuracy beyond the eight hand-labelled firm lines. I claim no dollar cost saving.

The deployed demo uses a labelled fake keyword-matching judge for fresh checks. The real-model numbers come from recorded bench runs. Pages that load text with JavaScript may return mostly UNSURE. I did not read traces back through the Sentry API.

## AI use disclosure

I built Rulecheck with help from an AI coding assistant, Grok Bot, which wrote code and documentation under my direction. I reviewed and tested the work before commit. At run time, the agent calls `nvidia/nemotron-3.5-lightning:free` through OpenRouter. The hand labels were written by the assistant after reading the pages and before the live run.

This post was drafted with AI help and checked against the saved result files: `results/bench-live-2026-12-14.md`, `results/reasoning-low-2026-12-14.json`, and `results/trace-evidence-2026-12-14.md`.
