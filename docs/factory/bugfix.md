# Bug-fix loop

The software factory's loop ([factory.md](factory.md)), tuned for a bug: the owner reports what went wrong (a pasted chat reply, a screenshot, a number that is off), Claude finds the cause, fixes it in the right layer, proves it on prod and logs what it learned. One bug, one PR, one commit.

**Default: run it start to finish.** When the owner reports a bug, Claude runs the whole loop below without asking at each step: fix, PR, deploy the branch to dev and verify, merge, deploy prod from merged `main` and verify again, then report. Claude pauses at the PR and waits only when the owner says to let them review first, or when the bug needs a design choice or touches the database schema, auth or money maths.

## The loop

1. **Intake.** Take the report as evidence, not as the diagnosis: copy the exact words (the tool's error, the client's reply, the screen), what the owner did and in which client (web, Claude Code, Cowork, Gemini). Their theory is a hypothesis to test. Ask a question only if the report can't be reproduced or checked without it.
2. **Evidence before code.** Gather, in this order, until something explains it:
   - [attempts.md](attempts.md) and `git log -S` / `git blame` for the area: has this been fixed or tried before?
   - What the client actually sees: for a tool, its **published schema** and instructions (`tools/list`), not only the server code. Clients validate and cache these.
   - The server's side: the request in the logs (CloudWatch, `[APP_ID]-[env]-api`), the stored data, the same input through the real code path.
   - The layers in between: contract (schema, instructions), server validation, data, the client's cache (reconnect needed?).
3. **Name the layer.** State the cause in one sentence and which layer owns it (contract, validation, data, client cache, UI). Fix there, not where the error shows up. If two fixes in a row haven't worked, stop and log it ([factory.md](factory.md) stop conditions).
4. **Red first.** Write the test that reproduces the bug at the layer that owns it and **prove it fails on the old code** (stash the fix, run, restore). Money maths and security boundaries always get one; a cosmetic bug may skip it. Tests follow [test-guardrails.md](test-guardrails.md).
5. **Smallest fix.** Branch `fix/…` off fresh `main`. No refactors, no new features. If the fix needs a design choice (new field, API shape, security boundary), stop and ask. Tick or add the acceptance criterion (`- [x] ACn. … (#PR)`, never renumber) and update the doc that states the rule (broker rules in `docs/modules/portfolio/brokers/`).
6. **Gate and ship.** Local checks (lint, types, tests), the privacy check run alone, push, PR with the Reviewer brief naming the **cause** and how to verify. Never put real ids, numbers or names in the repo: reproduce with made-up ones.
7. **Release.** PR, deploy the branch to **dev**, test and verify there, merge, deploy **prod from merged `main`**, verify again, with the same health checks each time (an unauthenticated API call is refused, the site loads). Never deploy a branch to prod. The owner doesn't need to ask for each deploy; see the default above.
8. **Prove it where it broke.** Re-run the original action in the real client on prod (Chrome for web and Gemini; Claude Code or Cowork for the local server). Tests passing is not the same as fixed. A client that caches tool lists (Gemini) needs a reconnect after a tool, schema or instructions change: say so ("Reconnect needed: [client] because…"); when none is needed, say nothing.
9. **Log it.** Append to [attempts.md](attempts.md): the symptom, the cause and layer, what was tried, the guard added. If the cause was a kind of mistake that can recur (a client-visible contract that drifts from server rules), add one line to [invariants.md](invariants.md) or the module's gotchas instead of relying on memory.

## Rules of thumb

- **The user-visible contract is part of the code.** Anything a client reads (tool schemas, instructions, API docs) can break a flow the server tests never see. Test what is published.
- **Reproduce through the real path** (the tool call, the HTTP request), not by calling an inner function.
- **Severity decides order.** Wrong money or a leak of one user's data beats a wrong label beats a cosmetic glitch. A leak or a wrong balance is fixed first, even if another task is open.
- **Small and fast.** A fix is minutes to an hour of work. If it grows past ~200 changed lines, it's a design task: stop and write a plan.
- **Fold, don't pile on.** A quick related fix goes into the open PR (noted in its description); an unrelated one gets its own.
- **Same limits as the factory:** bounded runs, one review, merge and deploy only as this loop does, never anything else unless the owner asks in the chat.

## Worked example

A chat reported that a tool call was refused for an account id with a trailing type suffix (`12ABCD3/H`), and the owner guessed the suffix wasn't handled. Evidence: the server already dropped the suffix; the tool's published schema still said the field must be exactly four letters or digits, so the chat client refused the whole id before the server saw it. Layer: contract. Red test: the published schema has no pattern (fails on the old code). Fix: the field is a plain string in the schema and the four-character check lives in a validator.
