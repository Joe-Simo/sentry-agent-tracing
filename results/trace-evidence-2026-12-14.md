# Trace delivery evidence, Mon Dec 14, 2026

What this shows: the Sentry SDK (`@sentry/node` 11.27.0) sent span envelopes for the agent, and Sentry's ingest answered HTTP 200 to each one I recorded. What it does not show: the traces as rendered in the Sentry UI. Nothing was read back from the Sentry API (no auth token was minted). Screenshots come from the UI.

## Fake-judge run (npm run trace-check -- --fake, environment bench)

```json
{ "judge": "fake/fake-judge-v1", "modelCalls": 4, "envelopes": [ { "status": 200, "items": ["span"] } ] }
```

## Live-model run (npm run trace-check, nvidia/nemotron-3.5-lightning:free, environment bench)

The last three envelopes printed were each `{ "status": 200, "items": ["span"] }`. The top of that output was cut off by a terminal tail, so earlier envelopes are not recorded here.

## SDK debug log of a live 2-call run (SENTRY_DEBUG=1), span ops finished

```
gen_ai.execute_tool   execute_tool extract_text
gen_ai.execute_tool   execute_tool find_evidence   (x several)
http.client           POST openrouter.ai
gen_ai.generate_content generate_content nvidia/nemotron-3.5-lightning:free
gen_ai.invoke_agent   invoke_agent                (added by the AI SDK integration)
gen_ai.invoke_agent   invoke_agent Rulecheck      (root, ours)
Sending span envelope for trace d2ed2bbb030b4c42993dcf26b0fd3487 with 2 spans
Sending span envelope for trace d2ed2bbb030b4c42993dcf26b0fd3487 with 6 spans
Sending span envelope for trace d2ed2bbb030b4c42993dcf26b0fd3487 with 9 spans
```

## Environments in Sentry

- `bench`: the live bench (35 calls), the reasoning-effort run (8 calls), trace-check and debug runs, all Dec 14.
- `development`: the first smoke calls to other free models, including the rate-limited failures.
- `production`: the deployed demo on Vercel (SENTRY_DSN set as a Vercel env var).
