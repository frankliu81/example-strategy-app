# Test guardrails

Test the money maths and the security boundaries, not everything (see the coding philosophy in development.md).

## The pyramid

Most tests at the bottom, few at the top; each layer catches what the one below misses.

| Layer | What it proves | Where |
|---|---|---|
| Unit | Pure logic: money and time maths, rules, view functions | pytest, Vitest |
| Service | A route or service with its real store: user scoping, stored shapes, errors | pytest against DynamoDB Local (`make test`) |
| Contract | A seam both sides rely on keeps its shape and meaning: frontend to API, MCP tools to API | pytest at the seam (not built yet); today only the generated API client check in CI |
| End to end | A user journey through the deployed app | Playwright against a dev environment (not built yet) |

Checking an AC in the running app before a PR sits beside the pyramid: a look, not a test that stays in the repo.

## Always
- Every AC gets at least one test. A UI-only AC (layout, tabs, how a badge looks) is proved by the render check stated in the PR brief instead; no layout tests.
- Every bug fix gets a regression test that fails without the fix. If the bug only shows outside the local suite (on the emulator or real AWS), say so under **Watch** and how it was checked.
- Money and time maths: unit tests with explicit units, edge dates (weekends, holidays, daylight saving) and a no-look-ahead check.
- Security boundaries: a test that one user cannot read or write another's data; that public routes expose no private fields.
- UI work: render it (dev server, mocks where there is no backend) and look; state what was seen in the PR brief.

## How
- Backend: `make test` against DynamoDB Local (own `pytest-app-*` tables). Frontend: Vitest. Both via `make test`, or `make test-changed` for only what a change can break; `make lint` for types and style.
- Never weaken, skip or delete a test to get green. If a test is wrong, say why in the PR; if it can't pass, stop (see factory.md).
- **Tests run offline:** no test reaches the internet, free sources included. Give each source a fake; `conftest.py` refuses any connection but localhost, so a test that tries fails at once. Code that swallows errors can hide this: if a result is unexpectedly empty, look for a blocked fetch.
- **Start from empty tables:** the `pytest-app-*` tables are recreated at the start of each run. A test sets up the rows it needs and never relies on rows another test or an earlier run left behind. A job that loops over every user gets stubbed users or a stub step, not the whole table.

## Done means
`make lint` and `make test-changed` green, ACs ticked, spec and docs updated in the same commit, PR opened with the reviewer brief, the pre-push gate green (CI runs on `main` after the merge).
