# AI-Assisted Development Workflow

How work goes from "I talk to Claude about a new requirement" to a merged PR, and how we get to full automation step by step.

> **Status:** Draft v1 (2026-11-29).

## Principles (spec-driven development)

The people shipping whole products without hand-coding mostly follow the same pattern: **the spec and the conventions are the source code for the AI**. Concretely:

1. **Specs live in the repo, close to the code**, versioned with it: goals → requirements (with IDs) → per-feature requirements with acceptance criteria.
2. **Acceptance criteria are testable.** Each one becomes at least one automated test. Tests are the guardrail that lets me review less line-by-line.
3. **Plan before code** for anything non-trivial: Claude writes a short plan (files, data model, API, tests) and I approve it before implementation.
4. **Conventions are written down, short, and shown by example.** One "golden path" feature becomes the reference implementation that later features copy.
5. **Small vertical slices.** One feature slice per PR (API + UI + tests + docs), reviewable in minutes.
6. **Machines check first:** lint, type checks and the tests the change can break (`make test-changed`) run in the author's local pre-push gate before any human or AI review; full CI runs on `main` after the merge.
7. **Docs change with code.** A PR that changes behaviour updates the feature's requirements and any affected architecture doc.
8. **Decisions are recorded** as `TC-NNN` entries, so future sessions don't re-litigate them.

## Where things live

| Artifact | Location | Purpose |
|---|---|---|
| Agent instructions | `CLAUDE.md` | Entry point and hard rules for Claude |
| Goals | `docs/requirements/goals.md` | Why |
| Requirements index | `docs/requirements/requirements.md` | All requirement IDs, priorities |
| Module requirements | `docs/modules/<module>/requirements/<module>.md` (+ `<feature>.md` as the module grows) | User stories, acceptance criteria, open questions, status, links to PRs |
| Module decisions | `docs/modules/<module>/decisions/<module>.md` (+ `<feature>.md`) | Dated entries with the why, only when the owner asks to capture a decision |
| Module plan (optional) | `docs/modules/<module>/plan.md` | Approved implementation plan for larger work |
| Decisions | `docs/architecture/technology-choices.md` | TC-NNN records |
| Conventions | `docs/development/backend.md`, `frontend.md` | How code is written |
| Review checklist | `docs/development/code-review.md` | What reviews check |
| Work items | GitHub Issues, optional (see below) | Requests from others, bugs, follow-ups |
| Software factory | `docs/factory/` | Loop, usage limits, backlog queue, attempts log, invariants, test guardrails. "Up next" in any chat follows [up-next.md](../factory/up-next.md) |

Module folder template: [docs/modules/_template/](../modules/_template/).

## The loop

1. **Talk.** I describe a new requirement to Claude.
2. **Spec.** Claude (usually in Cowork) creates or updates `docs/modules/<module>/requirements/<module>.md` (and the index in `requirements.md`): user story, acceptance criteria, out of scope, open questions. Claude asks about anything ambiguous. When the owner says **"capture that in a decision"**, Claude adds a dated entry (context, decision, why) to `docs/modules/<module>/decisions/<module>.md`. Use it sparingly: only for the why and when that the code can't show. **Every PR includes the requirement (and any decision) updates that go with its code**, so the repo, not the chat, holds the context.
3. **Plan** (non-trivial features). Claude writes `plan.md` or a plan in the issue; I approve.
4. **Issue (optional).** Only for requests from others, bugs or follow-ups.
5. **Build.** Claude syncs `main` and cleans up merged branches, then creates a branch `<type>/<short-name>` (e.g. `feat/macro-calendar`), implements following the conventions, writes tests from the acceptance criteria, and runs lint/types/tests locally.
6. **PR.** Claude runs `scripts/privacy-check.sh`, pushes, opens a PR and **gives the owner the link** using the template: always Why · What changed; the other sections only when there is something to call out.
7. **CI.** GitHub Actions runs lint, type checks and tests on `main` after a merge (and on demand); PRs get the privacy check only.
8. **Review.** Claude reviews against `code-review.md` and posts findings; I review.
9. **Merge.** I merge (for now). Claude doesn't watch in the background (its notifications interrupt the owner while typing); it checks for merged PRs at the start of its next reply, or at the next session start, and cleans up the branch then (CLAUDE.md, Hard rules). The PR has ticked the acceptance criteria it built.

