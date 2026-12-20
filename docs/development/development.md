# Development

Developer setup and workflow. Related: [ai-workflow.md](ai-workflow.md) (how work flows), [developer-pm.md](developer-pm.md) (building UI as a PM), [backend.md](backend.md), [frontend.md](frontend.md), [code-review.md](code-review.md).

> **Status:** Current as of the app shell (2026-12-01); setup checked from a fresh clone.

## Coding philosophy

This is a fun hobby app. Fast and agile beats thorough and heavy.

- **Handle the main case, then iterate.** Ship the simple version that covers the common path; add edge cases when they actually show up.
- **Small changes.** A simple fix is a few lines, not a 1,000-line rewrite. If a change is growing large, stop and split it or rethink it.
- **No over-engineering.** No abstractions, layers, config options or generic frameworks until there's a second real use for them. Duplication beats the wrong abstraction.
- **Test what matters, not everything.** Unit-test the calculations and business rules that decide outcomes, and the security boundaries (user separation). A smoke test per endpoint and module is enough elsewhere. No tests for trivial getters, framework behaviour or UI layout.
- **Delete freely.** Unused code, stale docs and dead options go.
- **Readable over clever.** Plain names, short functions, comments only where the *why* isn't obvious.
- **Prefer boring, free tools** that will still work after months of neglect.

## Prerequisites

- macOS with Homebrew, Docker Desktop, Git
- `uv` (Python; it installs the pinned Python itself) and Node.js 20.19+ with pnpm via corepack (22+ recommended)
- Only for AWS: AWS CLI 2.32+ (`aws login`); for login locally, the deployed auth stack (Cognito, free). Without it the app runs logged out.
- Optional: Chrome with the Claude extension ([developer-setup.md](developer-setup.md)); `cloudflared` later, for sharing from the Mac

## Setup

One time, on a Mac:

```
git clone [repo url] && cd example-strategy-app
brew install uv           # Python tooling; installs the pinned Python (3.12) itself
corepack enable           # pnpm, for the frontend (Node 20.19+; 22+ recommended)
make setup                # backend and frontend dependencies
```

Docker Desktop must be running. `.env.dev` / `.env.prod` are optional locally: without them the dev defaults apply (`APP_ID=example-strategy-app`, API on port 8001, DynamoDB Local on 8011). See `.env.example`. Set your own `APP_ID` in `.env.dev` / `.env.prod` for a new project.

## Running locally

`make help` lists every command.

```
make up                   # DynamoDB Local + API (hot reload), dev env
make up ENV=prod          # prod env side by side (uses .env.prod)
make logs                 # follow the API logs
make down                 # stop; data stays in data/[env]/dynamodb
```

- Swagger UI: http://localhost:8001/docs · health: http://localhost:8001/api/health
- The API creates the `[APP_ID]-[env]-public` and `-user` tables on startup.
Then the UI:

```
make dev                  # shell on http://localhost:5173 + every UI module (ports 5174–5178)
pnpm dev                  # same, from the repo root
```

