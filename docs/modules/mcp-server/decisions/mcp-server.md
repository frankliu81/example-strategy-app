# MCP server: decisions

Decisions worth remembering that the code can't tell you: the **why** and the **date**. Newest first. Technology choices stay in [TC-007](../../../architecture/technology-choices.md); this file holds the choices around them.

## Both servers

### 2026-12-19: one tool catalog, two backends

- **Context:** with a local and a hosted server, each defining its own tools, the lists drift.
- **Decision:** `app/mcp/catalog.py` defines every tool once and the servers register it; a `Backend` interface answers the data (in-process services for the hosted server, `app_api` over HTTP for the local one). A parity test fails if the tool lists differ. The local server stays (it is how Claude Code reaches the app, including a localhost API).
- **Why:** a new tool can't be forgotten on one side, with no plugin system (G3). Rejected: copying each new tool into both files (what drifts), generating the servers from a registry or plugin mechanism (more machinery than a few tools need), and dropping the local server for the hosted one (Claude Code can't use it with a localhost API).

## Local server

### 2026-12-18: the local server calls the deployed API as the user, never the database

- **Context:** the server runs on your machine and could read DynamoDB with your AWS login.
- **Decision:** browser Google sign-in (same Cognito pool as the web), then `/api` with the user's tokens; one environment per server, `ENV` always explicit (no default), server names carry it (`app-dev`, `app-prod`).
- **Why:** one write path, per-user separation applies, and a missing `ENV` can't send data to the wrong place. Rejected: direct DynamoDB (bypasses the checks), a long-lived API key (a secret to leak).

### 2026-12-18: `health` and public summaries ask the deployed app

- **Context:** a local `health` that reads local tables says "degraded" for a healthy deployed app when the laptop's AWS login has expired.
- **Decision:** `health` and the public module summaries read the site's `/api`, so they show what the site shows.
- **Why:** the check says something about the app, not about the laptop. Rejected: tell the user to log in again (the check would still say nothing about the app).
