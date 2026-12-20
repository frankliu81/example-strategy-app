# Backend Conventions (Python)

> **Status:** Draft v0. Filled in with the first "golden path" feature; keep it short and example-driven.

## Stack

Python + FastAPI + Pydantic · PynamoDB models over boto3 (DynamoDB, local and AWS; a shared base model adds `created_at` / `updated_at`) · pandas / pandas-ta for analytics · official MCP Python SDK · `uv` for environments · ruff (lint/format) · pyright or mypy (types) · pytest.

## Layout

```
backend/
  app/
    main.py       FastAPI app; mounts health + one router per module
    health.py     GET /api/health
    me.py         GET /api/me, per-user preferences
    openapi.py    prints the OpenAPI spec (make api-client)
    lambda_handler.py  AWS Lambda entry (Mangum); reads login settings from SSM on cold start
    core/         config (APP_ID, APP_ENV), shared DynamoDB client + table bootstrap
    modules/      one package per side-menu module (module boundary)
      macro/  index/  sector/  stock/
        router.py   thin: validation + call service
        service.py  logic for this module
    mcp/server.py MCP server (stdio): tools call the same module services as the API
    jobs/         scheduled entry points (later)
    sources/      adapters for external data APIs (later)
  tests/
```

A module grows its own `schemas.py` / `repository.py` when it needs them; shared pieces move to `core/` only once a second module uses them.

## Rules

- Routers and MCP tools contain no business logic; both call the module's `service.py`.
- Only `core/dynamodb.py` and module repositories know DynamoDB keys and table names (derived from `APP_ID` and `APP_ENV`).
- Private endpoints take `user: CurrentUser` (or the router gets `dependencies=[Depends(current_user)]`). Per-user data goes through `core/user_data.py`, which builds keys only from that verified user, never from request input.
- Every private query is scoped by the caller's user id; no repository method reads another user's partition.
- External APIs only through `sources/` adapters, with caching and rate limiting. Keep one list of every external source: what it's used for, its key (and where the key lives), plan limits and **licence terms**. Check the terms before a page shows the data, especially a public page: free plans are often personal use only.
- **Create each AWS client once and reuse it** (a cached function, as `core/dynamodb.py` does with `@lru_cache`), never `boto3.client(...)` per call: on Lambda each new client costs a few hundred milliseconds, so a page that reads 15 files that way waits seconds.
- Pydantic models for every request/response; they generate the OpenAPI spec, and `make api-client` turns that into the frontend's types (CI checks they're current).
- Pure functions for calculations and business rules, with unit tests.
- No secrets in code; settings come from env / SSM.

## Field naming

Dates end in `_on` (date only, `YYYY-MM-DD`); timestamps end in `_at` (ISO-8601 UTC).

| Field | Meaning |
|---|---|
| `market_on` | Trading day a value describes ("as of") |
| `released_on` | When the source published it (economic data with lag or revisions) |
| `created_at` | When we stored it; for live collection, also "known at" |
| `updated_at` | Last change |
| `backfilled_at` | Set only on rows loaded after the fact; null for live rows |

Backtests use only what was known at decision time: rows with `created_at` ≤ the decision time, or backfilled objective rows with `released_on` ≤ `market_on`.

## MCP server

The MCP servers share one tool catalog, `app/mcp/catalog.py` (TC-007, [mcp-server.md](../modules/mcp-server/requirements/mcp-server.md#one-tool-catalog)): `health`, `list_modules`, `get_module_summary(module)` (public modules only: a module whose router requires login is listed but refused) and `get_preferences` (the signed-in caller's own). Each tool is defined once; where its data comes from is a `Backend`. The local server (`app/mcp/server.py`, stdio) calls the **deployed app's API as the signed-in user** (`app/mcp/app_api.py`), never the database. A new module shows up automatically (it reads `app/modules/MODULES`); a new tool is one function in the catalog plus one method on each backend (a test fails if the two servers list different tools).

- **Run:** `make mcp ENV=dev|prod`. `ENV` is always explicit (without it the command stops with a usage line: Claude Desktop can't answer a prompt). It needs `WEB_URL` in `.env.[env]` (written by the deploy).
- **Sign in once per environment:** `make mcp-login ENV=prod` opens the browser (Google), then saves the token to `~/.config/[APP_ID]/mcp-[env].json` (readable only by you, outside the repo). It renews itself quietly; after about 30 days of not being used it asks you to run the command again. `make mcp-logout ENV=[env]` removes it. The Cognito web client allows `http://localhost:8765/callback` (deploy the auth stack once, `make infra-deploy ENV=[env]`).
- **Claude Code:** the repo's `.mcp.json` registers `app-dev`; Claude Code starts it when you open it in this repo (approve it the first time), then `/mcp` lists the tools.
- **Claude Desktop:** see [development.md](development.md#connect-claude-mcp) for the steps.
- **Hosted:** `/api/mcp` (`app/mcp/http.py`, tools in `app/mcp/remote.py`) is Streamable HTTP, stateless, in the API Lambda. Only access tokens from the MCP client get in (`verify_mcp_token`); anything else is a `401` whose `WWW-Authenticate` points at the discovery document. Who is calling comes from the verified token, never from a tool argument. Connect steps: [development.md](development.md#connect-a-chat-app-hosted-mcp).
- **Playbook:** `app/mcp/playbook.md` (with a `version`) says how a chat behaves with the app; `get_playbook` returns it on both servers, and a test fails if a catalog tool is missing from it or it names one that doesn't exist. Add a tool, add its line to the playbook and bump `version`.
- Tool errors use `ToolError` (Claude sees the message). Tests call the tools in-process (`tests/test_mcp.py`, `tests/test_mcp_remote.py`); the sign-in and the API calls are tested without a browser or network (`tests/test_mcp_signin.py`).
