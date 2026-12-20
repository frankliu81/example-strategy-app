# Code Review Checklist

Used by Claude (and me) when reviewing a PR. Findings are ranked: **blocker**, **should fix**, **nit**.

## Always check

- [ ] **No private data committed:** `context/`, `data/`, `.env*`, `.secrets/`, account numbers, real personal or financial data, tokens. `scripts/privacy-check.sh` passed (see [development.md](development.md#privacy-check-before-every-push)).
- [ ] **No new recurring cost** (paid service, always-on resource, NAT gateway, Secrets Manager, customer KMS key, on-demand DynamoDB left on) without a TC record.
- [ ] **User separation:** every private read/write is scoped to the caller's user id.
- [ ] **No hard-coded names:** resources derive from `APP_ID`.
- [ ] Matches the feature's acceptance criteria; each criterion has a test.
- [ ] Checks green: the author's pre-push gate (lint, types, tests); full CI runs on `main` after the merge, and PRs get the privacy check only.
- [ ] Conventions followed (backend.md / frontend.md); business logic not in routers or MCP tools.
- [ ] Docs updated in the same PR (feature requirements status, architecture if changed, TC if a decision changed).
- [ ] Simplicity (G3) and [coding philosophy](development.md#coding-philosophy): diff size proportional to the problem; no unrequested complexity, speculative abstractions or over-testing.
- [ ] Financial maths: units (USD/CAD, %, fractions) explicit; dates/time zones explicit (market time = US/Eastern); no look-ahead bias in backtests.
- [ ] External data: errors and rate limits handled; cached where possible.
- [ ] No trade execution.
