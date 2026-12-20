# Software factory

How Claude works the backlog with less hand-holding: pick a ready task, build it, test it, open a PR, repeat, within hard limits. The owner stays the CTO: sets direction, approves designs, reviews and merges. Decision: TC-018.

> **Status:** rules and docs. There is no run script: the owner starts a run in chat with a task cap and an end time.

## Chat or factory run: only the bounds differ

Every rule here applies to both, including shipping: when a task is ready (tests pass, privacy check passes, no conflicts), Claude commits, pushes and opens the PR on its own, and asks first only on a conflict, failing tests or a stop condition. A **factory run** (the owner asks for one, with a task cap and an end time) also picks the next task from the backlog without prompting. Nothing else changes.

## The loop (one task)

1. **Pick** the top `ready` task in [backlog.md](backlog.md). Read its Definition of Done. Read [attempts.md](attempts.md) for the same area first: don't retry what failed.
2. **Branch** off fresh `main` (`feat/…`, `fix/…`), one task per branch.
3. **Build** following [CLAUDE.md](../../CLAUDE.md), backend.md and frontend.md. Update the spec and the code together: design and code never drift. Tick the ACs built.
4. **Test locally against emulators** (below), never real AWS. Run `make lint` and `make test`. Tests follow [test-guardrails.md](test-guardrails.md).
5. **Review once:** a self-review against [code-review.md](../development/code-review.md), or for hard work a review on the larger model instead of it (not both). One fresh pass, fix blockers and should-fix, then stop. No loop until "no findings".
6. **Ship:** one commit, privacy check, push the branch, open the PR with the reviewer brief (below). Log the run in `attempts.md`.
7. **Checks:** the task is done when the local pre-push gate passes (`make install-hooks`: lint, tests and the privacy check; docs-only pushes run just the privacy check). Full CI runs only after a merge to `main` (free Actions minutes are limited); PRs get just the privacy check. If CI goes red on `main`, fixing it is the next task.
8. **Next task** if the time window, task cap and PR count allow, else stop and report.

Before changing existing code, trace the call stack end to end and read the surrounding code. Fix the cause in the right layer, not the symptom where the error shows up.

## Limits

**Usage caps.** These protect the owner's Claude plan. Claude can't read the usage meters, so **the owner enforces them**: they watch the live meter and interrupt or throttle when it climbs too fast. Claude reads `/usage` only when told, and logs the percentages the owner volunteers in `attempts.md`. Set your own caps:

| 5-hour window | Weekly total |
|---|---|
| [e.g. 50%] | [e.g. 70%] |

**What the factory enforces itself:**

- **Work in sprints.** A run is a burst of 15 to 30 minutes, then the factory reports and stops. Start at 30 minutes at most; the owner lengthens it once confident. If usage climbs too fast, the owner stops the run and asks what happened.
- **Every run is bounded:** a task cap and a wall-clock window (`run until HH:MM`), never open-ended. A run script, if you add one, also stops when `.factory/STOP` exists.
- **The larger model plans, the default model builds.** A `ready` task is built on the default model (e.g. Sonnet). Plans for hard or cross-cutting work (new modules, auth, money maths, security boundaries), design check-ins and reviews of those use the larger model (e.g. Opus); the owner switches with `/model`.
- **No sub-agent audit loops.** One review per task (loop step 5). Sub-agents are allowed for **bulky read-only work** (searching many files, reading long logs or docs, summarising a big diff): they have their own context, so only their short report lands in the main chat. Give them a self-contained brief, ask for the answer and the file paths behind it, and check what matters before relying on it. Never for writing code, reviews that loop, or anything that needs judgement.

**Changing the rules.** The factory may not change the usage caps, the stop conditions, the PR size or count, or the privacy and merge rules on its own. When the owner asks for such a change, it goes in its own docs PR and is listed under **Watch**, never inside the PR that benefits from it.

## Stop conditions (stop and report, don't push on)