## Where to work: Cowork vs. Claude Code

| Work | Tool |
|---|---|
| Specs, decisions, planning, PR reviews, light doc or code updates, browser tasks | **Claude Cowork** |
| Heavy coding, running the app (Docker, dev servers), tests, AWS debugging | **Claude Code** in VS Code (or the Code tab of the Claude desktop app) |

Setup for each: [developer-setup.md](developer-setup.md). Both read `CLAUDE.md` and the module docs, so the rules are the same. Session history isn't shared between them; that's fine, because the repo holds the context.

## Chat setup per feature

Each feature (e.g. a module page) gets three places, named after the feature:

| # | Where | Name | Model | For |
|---|---|---|---|---|
| 1 | **Claude Cowork** chat | `[Feature] design` | Opus 5.5 | Discussing and designing the feature, writing specs and decisions, reviewing PRs, writing prompts for Claude Code |
| 2 | **OneNote** page | `[Feature] design` | – | Personal notes: interesting takeaways and Q&A worth remembering, plus the link to the Cowork chat |
| 3 | **Claude Code** chat in VS Code | `[Feature]` | Sonnet 5.5 (Opus to plan hard parts) | Implementation: code, tests, running the app, AWS |

**Why this split:**

- **Persistence.** Cowork chats live on claude.ai and have a link, available on any device. Claude Code chats in VS Code are stored only on the laptop (`~/.claude/projects/`) and are lost with it. So the conversations worth coming back to, the design ones, happen in Cowork.
- **The repo is still the source of truth.** Chats are context, not the record: specs, decisions and status go into `docs/` through PRs. A new chat in either tool picks up from `CLAUDE.md` and the module docs.
- **OneNote is for recall, not decisions.** A quick place to find "what was that interesting point" and jump back to the right Cowork chat. Anything that changes how the app works belongs in the repo.
- **Right model for the job.** Opus for design and specs, Sonnet for building (see Model choice below).
- **Protect local-only work.** Because Claude Code chats are local: push branches often (a draft PR is a free off-laptop backup), and end an important implementation session by asking Claude Code to write decisions and "Status and next steps" into the module docs.

## Keeping Cowork and Claude Code in sync

- **Two local clones, one per tool:** e.g. `~/src/[repo]` for Claude Code and `~/src/[repo]-cowork` for Cowork. Never point both tools at the same folder: one switching branches changes files under the other. (A git worktree doesn't work with Cowork's sandbox; a plain clone does.)
- **Each clone works on its own branch; everything meets in `main` through PRs.** Before starting work in either clone, pull `main` (or rebase the branch onto it).
- **Ownership is loose:** Cowork mainly writes specs (`requirements/`, `decisions/`), Claude Code mainly writes code. Light code changes from Cowork and light spec fixes from Claude Code are fine; they still go through their own branch and PR.
- **Acceptance criteria are checkboxes:** `- [ ] AC6. …` means not built yet. New or changed criteria go in unchecked; the code PR that builds one ticks it (`- [x] AC6. … (#12)`). "Where did I leave off?" = the unchecked items. IDs never change or get reused.
- **No version numbers in specs.** To see what changed since the last build, ask Claude for the spec history: `git log -p -- docs/modules/[module]/`.

## Working with Claude Code

