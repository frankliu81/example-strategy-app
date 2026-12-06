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

`app/mcp/server.py` lets Claude read the app through the same services as the API (TC-007). Tools: `health`, `list_modules`, `get_module_summary(module)`. It runs locally over stdio and serves **public modules only**: a module whose router requires login is listed but refused, because a local MCP client has no user login. A new module shows up automatically (it reads `app/modules/MODULES`).

- **Run:** `make mcp` (needs `make up` for DynamoDB Local).
- **Claude Code:** the repo's `.mcp.json` registers it as `app`; approve it when Claude Code asks, then `/mcp` lists the tools.
- **Claude Desktop:** Settings → Developer → Edit Config, add under `mcpServers`:

  ```json
  "app": { "command": "make", "args": ["-s", "-C", "/path/to/repo", "mcp"] }
  ```

  then restart Claude Desktop and ask e.g. "What does the Macro module say?".
- Tool errors use `ToolError` (Claude sees the message). Tests call the tools in-process (`tests/test_mcp.py`).

