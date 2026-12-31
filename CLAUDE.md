# CLAUDE.md

Instructions for AI agents (Claude) working in this repo. Humans: see [README.md](README.md).

## What this is

example-strategy-app: a starter for AI-assisted web apps (React shell with module federation, FastAPI, Cognito login, MCP server, CDK). The sample modules Macro, Index, Sector, Stock are placeholders. Renameable via `APP_ID`.

**Terms:** "Claude Code" means Claude Code in VS Code; "Cowork" means Cowork in the Claude desktop app.

## Read before working

1. [docs/requirements/goals.md](docs/requirements/goals.md): why. Respect G3 (simple) and G4 (free) in every change.
2. [docs/requirements/requirements.md](docs/requirements/requirements.md): requirement IDs.
3. The module's `docs/modules/<module>/requirements/` (and `decisions/` if present). Capture decisions as you go: when the owner settles a choice in a chat (picks an option, says to do or not do something), add a dated entry (context, decision, why, options rejected) to the module's `decisions/` in the next docs PR without being asked, and list it under Watch so the owner can drop it.
4. [docs/architecture/](docs/architecture/): technology choices and architecture.
5. [docs/development/ai-workflow.md](docs/development/ai-workflow.md): how work flows from request to merged PR.
6. PM / mock-first module building: [developer-pm.md](docs/development/developer-pm.md).
7. Conventions: [backend.md](docs/development/backend.md), [frontend.md](docs/development/frontend.md); review checklist: [code-review.md](docs/development/code-review.md).

### Read when (software factory, [docs/factory/](docs/factory/factory.md))

