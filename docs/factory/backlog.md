# Factory backlog

The backlog is the **unchecked acceptance criteria** in `docs/modules/*/requirements/*.md`. This file is only the queue: which tasks the factory may take, in what order. Only the owner moves a task to `ready`. Each PR that finishes a slice updates the "Up next" block below in the same PR.

## Up next

Owner's order. When the owner types "up next", chats follow [up-next.md](up-next.md). Placeholders: replace them with your own.

1. **First feature slice** (spec in `docs/modules/[module]`).
2. **Data source decision** (a free source, G4; a technology-choice record first).
3. **Docs and playbook cleanup.**

## Features

Status of each core feature (usually one module). The PR that finishes a slice updates its feature's row (CLAUDE.md, Hard rules); the whole table is recounted from `main` when the owner asks for status. ACs ticked counts the checked ACs in the module's `requirements/` files. Placeholder rows: replace them with your own.

| Feature | Done | Next | ACs ticked | Updated |
|---|---|---|---|---|
| [module] | App shell, mock page | First real data slice | 0 / 0 | [date] |

## States

| State | Meaning |
|---|---|
| `needs-design` | Needs a decision or plan from the owner first. The factory may only write the plan and stop. |
| `ready` | Spec approved, Definition of Done written ([task-template.md](task-template.md)). The factory may build it. |
| `in progress` | A branch or PR exists (link it). |
| `blocked` | Waiting on something; say what. |
| `done` | Merged; the AC is ticked in its spec. Remove the row after a month. |

## Queue

| # | Task | Spec / AC | State | PR |
|---|---|---|---|---|
| | | | | |

Add rows as the owner promotes ACs from the module specs. Keep at most ~10 `ready` rows so the factory can't wander far from the owner's current thinking.