- **Scope every task.** Name the module folder or files to work in (e.g. `@backend/app/modules/macro/`). Claude reads less, wanders less and uses far fewer tokens.
- **Plan → approve → build in small steps.** Ask for a plan first, approve it, then let Claude implement a few files at a time and commit after each step; tests last. Same loop as above, just in the editor.
- **AWS from the terminal, not the browser.** Log in first (`aws sso login --profile [profile]`), tell Claude which profile and environment to use, and let it read CloudWatch logs, Lambda config and DynamoDB through the AWS CLI. Much cheaper and more precise than clicking through the console. Read-only in prod unless you explicitly say otherwise.
- **Plugins per project.** Install plugins (skills, agents) scoped to the repo, not globally, so a web-app plugin doesn't clutter other work. Turn off what a task doesn't need.
- **Codebase awareness.** On a large existing codebase, a code-indexing plugin helps Claude reuse existing helpers instead of writing new ones.
- **Model choice.** Match the model to the work:
  - **Default model (Sonnet 5.5) builds:** well-scoped tasks with a clear plan, named files and acceptance criteria. Most feature work belongs here.
  - **Larger model (Opus 5.5, medium effort) thinks:** feature plans, architecture and cross-module changes, tricky bugs, infrastructure/AWS debugging, PR reviews, and writing or reworking specs in Cowork (light spec edits are fine on the default model). The usual pattern: the larger model plans, the default model builds; switch with `/model`.
  - **Ultracode** (`/effort ultracode`) is a Claude Code setting, not a model: the highest effort plus dynamic workflows, where Claude splits a task across several sub-agents in parallel. It costs several times the tokens and time of a normal session. Use it only for rare, big multi-part jobs (codebase-wide refactor, audit, migration, extracting a repo), then turn it off (`/effort ultracode off`).
- **Context running out?** Rather than a handoff file in one chat, make sure the module's `requirements/` and `decisions/` are up to date, then start a fresh session.
- **Tests are the bottleneck, not code.** When Claude writes code faster than people can test it, invest in automated integration tests and scripted deployment checks rather than more manual testing.
- **A deploy isn't done until the live app answers.** `make deploy` ends with `make check-live` (the page and `/api/health` answer 200, `/api/me` asks for login). Report a deploy as done only when it passes, never on the deploy's exit code alone. Why: a setting that stops the Lambda at startup makes every `/api` call fail, and tests and local dev never run that startup path.

## Chats: one per module

- **Start a chat per module** (e.g. "Macro"), and keep building that module's PRs in it while the chat stays focused.
- **Start a fresh chat** when it gets long or the topic shifts: the next chat reads `CLAUDE.md` and the module folder (`requirements/`, `decisions/`, `plan.md`) and picks up where the last one stopped.
- Name the chat after the module, e.g. `Macro`. Claude can't rename chats.

## Parallel chats: one folder today, worktrees later

**Today (one developer, cheap habit).** All chats share the one repo folder, so a branch switch or a deploy in one chat changes what the others see and build. Rule: one chat edits at a time; the others only read and plan. Before any edit, branch switch or deploy, run `git branch --show-current` and `git status`; anything unexpected means stop and ask. Deploy only from a clean tree on up-to-date `main`. Reason: a deploy once ran while another chat had switched branches and committed to local `main`, so what reached production was unclear until it was redeployed from clean `main`.

**Later, if running several long chats at once (the worktree plan, not built).**
- Each editing chat starts in its own `git worktree`, named after its branch (e.g. `../app-events-page`); the `EnterWorktree` tool does this. A chat that has no worktree reads and plans only.
- Gitignored files are not in a new worktree: add a script or Makefile target that symlinks `.env.dev`, `.env.prod` and `.secrets/` from the main folder, so `make deploy` works there.
- Each worktree needs its own `pnpm install` and `uv sync` (hundreds of MB for `node_modules`).
- The local DynamoDB container is shared on one port: tests use per-run user ids, but two `make test` runs at the same moment can collide, so run tests one at a time.
- Cleanup: when the PR merges, `git worktree remove [folder]` and delete the branch; add "prune stale worktrees" (`git worktree prune`) to the session-start cleanup. A closed chat leaves its folder behind, so sweep them.
- Deploy only from a worktree on a clean, current `origin/main`.

## Tracking work: no Jira, Issues optional

- **Features are defined in Markdown** (`docs/modules/<module>/requirements/<module>.md`) and implemented from there. That's the default; no ticket needed.
- The feature spec's **Status** and **Issues / PRs** fields record when something is done, and PRs link back to the spec and requirement IDs.
- **GitHub Issues** are used only when useful: feature requests from other people, bugs, or follow-ups worth remembering. `Closes #12` in a PR closes the issue on merge.
- No Jira. Reconsider only if this becomes a team product.