- Open http://localhost:5173: side menu from `frontend/shell/public/modules.manifest.json`; a module without a `url` shows "not built yet".
- Add `?mock` to any URL to read each module's `mocks/*.json` instead of the API.
- One module on its own: `cd frontend/modules/macro && pnpm dev` (API) or `pnpm dev:mock` (mocks), on its own port.
- Claude can read the app through the MCP server (`make mcp`; setup in [backend.md](backend.md#mcp-server)).

## Infrastructure (AWS CDK)

Everything in AWS is defined in `infra/` (CDK, TypeScript) and deployed with make; nothing is clicked together in the console. Names derive from `APP_ID` and `APP_ENV` like everything else.

```
aws login --profile [AWS_PROFILE]   # browser sign-in, short-lived credentials (runbook: aws-account-security.md)
make infra-bootstrap                # once per account and region
make infra-deploy                   # ENV=dev by default; outputs in data/[env]/cdk-outputs.json
make infra-synth                    # templates only, no AWS access (CI runs this)
```

Stacks so far: `[APP_ID]-[env]-auth` (Cognito user pool, Google sign-in, web client). After a deploy, `scripts/cdk-outputs-to-env.py` writes the pool's issuer, client id and sign-in domain into `.env.[env]`; restart with `make up` so the API picks them up. The Google client secret lives in `.secrets/google-client-secret-[env]` and is passed as a NoEcho parameter on deploy; CloudFormation reuses it on later deploys.

### Deploying to AWS (prod)

```
aws login --profile [AWS_PROFILE]
make deploy ENV=prod      # builds the frontend; deploys api (Lambda + DynamoDB), web (S3 + CloudFront), auth (Cognito); prints WEB_URL
```

- Needs `.env.prod` (`APP_ID`, `APP_ENV=prod`, `AWS_PROFILE`, `AWS_REGION`, `GOOGLE_CLIENT_ID`) and `.secrets/google-client-secret-prod`. The Google OAuth client must list the prod Cognito domain (`https://[APP_ID]-prod.auth.[region].amazoncognito.com`) as a JavaScript origin and `…/oauth2/idpresponse` as a redirect URI.
- Each module is served from `/modules/[id]/`; the deploy generates the production module list and `/config.json` (login settings the shell reads at startup), so one build works anywhere.
- The API is the same FastAPI app on one Lambda (`app/lambda_handler.py`, Mangum), packaged with `uv` for Linux ARM (no Docker); CloudFront routes `/api/*` to it uncached. Login settings reach it through SSM Parameter Store (`/[APP_ID]/prod/…`), written by the auth stack.
- Prod tables: provisioned 5/5 each (inside the always-free tier), point-in-time recovery on the user table, kept if the stack is deleted.
- **Only CloudFront can call the API:** the first `make deploy` for an env writes a random `ORIGIN_SECRET` into `.env.[env]`; CloudFront sends it as `x-origin-verify` and the API refuses requests without it, so the Lambda's own URL is useless on its own.
- **Dev on AWS (optional):** `make deploy ENV=dev` deploys the same stacks with `-dev` names, e.g. as the base for milestone checks (factory.md); day-to-day dev stays local. Its tables fit the free tier next to prod's (20 of 25 capacity units).
- `DEPLOY_MOCK=true make deploy ENV=prod` deploys sample data instead of the API (e.g. to test the frontend alone).

## Scheduled jobs

_TBD_: scheduled jobs (launchd locally, EventBridge on AWS) when the first feature needs one.

## Testing

```
make lint                 # ruff + pyright
make test                 # pytest; needs `make up` (DynamoDB Local), uses its own pytest-app-* tables
```

`make lint` and `make test` cover the frontend too (ESLint, tsc, Vitest). CI (`.github/workflows/ci.yml`) runs the same on every PR, plus a frontend build and DynamoDB Local as a service container; a PR that only changes `docs/` or root-level Markdown (`README.md`, `CLAUDE.md`) skips it. `scripts/privacy-check.sh` runs on every PR, docs included, in its own workflow (`privacy.yml`).

## Local data layout (gitignored)

| Path | Contents |
|---|---|
| `data/[env]/dynamodb/` | DynamoDB Local database files, one folder per env |
| `data/[env]/cdk-outputs.json` | Deployed stack outputs (user pool and client ids) |
| `data/cache/` | Local CSV/Parquet caches of static market history (e.g. 30-year backfills) |
| `data/exports/` | Table exports (CSV + JSON) from the export CLI |
| `context/` | Private background material |
| `.env.prod`, `.env.dev`, `.secrets/` | Local config per environment, API keys, tokens |

## Privacy: check before every push

The GitHub repo is **private** (free on GitHub's personal plan), but treat everything committed as if it could become public one day.

**Never commit:**

- Account numbers or identifiers, financial exports, statements, screenshots of accounts.
- Real personal or financial data of any kind.
- Tokens, API keys, passwords, private keys, `.env.*` contents.
- Anything under `context/`, `data/`, `.secrets/`.
- People's names, company or product names, personal account handles; deployment hostnames and account ids go in `.env.prod` / `.env.dev`.

Sample data in tests and mocks is made up (or uses obviously fake values).

**Before every push**, Claude (or I) runs:

```
scripts/privacy-check.sh          # compares against origin/main
```

It blocks forbidden paths, common token formats, and any regex listed in **`.secrets/private-patterns.txt`** (gitignored, one pattern per line). That file is where my account numbers and other personal markers go, so the check knows what to look for without the patterns themselves ever being committed. A CI version runs on every PR once CI exists.

## Environments: dev and prod

Two environments side by side (TC-017): **prod** (real data, `.env.prod`) and **dev** (samples or a copy of prod, `.env.dev`). Every resource carries a `-prod` or `-dev` suffix, and each env has its own data folder and ports. Claude works in dev by default. Copy prod → dev with export/import; never the other way.

## Backup and recovery

**Code** lives in GitHub. Non-git data (`data/`, `context/`, `.secrets/`, `.env.*`) is yours to back up, e.g. to a private cloud-drive folder; keep `.secrets/` and the env files private.

**Rebuild after losing the laptop:** clone the repo → install Google Drive for desktop → copy `dev/` (`context/`, `.secrets/`, `.env.prod`, `.env.dev`) back into the repo → run **Set up sync** and point it at the existing folder → `docker compose up` → (if needed) import from `data/exports/`.

## Sharing from the Mac

Named Cloudflare Tunnel; hostname from `TUNNEL_HOSTNAME` in `.env.prod` (TC-013). _Setup steps TBD._
