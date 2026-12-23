# Up next

What a chat (Claude Code or Cowork) does when the owner types **"up next"** (also "what's next", "up-next", any case or spelling). The answer comes from the repo, so every chat gives the same one.

## Steps

1. **Read the list.** The "Up next" block at the top of [backlog.md](backlog.md): an ordered list, owner's order first.
2. **Open PRs.** `gh pr list` in Claude Code; in Cowork, the GitHub API over HTTPS as [CLAUDE.md](../../CLAUDE.md) (Session start checks) describes. Flag any PR open 3+ days and say what blocks it.
3. **Reminders.** Collect what is due or pending:
   - dated review checkpoints and queued small items in the Claude Code project memory folder (`~/.claude/projects/[project]/memory/`), if this chat can see it;
   - "Watch" items in the Reviewer brief of recently merged PRs.
4. **Answer in at most 8 lines:**
   - one recommended next item, with one line of why;
   - up to 3 alternatives;
   - due reminders.

   No play-by-play.

## Rules

- **Never start building from "up next" alone.** Wait for the owner to pick.
- The list lives in backlog.md, not in a chat's memory. The PR that finishes a slice updates the "Up next" block in the same PR.
