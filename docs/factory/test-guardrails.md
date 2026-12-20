# Test guardrails

Test the money maths and the security boundaries, not everything (see the coding philosophy in development.md).

## Always
- Every AC gets at least one test. A UI-only AC (layout, tabs, how a badge looks) is proved by the render check stated in the PR brief instead; no layout tests.
- Every bug fix gets a regression test that fails without the fix. If the bug only shows outside the local suite (on the emulator or real AWS), say so under **Watch** and how it was checked.
- Money and time maths: unit tests with explicit units, edge dates (weekends, holidays, daylight saving) and a no-look-ahead check.
- Security boundaries: a test that one user cannot read or write another's data; that public routes expose no private fields.
- UI work: render it (dev server, mocks where there is no backend) and look; state what was seen in the PR brief.

## How
- Backend: `make test` against DynamoDB Local (own `pytest-app-*` tables). Frontend: Vitest. Both via `make test`; `make lint` for types and style.
- Never weaken, skip or delete a test to get green. If a test is wrong, say why in the PR; if it can't pass, stop (see factory.md).
- No tests that hit real AWS or paid APIs.

## Done means
`make lint` and `make test` green, ACs ticked, spec and docs updated in the same commit, PR opened with the reviewer brief, the pre-push gate green (CI runs on `main` after the merge).
