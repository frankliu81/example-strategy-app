# Developer Setup: Working with Claude on GitHub

How to set up so Claude can pull, push and open pull requests for you. Written for non-developers too.

## Two ways to work with Claude

| | **Claude Cowork** (desktop app) | **VS Code + Claude Code** |
|---|---|---|
| Who it suits | PMs, business and leadership; anyone who prefers a chat interface; specs, planning, reviews | Developers; heavy coding sessions |
| Where commands run | In a sandbox on your computer that only sees the folders you connect | In your own terminal, as you |
| GitHub access | A **fine-grained token** saved in the repo (this guide, steps 1–5), because the sandbox can't use your SSH keys | Your existing **SSH key** for git, plus **`gh auth login`** once for pull requests. No token needed |
| Running the app locally (Docker, dev servers, `localhost`) | Possible but clunkier | Native |
| Extras | Project memory, browser automation, works from your phone | Inline diffs in your editor; fastest for editing and testing |

Both read the repo's `CLAUDE.md`, so the conventions, privacy check and PR rules are the same either way. Many people use both: Cowork for *what and why* (requirements, decisions, reviews), Claude Code for *building it*. Tips for Claude Code: [ai-workflow.md](ai-workflow.md#working-with-claude-code).

### Do you need the token?

- **Using Claude Code** in VS Code or a terminal, and `git push` already works for you: **no.** Install the GitHub CLI (`brew install gh`), run `gh auth login` once, and you're done.
- **Using Claude Cowork:** **yes**, follow the steps below.

## Browser automation in Claude Code (Claude in Chrome)

Lets Claude Code work in your Chrome window (e.g. the AWS console runbook), from VS Code or the terminal. No need to switch to Cowork for browser tasks.

1. Install the **Claude** extension from the Chrome Web Store and sign in with the same claude.ai account and organization as Claude Code (`/status` shows which). Restart Chrome once.
2. In Claude Code, run `/chrome` and turn on **Enabled by default**. In an already open session, type `@browser` to connect.
3. If several Chrome browsers are connected, Claude asks which one to use.
4. Optional, fewer prompts: allow the read-only browser tools in `.claude/settings.local.json` (personal, gitignored). Claude can't change its own permissions, so you create this file:

   ```json
   {
     "permissions": {
       "allow": [
         "mcp__claude-in-chrome__tabs_context_mcp",
         "mcp__claude-in-chrome__tabs_create_mcp",
         "mcp__claude-in-chrome__navigate",
         "mcp__claude-in-chrome__get_page_text",
         "mcp__claude-in-chrome__read_page",
         "mcp__claude-in-chrome__find",
         "mcp__claude-in-chrome__browser_batch"
       ]
     }
   }
   ```

   Clicks and typing (`computer`, `form_input`) still ask each time; keep it that way on sites where you're signed in with real power, such as the AWS console. Each step inside a `browser_batch` is still checked on its own.

- **You type every password, MFA code and QR scan yourself**; Claude stops at sign-in pages and never enters credentials.
- If the connection drops in a long session ("Receiving end does not exist"), run `/chrome` → **Reconnect extension**.

---

# Token setup for Claude Cowork

A one-time setup so Claude in Cowork can pull, push and open pull requests for you, instead of asking you to paste commands into a terminal.

> **For Claude:** someone has pointed you at this file. Walk them through it one step at a time in plain language, wait for each step to be done, then run the checks in step 5 yourself. Never ask them to paste the token into the chat, and never print it.

## How it works

Claude works in your local copy of the repository but has no GitHub login of its own. You create a **fine-grained personal access token**: a password-like key limited to specific repositories and permissions. You save it in a file inside the repo that git ignores. Claude reads it only when it needs to talk to GitHub, one command at a time; it's never written into git's settings, code or logs.

## 1. Decide how many tokens you need

A fine-grained token belongs to **one resource owner**: either your personal account or one organization. So:

- Repos under your personal account → one token.
- Repos under an organization → a separate token, with the organization as resource owner. Some organizations require an admin to approve new tokens, or limit how long they can last.

## 2. Create the token on GitHub

GitHub → your profile picture → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**. GitHub may ask you to confirm with your password, passkey or authenticator code first.

- **Token name:** use the convention `claude-<owner or org>-<repo, if scoped to one>`, e.g. `claude-my-org` or `claude-myname-my-repo`.
- **Resource owner:** your account or the organization.
- **Expiration:** your choice. No expiration is convenient; an expiry is safer. Follow your organization's policy if it has one.
- **Repository access:** **Only select repositories**, then pick the repos you'll work on with Claude.
- **Repository permissions:** click **Add permissions** and use its search box:

| Permission | Access | Why |
|---|---|---|
| Contents | Read and write | Pull, push branches, merge |
| Pull requests | Read and write | Open, update and merge PRs |
| Workflows | Read and write | Change CI files |
| Actions | Read-only | See CI results |
| Commit statuses | Read-only | See checks before merging |
| Issues | Read and write | Optional |
| Metadata | Read-only | Added automatically |

Don't add Administration or any secrets permissions.

Click **Generate token** and copy it. It starts with `github_pat_` and is shown **only once**.

## 3. Save the token in each repo

For each local repo the token covers:

1. Ask Claude to create the `.secrets` folder and an empty `.secrets/github-token` file, then open it: `open -e .secrets/github-token` (opens TextEdit).
2. Paste the token as the only line. Save and close.

Tip: don't use a terminal command like `pbpaste > …` to save it. If the clipboard holds something else (such as the command itself), that's what gets saved.

## 4. Make sure git ignores it

The repo's `.gitignore` must contain:

```
.secrets/
```

If it was missing, Claude adds it; that `.gitignore` change then goes through a normal pull request.

## 5. Claude checks it works

Claude runs, without printing the token:

- `git check-ignore -v .secrets/github-token`: confirms the file is ignored.
- An authenticated call to the GitHub API for the repo: confirms the token works and has push access.
- `git fetch`: confirms git can reach GitHub with it. If the repo's remote uses SSH (`git@github.com:…`), Claude switches it to HTTPS for that one command only; your own setup isn't changed.

## Changing or revoking later

- **Add a repo or permission:** edit the token on GitHub; the saved value stays the same.
- **Lost laptop or leaked token:** revoke it on GitHub immediately, create a new one, and save it again.
- The token lives only in your `.secrets/` folders (and your private backups). Never commit it or paste it into chat.
