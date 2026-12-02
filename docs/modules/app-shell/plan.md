# App shell: implementation plan

> **Status:** Approved 2026-11-29.

## Repo layout

```
backend/                     Python (uv)
  app/
    main.py                  FastAPI app, mounts module routers
    core/                    config (APP_ID), auth (Cognito JWT), dynamodb client, table bootstrap
    modules/
      macro/  index/  sector/  stock/
        router.py  service.py  schemas.py
    mcp/server.py
    cli.py                   export / import
  tests/
frontend/                    pnpm workspace
  shell/                     host app: layout, side menu, auth, module loader
    public/modules.manifest.json   module id, title, order, auth required, remote URL
  modules/
    macro/  index/  sector/  stock/
      src/  mocks/  vite.config.ts
  packages/
    ui/                      shared components (card, chart wrapper, read badge)
    api-client/              generated from OpenAPI
    module-sdk/              contract a module implements + helpers (auth, api, mock loader)
docker-compose.yml           dynamodb-local, api (later: cloudflared)
.github/workflows/ci.yml
justfile (or Makefile)
```

## Module contract (the thing PMs / Biz Dev build against)

A module is a federated remote that exposes one entry:

```ts
export default {
  id: 'macro',
  title: 'Macro',
  App: MacroPage,         // rendered under /macro/*; may use <Routes> for sub-pages
  requiresAuth: false,
} satisfies ModuleDefinition;
```

- The shell reads `shell/public/modules.manifest.json` at runtime, registers remotes, builds the side menu, and mounts each module's routes.
- Shared singletons (React, router, ECharts, the api-client, the auth context) come from the shell, so modules stay small and consistent.
- A module talks to data only through `module-sdk` (`useApi()`, `useAuth()`), which can switch to **mock mode**: it reads `mocks/*.md` (YAML front matter or Markdown tables) / `*.json` from the module folder. That's how someone designs a new screen before the backend exists.

## Technology

- **Module federation:** `@module-federation/vite` (Module Federation 2.0) on Vite, with runtime remote registration from the manifest.
- Locally, each remote is served by its own Vite dev server (ports from the manifest); production builds are static files (S3/CloudFront later, one path per module).
- UI: MUI; charts: Apache ECharts (shared wrapper in `packages/ui`).
- Auth: Cognito Hosted UI / managed login via `oidc-client-ts` + `react-oidc-context`.
- Backend: FastAPI, Pydantic, boto3; pytest with DynamoDB Local; `uv`; ruff; pyright.
- MCP: official Python SDK, stdio.

## Why module federation from day one

Retrofitting module boundaries into a single web client later is expensive. The shell has almost no features yet, so the cost of starting federated is lowest today, and the walking skeleton proves the pattern (and the non-programmer workflow) end to end. Fallback if the tooling fights us: keep the same module contract but import modules at build time; switching back to federation later is then mostly config.

## Steps (each a PR)

1. Backend skeleton: config/APP_ID, tables bootstrap, health + module routers, Swagger, tests, docker compose, CI (backend).
2. Frontend workspace: shell + module-sdk + ui + one federated module (macro) end to end with mock mode; CI (frontend).
3. Remaining four modules from the macro template.
4. Cognito (Google) login, `/api/me`, public vs. private routes, user-separation test. Split into 4a: `infra/` CDK auth stack, deployed (us-west-2); 4b: backend token check, `/api/me`, private endpoints, user-separation test; 4c: frontend login and route guards.
5. MCP server (local stdio, public modules). Export/import CLI postponed until the tables hold real data (AC13).
6. Docs: development.md setup steps (checked from a fresh clone), backend.md / frontend.md conventions from the real code, the PM guide (developer-pm.md) rewritten as a "how to add a UI module" guide for non-programmers.

## Manual steps for the owner (one-time)

- Create a Google OAuth client (Google Cloud console) for the Cognito user pool.
- Cognito dev user pool: Claude creates it with CDK (`make infra-deploy`) in your AWS account once you're signed in with `aws login`.
