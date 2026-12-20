# MCP server: decisions

Decisions worth remembering that the code can't tell you: the **why** and the **date**. Newest first. Technology choices stay in [TC-007](../../../architecture/technology-choices.md); this file holds the choices around them.

## Both servers

### 2026-12-19: one tool catalog, two backends

- **Context:** with a local and a hosted server, each defining its own tools, the lists drift.
- **Decision:** `app/mcp/catalog.py` defines every tool once and the servers register it; a `Backend` interface answers the data (in-process services for the hosted server, `app_api` over HTTP for the local one). A parity test fails if the tool lists differ. The local server stays (it is how Claude Code reaches the app, including a localhost API).
- **Why:** a new tool can't be forgotten on one side, with no plugin system (G3). Rejected: copying each new tool into both files (what drifts), generating the servers from a registry or plugin mechanism (more machinery than a few tools need), and dropping the local server for the hosted one (Claude Code can't use it with a localhost API).

### 2026-12-19: the playbook is one Markdown file returned by `get_playbook`; tool text stays short

- **Context:** a chat app keeps a connector's tool text until it is reconnected, so layout rules in descriptions or server instructions go stale silently.
- **Decision:** `app/mcp/playbook.md` (with a `version`) holds how the chat behaves; `get_playbook` returns it on both servers, read from the file each server ships. The server's instructions shrink to "call `get_playbook` first" and "confirm before any write". A test fails if a catalog tool is missing from the playbook or the playbook names one that doesn't exist.
- **Why:** a tool result is fresh on every call, so a playbook change reaches the chat without reconnecting, and one file is one place to tune. Rejected: rules in tool descriptions (stale, scattered), a generated playbook (machinery for a short file), the playbook in DynamoDB (nothing edits it at runtime), an `/api` route for the local side (a static file).

### 2026-12-19: tools follow one set of conventions

- **Decision:** logic in the module's service layer; `verb_noun` names (`get_`/`list_` read); `readOnlyHint` on reads; writes go draft, then confirm; the caller only from the token; descriptions of three lines at most, presentation in the playbook.
- **Why:** modules add tools without reopening the MCP design, and the tests catch drift. Rejected: one file or style per server (the drift the catalog fixed).

## Hosted server

### 2026-12-19: its own Cognito client with a secret, separate from the web client

- **Context:** a chat app's connector takes a client id and secret; Cognito has no dynamic client registration.
- **Decision:** a dedicated MCP client accepted only on `/api/mcp`; the web client only on `/api`; `openid email` scopes only. Full reasoning: TC-007 (2026-12-19 update).
- **Why:** a leaked connector token can't drive the website and can be revoked alone.

### 2026-12-20: risky MCP changes are checked on dev by a scripted client, not a chat

- **Context:** a chat can't be reconnected by Claude, so an automated check against a chat app is not possible.
- **Decision:** a low-risk change (a read-only tool, playbook text) is deployed and checked by hand. A risky one (a new write path, a changed stored shape) is checked on dev with a scripted MCP client that starts a fresh `make mcp ENV=dev` and calls the new tool with made-up input and a test user, then promoted. Designed, not built (AC11).
- **Why:** free, the same every run, nothing to reconnect. Rejected: checking every change on dev first (a second deploy for changes that can't touch data), and a chat app as an automated client.

## Local server

### 2026-12-18: the local server calls the deployed API as the user, never the database

- **Context:** the server runs on your machine and could read DynamoDB with your AWS login.
- **Decision:** browser Google sign-in (same Cognito pool as the web), then `/api` with the user's tokens; one environment per server, `ENV` always explicit (no default), server names carry it (`app-dev`, `app-prod`).
- **Why:** one write path, per-user separation applies, and a missing `ENV` can't send data to the wrong place. Rejected: direct DynamoDB (bypasses the checks), a long-lived API key (a secret to leak).

### 2026-12-18: `health` and public summaries ask the deployed app

- **Context:** a local `health` that reads local tables says "degraded" for a healthy deployed app when the laptop's AWS login has expired.
- **Decision:** `health` and the public module summaries read the site's `/api`, so they show what the site shows.
- **Why:** the check says something about the app, not about the laptop. Rejected: tell the user to log in again (the check would still say nothing about the app).
