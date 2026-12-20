# MCP server

- **Status:** Local server built; hosted server next
- **Requirement IDs:** DAT-5
- **Goals:** G2, G3, G4
- **Decisions:** TC-007; [decisions/mcp-server.md](../decisions/mcp-server.md)
- **Issues / PRs:** #18

## User story

As the owner, I want Claude (Code, Desktop or a chat app) to read the app and, signed in as me, my own data, so that I can ask questions about it in a chat I already pay for. No Claude API key, no per-use cost (G4).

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

## One tool catalog

Each tool is defined **once** in `app/mcp/catalog.py` (name, description, input, and the rules that don't depend on where data lives, such as "public modules only"), and every server registers that list. Where a tool's data comes from is a `Backend`:

| Server | Backend | Reads |
|---|---|---|
| Local (`server.py`) | `LocalBackend` | the deployed app's `/api` over HTTP (`app_api`), as the signed-in user; public reads need no sign-in |

**Tools:** `health`, `list_modules`, `get_module_summary(module)` (public modules only: a module whose router requires login is listed but refused) and `get_preferences` (the caller's own `/api/me/preferences`: the example of a tool that needs sign-in).

**Adding a tool:** one function in `catalog.py` (read-only tools take `annotations=READ_ONLY`), one method on each backend (and an API route if the local side needs one), and the expected name in `tests/test_mcp.py`.

**Conventions for new tools**
- Logic lives in the module's service layer; the catalog function and backend methods only call it and shape JSON.
- Names are `verb_noun` in snake_case: `get_` and `list_` read. Read-only tools carry the MCP `readOnlyHint` annotation; anything that writes goes draft, then confirm.
- Who is calling comes only from the token, never an argument.
- A tool returns data, not advice. Its description is at most three lines.

## Acceptance criteria

<!-- Checkbox = built. New criteria go in unchecked; the code PR that builds one ticks it and notes the PR, e.g. "- [x] AC3. … (#12)". IDs never change or get reused; add new ones at the end. -->

- [x] AC1. Given `make mcp` with no `ENV`, then it stops with a usage line; with `ENV=dev|prod` it starts the stdio server for that environment. (#18)
- [x] AC2. Given `make mcp-login ENV=[env]`, when I sign in in the browser, then a token file is saved outside the repo, readable only by me; it renews silently; `make mcp-logout` removes it. (#18)
- [x] AC3. Given the local server, then public reads (`health`, module summaries) and private data (`get_preferences`) go through the deployed app's `/api`, the private ones with my token, and never straight to the database. (#18)
- [x] AC4. Given two signed-in users, then `get_preferences` returns only the caller's own. (#18)
- [x] AC5. Given the catalog, then every read-only tool carries the `readOnlyHint` annotation. (#18)
- [ ] AC6. Given the catalog, then both servers list the same tools and descriptions (a test fails otherwise).
- [ ] AC7. Given the hosted endpoint `/api/mcp` and no token, then it answers 401 pointing at the OAuth discovery document.
- [ ] AC8. Given a token from the web client, then `/api/mcp` refuses it; given a token from the MCP client, then `/api` refuses it.
- [ ] AC9. Given either server, when the chat calls `get_playbook`, then it returns the playbook Markdown and its version.
- [ ] AC10. Given the catalog, then a test fails if a tool is not named in the playbook or the playbook names a tool that is not in the catalog.
- [ ] AC11. Given a risky MCP change, then a scripted MCP client can start a fresh local server on dev, call the new tool with made-up input and a test user, and pass or fail.

## Out of scope

- Writes from chat: add them as draft, then confirm tools when a module needs one.
- A public (no sign-in) hosted endpoint.

## Open questions

-
