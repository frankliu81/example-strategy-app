# MCP server

- **Status:** Local and hosted servers built
- **Requirement IDs:** DAT-5
- **Goals:** G2, G3, G4
- **Decisions:** TC-007; [decisions/mcp-server.md](../decisions/mcp-server.md)
- **Issues / PRs:** #18, #19

## User story

As the owner, I want Claude (Code, Desktop or any chat app that takes a connector URL) to read the app and, signed in as me, my own data, so that I can ask questions about it in a chat I already pay for. No Claude API key, no per-use cost (G4).

## Local MCP server

*Setup steps: [development.md](../../../development/development.md#connect-claude-mcp). The sign-in design: [TC-007](../../../architecture/technology-choices.md). This section adds only what they don't say.*

**What it is.** A program on your machine (`make mcp ENV=dev|prod`, stdio) that Claude Code and Claude Desktop start. It offers the [shared tool catalog](#one-tool-catalog). Public reads and private data both go through the deployed app's `/api`: public ones as they are, private ones as you, after `make mcp-login ENV=[env]` (browser Google sign-in, token in `~/.config/[APP_ID]/mcp-[env].json`). It never touches the database directly, so per-user separation is the web app's own.

**Why through `/api`.** One write path and one set of checks. A local server that read DynamoDB with your AWS login would bypass them, and its health check would say nothing about the deployed app.

**Gotchas**
- **Nothing rebuilds it.** `make mcp` runs the Python source; after a code change, reconnect it in `/mcp` (Claude Code) or quit and reopen Claude Desktop.
- **Claude Desktop starts every entry** in its config, reads it only at launch, and needs an `env.PATH` that includes `uv`.
- **`ENV` has no default** on purpose: a missing `ENV` stops with a usage line instead of sending data to the wrong environment.
- **Dev and prod are different Cognito pools**, so the same person has a different `sub` in each (the DynamoDB key `USER#[sub]`).
- The tools read `WEB_URL` from `.env.[env]`; deploy the web stack first (`make deploy ENV=[env]`).

## Hosted MCP server

*Setup: [development.md](../../../development/development.md#connect-a-chat-app-hosted-mcp). The design is in [TC-007](../../../architecture/technology-choices.md).*

**What it is.** `/api/mcp` on the same site (Streamable HTTP, stateless, in the API Lambda behind CloudFront) with its own Cognito app client and a secret, so a chat app that only takes a URL, client id and secret can sign in with Google and call the same tools as the local server.

**Why a separate server.** The local server only works from your machine, with Claude Code or Desktop. A chat app on the web or a phone can't start a local program.

### In plain words

The word "client" means three different things here, so keep them apart.

**The analogy.** The app is a building. Cognito (the login system) is the front desk. `/api/mcp` is a service window on the side of the building, with a short menu of things it will do.

| Piece | In the analogy | In the system |
|---|---|---|
| **MCP server** | The service window and the person behind it | `/api/mcp` in the existing API Lambda (`app/mcp/http.py`, tools in `app/mcp/remote.py`). Stateless: every request stands alone, nothing is remembered between calls. |
| **MCP client** | The visitor who walks up to the window | A chat app's connector, or Claude Code. It reads the menu and asks for things on your behalf. |
| **Cognito app client** | The visitor badge the front desk issues | A registration in the Cognito user pool, `[app]-[env]-mcp`, with a client id (badge number) and a client secret (a PIN only the visitor and the building know). The web app has its own badge, the web client. |

**How a visit goes**

1. The visitor walks up to the window with no badge. The window answers "401, you need a badge" and points at the directions board.
2. The **directions board** is two small JSON files on the website (`/.well-known/oauth-authorization-server` and `/.well-known/oauth-protected-resource/api/mcp`). They say where the front desk is and which window the badge opens.
3. The visitor goes to the front desk (Cognito), which sends you to Google to sign in, as the website does. You sign in yourself; the visitor never sees your Google password.
4. The front desk hands the visitor a **token** (a stamped pass, valid for an hour, refreshable for 30 days) in exchange for the badge number plus PIN.
5. The visitor returns to the window and shows the pass with every request.
6. The window checks the pass is real, is for this window, and came from the MCP badge. Only then does a tool run, and only on **your** data (`USER#[sub]`). Two people's passes can never touch each other's data.

**Why a separate badge.** A pass from the MCP badge opens only the MCP window, and a pass from the web badge opens only the website's API. If a connector's token leaked, it could not drive the website, and you can cancel that one badge without logging the website out. The MCP badge also carries only "who are you" permissions (`openid email`), never the one that lets a holder change their own email.

| Thing | Where |
|---|---|
| Badge registration, directions board, settings the Lambda reads at start | Auth stack (`infra/lib/auth-stack.ts`) |
| The window, token checks, the tools | API Lambda (`app/mcp/http.py`, `remote.py`) |
| Client secret | Never in the repo; `make mcp-client ENV=dev` prints it to your terminal |

**Gotchas**
- The MCP client's tokens work only on `/api/mcp`, and the web client's only on `/api`, on purpose.
- Some chat apps tie the redirect address to the server URL (so dev and prod differ); put it in `MCP_CALLBACK_URLS` (see development.md).
- AWS renames the 401 `WWW-Authenticate` header, so a client may not be able to read the discovery pointer from it and fall back to the well-known path.
- A connector usually can't be renamed: delete it and add it again.

## One tool catalog

Each tool is defined **once** in `app/mcp/catalog.py` (name, description, input, and the rules that don't depend on where data lives, such as "public modules only"), and every server registers that list. Where a tool's data comes from is a `Backend`:

| Server | Backend | Reads |
|---|---|---|
| Hosted (`remote.py`) | `HostedBackend` | the services in process, for the verified Cognito user |
| Local (`server.py`) | `LocalBackend` | the deployed app's `/api` over HTTP (`app_api`), as the signed-in user; public reads need no sign-in |

**Tools:** `get_playbook`, `health`, `list_modules`, `get_module_summary(module)` (public modules only: a module whose router requires login is listed but refused) and `get_preferences` (the caller's own `/api/me/preferences`: the example of a tool that needs sign-in).

**Adding a tool:** one function in `catalog.py` (read-only tools take `annotations=READ_ONLY`), one method on each backend (and an API route if the local side needs one), the expected name in `tests/test_mcp.py` and `tests/test_mcp_remote.py`, and its line in `app/mcp/playbook.md` (bump `version`). A parity test fails if the two servers list different tools or descriptions, and the playbook test fails if the playbook and the catalog name different tools.

**Conventions for new tools**
- Logic lives in the module's service layer; the catalog function and backend methods only call it and shape JSON.
- Names are `verb_noun` in snake_case: `get_` and `list_` read. Read-only tools carry the MCP `readOnlyHint` annotation; anything that writes goes draft, then confirm.
- Who is calling comes only from the token, never an argument.
- A tool returns data, not advice. Its description is at most three lines (what it returns, read-only or not); how the chat presents it goes in the playbook.
- Every tool is named in the playbook (a test, AC10), so the PR that adds a tool adds its playbook line.

## The playbook

`app/mcp/playbook.md` (front matter `version`) is one short Markdown file that says how a chat behaves with the app: present a module summary as a headline and up to five rows, say plainly when a tool needs a sign-in and give the command it names, and confirm with the user before any write. `get_playbook` returns it on both servers, read from the file each server ships, and the server's instructions only say "call `get_playbook` first" and "confirm before any write". A tool result is fresh on every call, so a playbook change reaches a chat without reconnecting it.

## When to reconnect a chat app

A chat app reads a server's tool list, tool text and instructions **once, when it connects**, and keeps them. Anything a tool *returns* is fresh on every call. Reconnect only when what changed is something the app reads at connect time.

| What changed | Hosted (a chat app's connector) | Local server (Claude Code, Claude Desktop) |
|---|---|---|
| Tool added, removed or renamed | Deploy, then disconnect and reconnect the connector | Restart the server: `/mcp` reconnect in Claude Code, quit and reopen Claude Desktop |
| Tool description or argument fields | Deploy, then reconnect | Restart the server |
| Server instructions | Deploy, then reconnect | Restart the server |
| Data or logic behind a tool (service code, API route, response values) | Deploy; no reconnect | The local server calls the deployed app, so deploy; no restart. If the change is in `backend/app/mcp/` or code it imports, also restart |
| Playbook text | Deploy; no reconnect | `git pull`; no restart (the file is read on each call) |
| `.mcp.json` or the Desktop config | n/a | New session or `claude --continue`; reopen Claude Desktop |

Deploying never touches the local server, and pulling never touches the hosted one: the hosted server changes only by deploy, the local one only by `git pull` plus restart.

**Testing without a chat (designed, not built).** A chat reads the tool list once when it connects, and Claude can't reconnect it: `/mcp` is yours. An automated check on dev therefore uses a *scripted MCP client*, a small program and not an AI or a sub-agent: it starts a fresh `make mcp ENV=dev` process (always current), lists the tools, calls the new one with made-up input and a test user, and passes or fails. Free, the same every run, no reconnect. Use it for risky changes (a new write path, a changed stored shape); a low-risk change (a read-only tool, playbook text) is deployed and checked by hand.

## Acceptance criteria

<!-- Checkbox = built. New criteria go in unchecked; the code PR that builds one ticks it and notes the PR, e.g. "- [x] AC3. … (#12)". IDs never change or get reused; add new ones at the end. -->

- [x] AC1. Given `make mcp` with no `ENV`, then it stops with a usage line; with `ENV=dev|prod` it starts the stdio server for that environment. (#18)
- [x] AC2. Given `make mcp-login ENV=[env]`, when I sign in in the browser, then a token file is saved outside the repo, readable only by me; it renews silently; `make mcp-logout` removes it. (#18)
- [x] AC3. Given the local server, then public reads (`health`, module summaries) and private data (`get_preferences`) go through the deployed app's `/api`, the private ones with my token, and never straight to the database. (#18)
- [x] AC4. Given two signed-in users, then `get_preferences` returns only the caller's own. (#18)
- [x] AC5. Given the catalog, then every read-only tool carries the `readOnlyHint` annotation. (#18)
- [x] AC6. Given the catalog, then both servers list the same tools and descriptions (a test fails otherwise). (#19)
- [x] AC7. Given the hosted endpoint `/api/mcp` and no token, then it answers 401 pointing at the OAuth discovery document. (#19)
- [x] AC8. Given a token from the web client, then `/api/mcp` refuses it; given a token from the MCP client, then `/api` refuses it. (#19)
- [x] AC9. Given either server, when the chat calls `get_playbook`, then it returns the playbook Markdown and its version. (#19)
- [x] AC10. Given the catalog, then a test fails if a tool is not named in the playbook or the playbook names a tool that is not in the catalog. (#19)
- [ ] AC11. Given a risky MCP change, then a scripted MCP client can start a fresh local server on dev, call the new tool with made-up input and a test user, and pass or fail.

## Out of scope

- Writes from chat: add them as draft, then confirm tools when a module needs one.
- A public (no sign-in) hosted endpoint.

## Open questions

-