## Credentials for Claude (GitHub)

Setup steps: [developer-setup.md](developer-setup.md).

- A **fine-grained personal access token** limited to this one repository, saved as a single line in `.secrets/github-token` (gitignored, `chmod 600`).
- Permissions: **Contents** read/write (push, merge) · **Pull requests** read/write · **Workflows** read/write (add CI files) · **Actions** and **Commit statuses** read-only (see CI results) · **Issues** read/write (optional) · Metadata read-only (automatic). Not Administration or secrets.
- Claude passes the token to git per command (`git -c credential.helper=…`) and to the GitHub REST API with curl; it is never written into `.git/config`, code or logs.

## Automation roadmap

| Level | Who does what | Needs |
|---|---|---|
| **L1** (now) | Claude writes code and commits locally; I push and merge | Repo access |
| **L2** | Claude also pushes branches and opens PRs | GitHub credential for Claude (fine-grained token, this repo only) |
| **L2/L3, factory runs** | On request, Claude works the `ready` backlog within usage limits: builds, tests, reviews once, pushes and opens up to 3 PRs; I review and merge. See [docs/factory/](../factory/factory.md) | Limits, stop conditions, design check-ins |
| **L3** | Claude reviews PRs against `code-review.md` and comments | L2 + PR comment permission |
| **L4** | Claude merges when CI is green, review passes and I've added an `approved` label | Branch protection on `main`, required checks |
| **L5** | Claude merges low-risk PRs (docs, tests, small fixes) without my label; I review larger ones | Track record at L4; risk labels |

Merging is better done through the GitHub API than by clicking in Chrome: it's auditable and respects branch protection.

## Branches, commits, PRs

- Branches: `feat/…`, `fix/…`, `docs/…`, `chore/…`, `refactor/…`.
- Commits: [Conventional Commits](https://www.conventionalcommits.org/) (`feat(macro): add next-week calendar`).
- PR title = conventional commit summary; body follows `.github/pull_request_template.md`.
- **PR size:** aim for **≤ ~1000 changed lines** (excluding generated files and lockfiles). Bigger work gets split into a series of PRs. Docs-heavy setup PRs are the exception.
- **Commits in a PR:** **one commit by default**, like a developer squashing their work before review; two only when there's a real seam a reviewer benefits from (e.g. a refactor plus a feature). No "fix typo" / "address review" commits left in the branch.
- **Up to 3 PRs open at once**, like a small team. They may touch the same module if the changes don't conflict: try a merge against the other open branches (`git merge-tree`) before opening, and rebase onto `main` after one merges. Each branch starts from current `main`; PRs that depend on each other wait for the first to merge.
- **Claude pushes when it's ready** (chats and factory runs): once tests and lint pass, the privacy check passes and the branch doesn't conflict with other open PRs, Claude commits, pushes and opens or updates the PR without being asked, and gives the link. It asks first only on a conflict, failing tests or a decision for the owner (see the stop conditions in [factory.md](../factory/factory.md)). It never merges or deploys.
- **Work in progress stays staged:** while a change is still being shaped in chat, Claude stages it (`git add`) and pushes once it's ready, without waiting for "push".
- **Review fixes after a push:** changes requested on a pushed PR are staged the same way, then folded into the commit they belong to (`git commit --fixup=<sha>`, `git rebase -i --autosquash main` run non-interactively) and pushed with `git push --force-with-lease` once tests pass again.
- **Merge:** a regular merge commit (GitHub's default "Merge pull request"). The PR's clean commit(s) land on `main` as they are, which is why branch history must be tidy. To undo a whole PR, use the **Revert** button on the merged PR (or `git revert -m 1 <merge-sha>`).
- **Before pushing:** `scripts/privacy-check.sh` must pass.
- **Branch cleanup:** GitHub's "Automatically delete head branches" setting removes the remote branch on merge. Claude cleans up locally at the start of the next piece of work (`git fetch --prune`, update `main`, delete merged branches). A Cowork chat does this first, and needs delete permission on the folder for it ([steps](developer-setup.md#start-every-cowork-chat-on-the-latest-main)).
