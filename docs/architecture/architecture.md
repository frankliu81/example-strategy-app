# Architecture

System structure, components and data flow.

> **Status:** Draft v1 (2026-11-29). Follows the *proposed* decisions in [technology-choices.md](technology-choices.md); will change if those do.

Page load speed (how to measure, and what is built in): [performance.md](performance.md).

## Overview

```
                    ┌──────────────── Frontend (React + Vite + ECharts, TS) ──────────────┐
                    │  Macro · Index · Sector · Stock                   (Cognito login)     │
                    └───────────────────────────┬──────────────────────────────────────────┘
                                                │ REST (OpenAPI)
   Claude ── MCP ──┐                            ▼
                   └──────────►  Service layer (Python: FastAPI routes / MCP tools)
                                   │                          │                    │
                                   ▼                          ▼                    ▼
                     <APP_ID>-<env>-public        <APP_ID>-<env>-user      Markdown in git
                     (shared, rebuildable)        (per-user, private)      (core definitions)
                                   ▲
                                   │ writes
                     Scheduled jobs (Python): daily refresh, intraday runs
                                   ▲
                     External data sources (free APIs)
```

| Phase | Where it runs |
|---|---|
| 0: laptop | Docker (DynamoDB Local), FastAPI + Vite dev servers, launchd jobs, Cognito (cloud, free) |
| 1: Mac as the server | Phase 0 + Cloudflare Tunnel |
| 2: AWS | CloudFront + S3 · Lambda Function URL · DynamoDB · EventBridge Scheduler · Cognito · SSM |

All resource names derive from `APP_ID` and `APP_ENV`.

## Components

_TBD in detail_: frontend, API, MCP server, jobs, domain engines, data adapters, export/import CLI. First cut in [modules/app-shell/plan.md](../modules/app-shell/plan.md).

## Frontend modules (module federation)

A **shell** (host) owns layout, side menu, auth and shared libraries. Each side-menu section (Macro, Index, Sector, Stock) is a **separately built and deployed UI module** (federated remote), registered at runtime from a manifest.

Why: it shows a pattern worth having in any growing web app. Non-programmers (PM, Biz Dev, leadership) build and deploy a new UI module with Claude Cowork, hook it into the side panel, call the backend API for data, and mock missing data with Markdown/JSON files in the module folder, without touching other modules.

- **Contract:** a module exports `{ id, title, routes, requiresAuth }`; it gets data only via the shared `module-sdk` (`useApi`, `useAuth`, mock mode).
- **Backend boundary:** one FastAPI router package per module, shared data-access layer and tables.
- **Independence:** a module builds, tests and deploys on its own; a broken module shows an error card instead of breaking the shell.

## Data model

Two DynamoDB tables, split by **who the data belongs to**:

| Table | What it holds | Notes |
|---|---|---|
| `<APP_ID>-<env>-public` | Open, shared, rebuildable data: anything login-free features need, plus a cache of external API calls (TTL) | Filled mainly by scheduled jobs; cache-aside for on-demand fetches; throttled per IP (in-app limit + Lambda concurrency cap) |
| `<APP_ID>-<env>-user` | Private data, every item partitioned by `USER#<sub>` (Cognito user id) | User separation holds by construction |

- Single-table design per table: entity type encoded in the sort key (`ACCT#…`, `WATCH#…`).
- Access is key-based: a view fires several independent `Query` calls in parallel and assembles the result in Python. No joins. Digest items (precomputed summaries) are added when a view gets slow.
- Time series are packed one item per series per year, so a lookback is a number of yearly reads.
- App entities: add them here per project (PK/SK layout per entity).

## Data flow

_TBD_

## Security and privacy

- Private data keyed by Cognito user id; every query is scoped to the caller.
- The API verifies Cognito **access tokens** (signature against the pool's public keys, issuer, expiry, `token_use`, client id); private routers depend on `current_user`. ID tokens are rejected.
- Uploaded personal files processed then discarded (or stored per user); never in git.
- Regular exports (TC-012) double as backups; essential if hosted in a nukeable account.
- Secrets (API keys) in `.env.prod` / `.env.dev` locally, Secrets Manager / SSM on AWS.
