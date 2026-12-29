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
- **Using Claude Cowork with a shell on your computer:** **yes**, follow the token setup below.
- **Using Claude Cowork without a shell on your computer** (it happens on some PCs, e.g. Windows machines where virtualization is turned off; other Windows machines have the shell and work like a Mac): the token can't be used. Use [GitHub through your Claude account](#no-shell-on-your-computer-use-github-through-your-claude-account) instead.

**Check which one you have:** ask Claude in Cowork *"Can you run commands on my computer?"* If it says it can only list, read and write files, there's no shell.

**Everyone uses their own access.** A personal token or a connected GitHub account acts as *you*: never set someone up with another person's token.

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

**Organization tokens may need approval.** If the resource owner is an organization that requires approval, the token shows as **pending** until an organization owner approves it (GitHub → organization **Settings → Personal access tokens → Pending requests**). Until then GitHub answers as if the repo doesn't exist or you have no access. Ask an owner to approve it; the same token then works, no need to regenerate.

## 3. Save the token in each repo

For each local repo the token covers:

1. Create the `.secrets` folder and an empty `.secrets/github-token` file, then open it in a plain-text editor:
   - **Mac** (Terminal, from the repo folder): `mkdir -p .secrets && touch .secrets/github-token && open -e .secrets/github-token` (opens TextEdit).
   - **Windows** (PowerShell, from the repo folder): `mkdir .secrets`, then `New-Item -ItemType File .secrets\github-token`, then `notepad .secrets\github-token`. Create the folder first, or Windows reports "cannot find the file"; create the file before opening it, or Notepad may save it as `github-token.txt`.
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

**If a check fails:**

- *"Not found" or "no access" from GitHub:* the token may still be **pending organization approval** (see step 2), or it doesn't include this repo, or Contents isn't set to Read and write.
- *Claude says it can't run commands on your computer:* there's no shell; see the next section.

## 6. How Claude uses it each session

> **For Claude:** a new Cowork chat has no GitHub login of its own. Use the token as below in every session; don't ask the owner to run git commands instead.

- **Fetch and push:** an auth header on the one command, so the remote, git config and logs never hold the token. Fetching this way updates `origin/*` as a normal fetch would:

  ```bash
  AUTH="Authorization: Basic $(printf 'x-access-token:%s' "$(cat .secrets/github-token)" | base64 | tr -d '\n')"
  git -c http.extraHeader="$AUTH" fetch --prune https://github.com/[owner]/[repo].git '+refs/heads/*:refs/remotes/origin/*'
  git -c http.extraHeader="$AUTH" push https://github.com/[owner]/[repo].git [branch]
  ```

- **Pull requests and the merged check:** `curl` with `-H "Authorization: Bearer $(cat .secrets/github-token)"` against `https://api.github.com/repos/[owner]/[repo]/pulls` (`?state=closed`, merged ones have `merged_at`; a POST opens a PR).
- **Never print the token** or put it in a remote URL, a file or a commit.
- **Lock files:** in a folder connected to Cowork, deleting files is off until you allow it, and git deletes its own lock files. So a `fetch`, `pull`, `commit` or `checkout` can fail with "File exists" or leave a `.lock` file under `.git`, and every later git command fails. Claude asks you once for delete permission on the repo folder (a prompt in the app), removes only the stale `.lock` files, and retries. If you'd rather not allow it, Claude reads through the API instead and leaves git alone.
- **A safety check may stop the first use:** Cowork's auto mode can refuse the first command in a new chat that reads the token. Claude tells you; say in the chat that it may use the token, and it carries on.

### Start every Cowork chat on the latest main

Before reading any doc in the folder, and again when a PR merges during the chat:

1. **Ask for delete permission** on the repo folder, once per chat (a prompt in the app). Without it git can't switch branches, so the folder silently stays on an old one.
2. **Fetch** with the command above.
3. **Look before switching:** `git status` and `git worktree list`. If there are uncommitted changes to tracked files, or the branch isn't merged, leave it, read docs with `git show origin/main:[path]`, and tell the owner.
4. **Switch and update:** `git switch main && git merge --ff-only origin/main`.
5. **Delete merged branches** with `git branch -d`. A squash-merged branch is refused there: delete it with `-D` only when GitHub shows its PR as merged with the same last commit. Never touch a branch another chat has open in a worktree.

If the owner declines the permission, work from `origin/main` as in step 3 and say so.

## No shell on your computer? Use GitHub through your Claude account

Cowork runs git with the token only when it has a shell on your computer (a small local virtual machine). If it doesn't, for example on a PC where virtualization is off or blocked, it can only read and write your files, and the token is no use to it.

**Simplest fix: use Claude Code locally for git.** In the desktop app, open the **Code** tab, choose the **Local** environment and your repo folder. It runs directly on your computer as you, sees your local changes, and uses your own git login (no token, no virtual machine). On Windows it needs Git for Windows; for opening PRs itself, install the GitHub CLI (`winget install GitHub.cli`) and run `gh auth login` once. Keep using Cowork for discussion and specs.

**Or** Claude can work from its own cloud copy of the repo, using **your GitHub account**:

1. **Org admin, once per GitHub organization:** in Claude **Admin settings → Git providers**, link the GitHub organization (this installs the Claude GitHub App). Repository access is set on GitHub under the organization's **Settings → GitHub Apps → Claude**.
2. **Each person, once:** connect your own GitHub account to Claude in the desktop app's settings. Your GitHub account must have write access to the repo.
3. **Start a new Cowork task** (a running task doesn't pick up new access) and ask Claude to work on the repo and open a PR.

Trade-off: Claude makes changes in its cloud copy and opens the PR from there; your local folder doesn't change until you `git pull`.

To get the shell instead (so Claude works in your local folder with the token): update the Claude desktop app and start a new task linked to your computer. On Windows, check Task Manager → **Performance → CPU → "Virtualization: Enabled"**; if it's disabled or blocked by IT policy, ask IT or Claude support what Cowork needs.

## Changing or revoking later

- **Add a repo or permission:** edit the token on GitHub; the saved value stays the same.
- **Lost laptop or leaked token:** revoke it on GitHub immediately, create a new one, and save it again.
- The token lives only in your `.secrets/` folders (and your private backups). Never commit it or paste it into chat.