- The run's time window or task cap is reached, or the owner says a usage cap is reached or close.
- The task is `needs-design`, or turns out to need a design choice: new module, data model, API shape, a TC entry, a money-maths definition or security boundary the spec doesn't already settle, or a new recurring cost. Write a short plan and stop for approval.
- Two failed attempts at the same problem. Log it in `attempts.md` and move on or stop.
- Tests that can't be made to pass without weakening them.
- Anything outside the repo's remit: touching prod AWS, deploying, trade execution, anything in [invariants.md](invariants.md) that would break.
- **Design check-in:** after every 3 merged PRs that change app code, chat or run (or earlier if drift shows), stop with a short note: what was built, where the design feels strained, proposals. The owner decides before more `ready` tasks are promoted.

## Pull requests

- **Up to 3 open at once**, like a small team. They may touch the same module as long as they don't conflict: before opening a PR, try a merge against the other open branches (`git merge-tree`); on overlap, wait for the first to merge, then rebase. Conflicts only in `attempts.md` or `backlog.md` don't count: every PR touches them; resolve them on rebase, keeping both sides. Each branch starts from current `main`. Still **one commit per PR** and PRs ≤ ~1000 changed lines (generated files and lockfiles excluded).
- **The factory never merges.** The owner reviews and merges. After a merge: `git fetch --prune`, update `main`, delete the merged branch, rebase open branches.
- In a run, the factory commits, pushes and opens PRs on its own, and runs `scripts/privacy-check.sh` before every push without narrating it; it only reports a failure or an exception.

### Reviewer brief (top of every PR)

The owner reads PRs like a CTO: minimum cognitive load. Every PR starts with a short **Reviewer brief** (see the PR template). It replaces the template's Things to check and Manual checks sections:

- **Verify:** the 1–3 things worth trying by hand, with the page or command. UI changes name the screen and what to look at.
- **Watch:** what could go wrong or surprised the factory (a risky spot, an assumption, a test it had to weaken or couldn't write, a data caveat, any rule change).
- **Skip:** what is mechanical and needs no attention (generated files, renames).

### Report to the owner

At the end of a run, one message: a table of PRs (link, one line, what to verify, local checks run), what was skipped or blocked and why, and the next suggested step. No play-by-play, no "privacy check passed", and no repeating what the PR already says.

## Local emulators before real AWS

Test on the Mac first; it keeps loops cheap and fast. The local stack and emulators are the **inner loop**; a deploy to AWS comes only per milestone (e.g. a finished slice), to the existing dev environment (the same stacks as prod with `ENV=dev`), never per PR, and only once the owner allows it with a role that can only touch `-dev` resources. DynamoDB Local (`make up`) covers the data layer. Real AWS is for the owner's `make deploy`; the factory never deploys. AWS's own `aws-emulator` (TC-019) covers S3, SSM and Lambda when a task needs them; until it is set up, that code is tested with fakes or by the owner on dev AWS.

## History: attempts, not just results

`attempts.md` records what was tried, whether it worked and why, so the factory (and the owner) don't loop on bad ideas. Read it before starting a task; append after every task, including failures and abandoned ideas. **Write as you go**, not only at the end: add a one-line note before a long step and whenever an approach is dropped, because the chat can be compacted mid-task and the log is the only memory that survives.

## Getting smarter

If the same specialist job comes up often (say a review pass against `code-review.md`, or a log-reading task), the factory suggests turning it into a named sub-agent file in `.claude/agents/`. The owner decides.

After a run the factory proposes guardrails it wishes it had had (a new invariant, a test rule, a "read X when Y" line) as a small docs PR for the owner to accept, rather than silently editing its own rules. The owner's review comments become new rules the same way. Every few runs, have the larger model re-read these rules against the merged PRs: rules written in a hurry contradict each other. Aim: the guardrails make it self-sustaining over time.

## Where the rest lives

| File | Use |
|---|---|
| [backlog.md](backlog.md) | The queue and task states |
| [task-template.md](task-template.md) | Definition of Done per task |
| [attempts.md](attempts.md) | History of tries |
| [invariants.md](invariants.md) | Never break these |
| [test-guardrails.md](test-guardrails.md) | What must be tested, and how |
