# Screenshots to capture from Sentry (org rulecheck-joesimo, project rulecheck-agent)

Sign in at https://rulecheck-joesimo.sentry.io/ . Navigation is Explore > Agents (tabs: Conversations, Traces, LLM Calls). The URL paths below are my best guesses from the docs; if one 404s, use the left nav. Set the time range to the last 24 hours (Dec 14, 2026). Crop out account names and emails. Do not show the DSN or any key.

| # | Placeholder in post | View and URL | Filter | What must be visible |
| --- | --- | --- | --- | --- |
| 1 | SCREENSHOT_1_URL | Explore > Agents > Traces. https://rulecheck-joesimo.sentry.io/explore/agents/ | environment:bench | List of `invoke_agent Rulecheck` traces with duration and token columns |
| 2 | SCREENSHOT_2_URL | Open one trace from #1 (a bench-dev-sentry-rules.html-evidence run). https://rulecheck-joesimo.sentry.io/explore/traces/ then open the trace; use the AI Spans view | environment:bench | Waterfall: invoke_agent Rulecheck, execute_tool fetch/extract/find_evidence, per-line invoke_agent and generate_content spans, durations |
| 3 | SCREENSHOT_3_URL | Click a `generate_content nvidia/nemotron-3.5-lightning:free` span in that trace | none | Model name, input tokens, output tokens, duration (the big output token count is the story) |
| 4 | SCREENSHOT_4_URL | Click an `execute_tool find_evidence` span in the same trace | none | gen_ai.tool.name, call arguments, call result, rulecheck.candidates |
| 5 | SCREENSHOT_5_URL | Explore > Agents > LLM Calls. https://rulecheck-joesimo.sentry.io/explore/agents/ (LLM Calls tab) | environment:bench | Token usage and duration for the nemotron model across the 35 bench calls |
| 6 | SCREENSHOT_6_URL | Explore > Agents > Traces, then filter to failed or errored spans. Same base URL | environment:development, span status error | A generate_content span that failed with "temporarily rate-limited upstream" (gemma-4-31b, glm-5.3 or gemma-4-26b) |

Optional extras (Bonus section): Explore > Agents > Conversations with conversation ids named bench-dev-sentry-rules.html-evidence and bench-dev-sentry-rules.html-full-page, to show the grouped runs side by side; and a second waterfall of the full-page run for comparison with #2.

Environments in the project: `bench` (Dec 14 live bench, 35 calls, reasoning-effort run, trace-check), `development` (first smoke calls, including the rate-limited failures), `production` (the deployed demo on Vercel).

After capturing, upload the images in the DEV editor and replace SCREENSHOT_1_URL to SCREENSHOT_6_URL in post/devpost.md with the image URLs.