- Running a long or autonomous task, or the owner says "factory": [factory.md](docs/factory/factory.md) (loop, usage limits, stop conditions), [backlog.md](docs/factory/backlog.md) (only `ready` tasks).
- Before starting any task in an area: [attempts.md](docs/factory/attempts.md) (don't retry what failed); append to it after.
- Fixing a bug the owner reports: run [bugfix.md](docs/factory/bugfix.md) start to finish (evidence, red test, smallest fix, dev deploy, merge, prod deploy, prove it where it broke); pause at the PR only if the owner says to review first.
- Designing or changing behaviour: [invariants.md](docs/factory/invariants.md). Writing tests: [test-guardrails.md](docs/factory/test-guardrails.md).
- Changing existing code: trace the call stack end to end and read the surrounding code; fix the cause in the right layer, don't patch the symptom.

## Session start checks

- Clean up merged branches (see Hard rules).
- **Cowork syncs first, before reading any doc.** Nothing does this by itself: there is no hook. Ask once for delete permission on the repo folder (git can't switch or delete branches without it), fetch, then switch to `main`, fast-forward it and delete merged branches ([steps](docs/development/developer-setup.md#start-every-cowork-chat-on-the-latest-main)). Do it again whenever a PR merges during the chat. A design chat never works from a `main` that is behind.
- When the owner types "up next" (any spelling, also "what's next"), follow [up-next.md](docs/factory/up-next.md).
- **GitHub from Claude Cowork:** the sandbox has no SSH keys and no `gh`. Use HTTPS with the token in `.secrets/github-token`, never printed: an auth header on the one `git fetch` or `push`, and `curl` against `api.github.com` for pull requests and the merged check ([developer-setup.md](docs/development/developer-setup.md#6-how-claude-uses-it-each-session)). Don't ask the owner to run git instead.
- **Git lock files in Cowork:** deleting is off in a connected folder until the owner allows it, and git deletes its own `.lock` files. If a git command fails with "File exists" or leaves a `.lock` under `.git`, ask the owner once for delete permission on the repo folder, remove only the stale lock, and retry.

## The repo holds the knowledge

Any AI tool (or person) must be able to pick this repo up cold, so anything durable lives here, not in a tool's own memory: decisions in the module's `decisions/`, rules in this file and `docs/factory/`, a guard as a test or a comment where the thing is used. A tool's memory is only a cache of it. When the owner settles something that a future change could undo, add the decision, a comment at the point of use, and a test that fails if it is reversed.

Owner conventions that must not be reversed (each has its decision and a test): none yet. Add one line per convention, linking its decision and naming its test.

## Coding philosophy (short version; full: development.md)

Handle the main case and iterate. Small diffs. No over-engineering or speculative abstractions. Test the money maths and security boundaries, not everything. A simple fix should stay simple.

## Hard rules

- **Never commit** `context/`, `data/`, `.env*`, `.secrets/`, account numbers, real personal or financial data, tokens, people's names, or company/product names. **Run `scripts/privacy-check.sh` before every push**; never push if it fails.
- After a PR merges: `git fetch --prune`, switch to `main`, pull, delete the merged local branch. **No background merge watchers:** their notifications start work on screen while the owner is typing. Instead, at the start of each reply, if a PR you opened may have merged, check once (`gh pr list --state merged --author @me --limit 5` in Claude Code; the same check through the GitHub API in Cowork, below) and run the cleanup above quietly before answering. Never poll with repeated model turns or `/loop`.
- Never hard-code resource names; derive them from `APP_ID` and `APP_ENV` (`<APP_ID>-<env>-…`, every resource suffixed `-dev` or `-prod`; see TC-017).
- Hostnames, account ids and other deployment details live in `.env.prod` / `.env.dev` (gitignored); `.env.example` documents the keys with placeholders.
- No paid services or recurring costs without an accepted technology-choice record.
- Work on a branch, never directly on `main`. One feature slice per PR, ≤ ~1000 changed lines (generated files and lockfiles excluded; split above that), **one commit by default** (two only for a real seam, e.g. refactor + feature); up to 3 PRs open at once (same module is fine if the changes don't conflict; check with `git merge-tree`, rebase after one merges); fold review fixes into that commit (fixup + autosquash, `--force-with-lease`). See ai-workflow.md.
- **Acceptance criteria are checkboxes:** build the unchecked ones; tick each one you build in the same PR (`- [x] ACn. … (#PR)`). Never renumber.
- **Several chats share one folder: one edits at a time.** Before you edit, switch branches or deploy, run `git branch --show-current` and `git status`; if the branch or changes aren't yours, stop and ask. Deploy only from a clean tree on up-to-date `main` ([parallel chats](docs/development/ai-workflow.md#parallel-chats-one-folder-today-worktrees-later)).
- **Pull `main` before starting work.** Cowork and Claude Code use separate clones; specs and code meet in `main` through PRs.
- **Push when it's ready; ask only when something blocks it.** In chats as in factory runs, commit, push the branch and open or update the PR on your own once the work is ready: `make lint` and `make test-changed` pass (docs-only changes: the privacy check; the pre-push hook runs all of it, so don't run it twice), the branch is rebased on current `main`, and it doesn't conflict with other open PRs (`git merge-tree`). Ask the owner first only when something blocks that: a conflict or overlap with ongoing work, tests you can't make pass, or a stop condition in factory.md (a design choice, prod AWS, deploying, invariants). Never merge, never deploy (except the bug-fix loop above). Run the privacy check before every push and mention it only when it fails. Always give the PR link.
- **Usage limits for long or autonomous runs:** the owner enforces the caps in factory.md (Claude can't read the meter); keep runs to bounded 15–30 minute bursts and stop when the owner says a cap is reached or close.
- **PR descriptions** start with the Reviewer brief (Verify · Watch · Skip), written for a CTO with minimal time. End-of-run reports: a table of PR links, what to verify, local checks run, what's blocked; no play-by-play.
- **Rule changes** (CLAUDE.md, `docs/factory/`) go in their own docs PR, listed under Watch, never inside the PR that benefits from them.
- Update the relevant requirements/architecture docs in the same PR as the code. A PR that finishes a slice also marks its Queue row in [backlog.md](docs/factory/backlog.md) done with the PR number and updates its feature's row in the Features table there (Done, Next, ACs ticked, Updated); rebase on a conflict in that table.
- Architecture changes need a new or updated `TC-NNN` entry in technology-choices.md.
- The tool gives decision support only; never add trade execution.
- **Always give the owner the PR link** when opening or updating a PR.
- PR descriptions follow `.github/pull_request_template.md`: always the Reviewer brief, **Why** and **What changed**; add Not in this PR · Testing only when there is something to call out (the brief replaces Things to check and Manual checks). The privacy check still runs before every push.
- In Markdown, write placeholders as `[name]` or inside backticks, never a raw `<name>`: previews treat it as an HTML tag and can hide the rest of the page.
