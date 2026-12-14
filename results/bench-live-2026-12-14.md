# Rulecheck bench, 2026-12-14T15:13:16.696Z

Judge: openrouter/nvidia/nemotron-3.5-lightning:free

> Live model through OpenRouter. Token counts are provider-reported.

## Per fixture and strategy

| Fixture | Strategy | Model calls | Prompt tokens | Completion tokens | Judge latency ms | Wall ms | PASS/FAIL/UNSURE | Overall |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- | --- |
| dev-sentry-rules.html | full-page | 9 | 11012 | 32326 | 351614.94 | 351627.54 | 3/0/6 | UNSURE |
| dev-sentry-rules.html | evidence | 8 | 2204 | 19351 | 212213.93 | 212231.04 | 1/0/8 | UNSURE |
| dev-sentry-challenge.html | full-page | 9 | 19355 | 35457 | 376945.49 | 376956.51 | 4/0/5 | UNSURE |
| dev-sentry-challenge.html | evidence | 9 | 2605 | 24489 | 249879.19 | 249899.9 | 2/1/6 | FAIL |

## Totals

| Strategy | Model calls | Prompt tokens | Completion tokens | Judge latency ms | Mean ms per call | Correct on firm gold lines | Lines downgraded by fail-closed checks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| full-page | 18 | 30367 | 67783 | 728560.43 | 40475.58 | 5 of 8 | 1 |
| evidence | 17 | 4809 | 43840 | 462093.12 | 27181.95 | 6 of 8 | 0 |

Evidence prompt tokens as a share of full-page: 15.8%.
Verdict agreement between strategies: 13 of 18 lines (72.2%).

## Per line

| Fixture | Line | Full-page prompt tokens | Evidence prompt tokens | Full-page verdict | Evidence verdict | Agree |
| --- | ---: | ---: | ---: | --- | --- | --- |
| dev-sentry-rules.html | 1 | 1209 | 273 | PASS | PASS | yes |
| dev-sentry-rules.html | 2 | 1212 | 227 | UNSURE | UNSURE | yes |
| dev-sentry-rules.html | 3 | 1237 | 277 | UNSURE | UNSURE | yes |
| dev-sentry-rules.html | 4 | 1222 | 231 | PASS | UNSURE | no |
| dev-sentry-rules.html | 5 | 1204 | 327 | UNSURE | UNSURE | yes |
| dev-sentry-rules.html | 6 | 1274 | 285 | UNSURE | UNSURE | yes |
| dev-sentry-rules.html | 7 | 1212 | 217 | PASS | UNSURE | no |
| dev-sentry-rules.html | 8 | 1224 | 0 (no call) | UNSURE | UNSURE | yes |
| dev-sentry-rules.html | 9 | 1218 | 367 | UNSURE | UNSURE | yes |
| dev-sentry-challenge.html | 1 | 2136 | 300 | PASS | PASS | yes |
| dev-sentry-challenge.html | 2 | 2139 | 264 | UNSURE | UNSURE | yes |
| dev-sentry-challenge.html | 3 | 2164 | 230 | UNSURE | UNSURE | yes |
| dev-sentry-challenge.html | 4 | 2149 | 217 | UNSURE | UNSURE | yes |
| dev-sentry-challenge.html | 5 | 2131 | 343 | PASS | UNSURE | no |
| dev-sentry-challenge.html | 6 | 2201 | 316 | UNSURE | UNSURE | yes |
| dev-sentry-challenge.html | 7 | 2139 | 279 | PASS | UNSURE | no |
| dev-sentry-challenge.html | 8 | 2151 | 276 | PASS | PASS | yes |
| dev-sentry-challenge.html | 9 | 2145 | 380 | UNSURE | FAIL | no |
