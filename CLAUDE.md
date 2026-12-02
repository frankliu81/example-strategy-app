# CLAUDE.md

Instructions for AI agents (Claude) working in this repo. Humans: see [README.md](README.md).

## What this is

example-strategy-app: a starter for AI-assisted web apps (React shell with module federation, FastAPI, Cognito login, MCP server, CDK). The sample modules Macro, Index, Sector, Stock are placeholders. Renameable via `APP_ID`.

## Read before working

1. [docs/requirements/goals.md](docs/requirements/goals.md): why. Respect G3 (simple) and G4 (free) in every change.
2. [docs/requirements/requirements.md](docs/requirements/requirements.md): requirement IDs.
3. The module's `docs/modules/<module>/requirements/` (and `decisions/` if present). Add decision entries only when the owner says "capture that in a decision".
4. [docs/architecture/](docs/architecture/): technology choices and architecture.
5. [docs/development/ai-workflow.md](docs/development/ai-workflow.md): how work flows from request to merged PR.
6. PM / mock-first module building: [developer-pm.md](docs/development/developer-pm.md).
7. Conventions: [backend.md](docs/development/backend.md), [frontend.md](docs/development/frontend.md); review checklist: [code-review.md](docs/development/code-review.md).

## Session start checks

- Clean up merged branches (see Hard rules).

## Coding philosophy (short version; full: development.md)

Handle the main case and iterate. Small diffs. No over-engineering or speculative abstractions. Test the money maths and security boundaries, not everything. A simple fix should stay simple.

## Hard rules

- **Never commit** `context/`, `data/`, `.env*`, `.secrets/`, account numbers, real personal or financial data, tokens, people's names, or company/product names. **Run `scripts/privacy-check.sh` before every push**; never push if it fails.
- After a PR merges: `git fetch --prune`, switch to `main`, pull, delete the merged local branch.
- Never hard-code resource names; derive them from `APP_ID` and `APP_ENV` (`<APP_ID>-<env>-…`, every resource suffixed `-dev` or `-prod`; see TC-017).
- Hostnames, account ids and other deployment details live in `.env.prod` / `.env.dev` (gitignored); `.env.example` documents the keys with placeholders.
- No paid services or recurring costs without an accepted technology-choice record.
- Work on a branch, never directly on `main`. One feature slice per PR, ≤ ~500 changed lines, **one commit by default** (two only for a real seam, e.g. refactor + feature); one PR open at a time, no stacked PRs unless the owner asks; fold review fixes into that commit (fixup + autosquash, `--force-with-lease`). See ai-workflow.md.
- **Acceptance criteria are checkboxes:** build the unchecked ones; tick each one you build in the same PR (`- [x] ACn. … (#PR)`). Never renumber.
- **Pull `main` before starting work.** Cowork and Claude Code use separate clones; specs and code meet in `main` through PRs.
- **Stage, don't commit, while iterating in chat.** Commit and push only when the owner says to push.
- Update the relevant requirements/architecture docs in the same PR as the code.
- Architecture changes need a new or updated `TC-NNN` entry in technology-choices.md.
- The tool gives decision support only; never add trade execution.
- **Always give the owner the PR link** when opening or updating a PR.
- PR descriptions follow `.github/pull_request_template.md`: always **Why** and **What changed**; add Not in this PR · Things to check · Testing · Manual checks only when there is something to call out. The privacy check still runs before every push.
- In Markdown, write placeholders as `[name]` or inside backticks, never a raw `<name>`: previews treat it as an HTML tag and can hide the rest of the page.
