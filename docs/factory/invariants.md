# Invariants

Never break these, whatever the task says. If a task seems to need it, stop and ask. Sources: CLAUDE.md, code-review.md, the TC entries.

## Safety and privacy
- No private data in git: `context/`, `data/`, `.env*`, `.secrets/`, account numbers, real personal or financial data, tokens, people's names, company or product names. Test and mock data is made up.
- Every private read and write is scoped to the caller's user id. Public and per-user data live in separate tables.
- The tool is decision support only: **no trade execution**, ever.
- The factory never deploys, never writes to prod AWS, and never merges.

## Cost
- No paid service or recurring cost without an accepted TC entry (G4). Nothing always-on, no NAT gateway, no Secrets Manager, no customer KMS key.

## Naming and config
- Resource names derive from `APP_ID` and `APP_ENV`, suffixed `-dev` or `-prod`. Deployment details live in `.env.*`, not in code or docs.

## Money and time maths
- Units are explicit (currency, percent or fraction). Dates and time zones are explicit.
- No look-ahead bias in backtests or predictions: a calculation uses only data available at its time.

## Code
- Business logic lives in the service layer, not in routers, MCP tools or the frontend. The frontend may do display arithmetic on a table (sums, totals, sorting).
- Spec and code change together; an AC is ticked only by the PR that builds it. IDs are never renumbered.
