# Technology Choices

Technology decisions (**TC**): options considered, the choice, and why. Add new entries with the next number; update an entry with a dated note rather than rewriting it.

Decisions start as **Proposed** and become **Accepted** once confirmed.

> **Status:** Draft v3 (2026-11-29). Free-tier figures checked 2026-11-29; re-check before deploying (AWS changed its free tier for accounts created after 2025-07-15).

## Summary

| # | Area | Decision | Status |
|---|---|---|---|
| TC-001 | Deployment path | Local-first on the Mac (Mac is the server) → AWS serverless with CDK | Accepted |
| TC-002 | Data storage | **DynamoDB everywhere** (DynamoDB Local in Docker → AWS); Markdown in git for hand-written definitions | Accepted |
| TC-003 | Backend language | **Python** (FastAPI) for API, analytics, jobs and MCP | Accepted |
| TC-004 | Frontend, charts, infra | **TypeScript**: React + Vite, **MUI**, **Apache ECharts**, CDK | Accepted |
| TC-005 | Authentication | **Cognito** with Google from day one (Facebook dropped for now) | Accepted |
| TC-006 | API docs and client | FastAPI OpenAPI → Swagger UI; generated TS client | Proposed |
| TC-007 | MCP server | Python MCP SDK over the same service layer; local server signs in to the deployed app | Accepted |
| TC-008 | Scheduling | launchd on the Mac → EventBridge Scheduler + Lambda | Proposed |
| TC-009 | AI integration | Claude via MCP first; per-use API calls only where needed | Open |
| TC-010 | Hosting account | Local first; your own AWS account in the always-free tier with budget alerts | Accepted |
| TC-011 | Renameable deployment | One `APP_ID` key drives every resource name | Accepted |
| TC-012 | Backup / portability | Export CLI (CSV + JSON) and re-import (postponed); non-git data backed up to a private cloud-drive folder | Accepted |
| TC-013 | Sharing from the Mac | Named Cloudflare Tunnel on a subdomain you own (hostname in `.env.prod`) | Accepted |
| TC-014 | Work tracking | Feature specs in Markdown; GitHub Issues optional; no Jira | Accepted |
| TC-015 | Frontend modularity | Shell + module federation remotes, runtime manifest, from day one | Accepted |
| TC-016 | Mock data | Modules can run on Markdown/JSON mocks in their own `mocks/` folder | Accepted |
| TC-017 | Environments | `APP_ENV` = `dev` / `prod`; every resource suffixed `-dev` / `-prod`; `.env.dev` / `.env.prod` | Accepted |
| TC-018 | Software factory | Bounded runs of one agent over a Markdown backlog, under usage caps; never merges or deploys | Accepted |
| TC-019 | Local AWS emulator | AWS's `aws-emulator` for S3, SSM and Lambda; DynamoDB stays on DynamoDB Local | Proposed |

---

## TC-001: Deployment path

- **Status:** Accepted
- **Decision:** Build local-first with the same building blocks as the AWS target.
  - **Phase 0: laptop.** Docker Compose runs DynamoDB Local; FastAPI + Vite dev servers; launchd runs scheduled jobs. Only Cognito lives in the cloud (free).
  - **Phase 1: the Mac as the web server.** Same as Phase 0, exposed via Cloudflare Tunnel (TC-013). Works while the Mac is on.
  - **Phase 2: AWS.** CloudFront + S3 (frontend) · **Lambda Function URL** behind CloudFront (API; avoids API Gateway, whose free tier expires after 12 months) · DynamoDB · EventBridge Scheduler · Cognito · SSM Parameter Store for secrets.
- **Consequences:** Storage access goes through a thin repository layer so the endpoint (local vs. AWS) is just config.

## TC-002: Data storage: DynamoDB everywhere

- **Status:** Accepted (2026-11-29). Also a deliberate learning goal: I know Postgres/pgAdmin well and want to learn DynamoDB properly.
- **Context:** I want one storage technology. Postgres is attractive locally but means paying for RDS in the cloud. Time-series data is the only data that doesn't obviously fit a key-value store.
- **Options considered:**

  | Option | Verdict |
  |---|---|
  | Postgres everywhere | Great locally; cloud means RDS ($) or Aurora Serverless v2 (pauses to 0, ~15 s wake-up, storage billed) or Aurora DSQL (free tier, 1 GB, no FKs). Not chosen. |
  | **Postgres locally, DynamoDB later, behind one interface** | Possible: a repository with key-value access patterns, backed by a Postgres table of `(pk, sk, data jsonb)` that mimics DynamoDB. But it's a second adapter to maintain, and SQL invites joins that won't port. Not seamless in practice. Not chosen. |
  | Hybrid (Parquet + DynamoDB + Markdown) | Best fit per data type, but three technologies. Superseded by the wish to simplify. |
  | **DynamoDB everywhere (+ Markdown in git for hand-written definitions)** | One technology; DynamoDB Local in Docker gives the same early-2000s "Mac is the server" setup; nearly $0 at rest on AWS. **Chosen.** |

- **Time series:** packed one item per series per year (well under the 400 KB item limit), so a lookback is a number of yearly reads.
- **Cost at rest on AWS:** storage $0.25/GB-month beyond the always-free 25 GB. A few GB costs $0.
- **DynamoDB Local:** stores data in a local file; meant for development, fine for one user in Phases 0–1. Back it up with TC-012.

## TC-003: Backend language: Python

- **Status:** Accepted
- **Rationale:** The investing ecosystem lives here: pandas/NumPy/SciPy/statsmodels; indicators (pandas-ta, TA-Lib: 200-day MA, RSI etc. in one line); backtesting (vectorbt, backtesting.py); options math (py_vollib); data clients (yfinance, fredapi, EDGAR tools). FastAPI generates OpenAPI/Swagger from type hints (Pydantic plays the role zod plays in TypeScript). The official MCP Python SDK is mature.
- **Runtime on AWS:** FastAPI on Lambda via Mangum (the same pattern as serverless-express for Node); container image for pandas-heavy jobs.

## TC-004: Frontend, charts and infra: TypeScript

- **Status:** Accepted
- **Decision:** React + Vite + TypeScript. **MUI** as the component library (familiar from work; cross-learning). Vite replaces Webpack (and Create React App) for frontends: a dev server with near-instant hot reload, and production builds via Rollup. Our SaaS product's backends still bundle NestJS Lambdas with Webpack; the backend here is Python, so no bundler is needed there. **Apache ECharts** for charts (Apache 2.0 licence, free; candlesticks, volume, heatmaps built in). Highcharts rejected because it needs a paid licence. Infra in **CDK (TypeScript)**, reusing patterns from work.

## TC-005: Authentication: Cognito

- **Status:** Accepted
- **Decision:** Cognito user pool (Essentials/Lite tier: 10,000 MAU always free) with Google. Used from Phase 0; refresh tokens keep users logged in. Public routes need no auth.
- **Update (2026-12-01):** Facebook dropped for now (owner's call; Google covers the users). Defined in `infra/` (CDK); adding another provider later is one more identity provider in the auth stack.
- **Note:** OAuth callback URLs must be stable. `localhost` works for Phase 0, but Phase 1 sharing needs a **fixed hostname** (named tunnel on a domain), not a random quick-tunnel URL.

## TC-006: API docs and client

- **Status:** Proposed
- **Decision:** FastAPI's OpenAPI at `/docs` (Swagger UI); TypeScript client generated from the spec.

## TC-007: MCP server

- **Status:** Accepted
- **Decision:** Python MCP server exposing the app's reads (and later writes), calling the same service layer as the API. Local over stdio first.
- **Update (2026-12-18, the local server):** private data never goes straight to the database from the local server. It signs in to the deployed app (browser login with the same Cognito pool and Google as the web app: authorization code with PKCE on a localhost redirect, reusing the web client; tokens in a private file outside the repo, `make mcp-login ENV=[env]`) and calls the app's `/api` with the user's tokens, so per-user separation applies as for the web. Every tool is defined once in a shared catalog (`app/mcp/catalog.py`) and a `Backend` answers where its data comes from, so the local and a hosted server offer the same tools. Read-only tools carry `readOnlyHint`. A hosted server reuses the sign-in design with its own client.
- **Update (2026-12-19, the hosted server):** the hosted MCP endpoint is `/api/mcp` in the existing API Lambda behind CloudFront (Streamable HTTP, stateless, JSON replies; a session manager per request because the Lambda has no lifespan). It has its own Cognito app client **with a secret** (a chat app's connector takes a client id and secret; Cognito has no dynamic client registration), separate from the web client: the endpoint accepts only that client's access tokens, and `/api` accepts only the web client's. The site is registered as an RFC 8707 resource server, so a token that names its audience must name this endpoint. The OAuth discovery documents (`/.well-known/oauth-protected-resource/api/mcp` and `/.well-known/oauth-authorization-server`) are static JSON in the site bucket pointing at Cognito's own authorize and token endpoints (Cognito's metadata omits S256). The client gets `openid` and `email` scopes only, never `aws.cognito.signin.user.admin`. The tools are the shared catalog answered from the services in process. The playbook (`app/mcp/playbook.md`) is returned by `get_playbook` on both servers. No new paid service.

## TC-008: Scheduling

- **Status:** Proposed
- **Decision:** Jobs are Python entry points. Phase 0–1: launchd, plus a catch-up run when the Mac wakes. Phase 2: EventBridge Scheduler → Lambda.

## TC-009: AI integration

- **Status:** Open
- **Leaning:** Claude via MCP ($0 extra). Per-use API calls only for unattended features (e.g. screenshot parsing) if cents per use is OK.

## TC-010: Hosting account

- **Status:** Accepted (2026-11-29)
- **Decision:** Where things run:
  - **Your own AWS account** (hardened with [aws-account-security.md](../development/aws-account-security.md)) inside the always-free tier, with **$1 / $5 budget alerts**.
  - **Local first:** everything runs on the Mac; only Cognito lives in the cloud until you deploy more.
- **Why:** personal data stays in an account you control; TC-011 makes a second deployment (e.g. a demo with sample data) one key away.
- **Rules to stay in the always-free tier (own account):**
  - DynamoDB in **provisioned** mode, ≤25 RCU and ≤25 WCU in total across all tables and indexes (the always-free tier covers provisioned capacity only), ≤25 GB storage. Briefly switch to on-demand for big one-off backfills (cents).
  - Lambda: 1M requests + 400k GB-seconds/month always free. **Function URL instead of API Gateway.**
  - CloudFront: 1 TB out + 10M requests/month always free.
  - Cognito: 10k MAU free.
  - **SSM Parameter Store** (standard, free) instead of Secrets Manager; AWS-owned encryption keys instead of customer KMS keys.
  - No VPC/NAT gateway, no RDS, no always-on containers, no WAF; short CloudWatch log retention.
  - S3 for the frontend bundle costs cents; the budget alert catches anything unexpected.

## TC-011: Renameable deployment (`APP_ID`)

- **Status:** Accepted (2026-11-29)
- **Decision:** A single `APP_ID` (CDK context / `.env.<env>`) prefixes everything: stack names, table names, S3 buckets (plus account id for global uniqueness), Cognito domain prefix, SSM paths, log groups, frontend title. Default `example-strategy-app`; a new project or deployment changes that one value. Combined with `APP_ENV` (TC-017): names are `<APP_ID>-<env>-…`. No names hard-coded anywhere else. Moving data between deployments uses TC-012.

## TC-012: Backup and portability

- **Status:** Accepted (2026-11-29)
- **Decision:** A CLI (`[app] export` / `[app] import`) dumps every table to a dated folder: one CSV per entity type (packed series expanded into rows), JSON for nested fields, plus a manifest. Import re-ingests into any `APP_ID`, locally or on AWS. Used for moving data between environments and deployments. Postponed until the tables hold real data.
- **Backup:** non-git data (`data/`, `context/`, `.secrets/`, `.env.*`) is copied to a private cloud-drive folder; GitHub (code) + that folder rebuilds the app on a new laptop. See [development.md](../development/development.md#backup-and-recovery).

## TC-013: Sharing from the Mac (Cloudflare Tunnel)

- **Status:** Accepted (2026-11-29)
- **Facts:** Cloudflare Tunnel is free. A **quick tunnel** needs no account or domain but gives a random `trycloudflare.com` URL (testing only). A **named tunnel** is free but needs a domain on Cloudflare DNS.
- **Decision:** Named tunnel on a subdomain of a domain you already manage in Cloudflare (no charge). The hostname lives in `.env.prod` (`TUNNEL_HOSTNAME`), never in git.
- **Setup note:** a **locally-managed tunnel** (`cloudflared tunnel login` → `create` → `route dns`) works without onboarding Cloudflare Zero Trust.

## TC-014: Work tracking: Markdown specs, Issues optional, no Jira

- **Status:** Accepted (2026-11-29)
- **Decision:** Features are defined in `docs/modules/<module>/requirements/<module>.md` and implemented from there; the spec's status and PR links record completion. GitHub Issues only for requests from others, bugs or follow-ups. No Jira. See [ai-workflow.md](../development/ai-workflow.md#tracking-work-no-jira-issues-optional).

## TC-015: Frontend modularity: module federation

- **Status:** Accepted (2026-11-29), from day one
- **Context:** Show how independent UI modules can be built and deployed by non-programmers with Claude, each module separately built, without retrofitting boundaries later.
- **Options:** (1) single app with in-repo module folders; (2) **module federation** with a runtime manifest; (3) iframes / micro-frontend frameworks (single-spa).
- **Decision:** Option 2 with `@module-federation/vite` (Module Federation 2.0). Fallback: same module contract imported at build time.
- **Consequences:** a pnpm workspace with shell, modules and shared packages; shared singletons must be configured carefully; each module deploys to its own static path.

## TC-016: Mock data in Markdown/JSON

- **Status:** Accepted (2026-11-29). PM workflow: [developer-pm.md](../development/developer-pm.md)
- **Decision:** `module-sdk` has a mock mode that serves a module's API calls from `mocks/*.md` (YAML front matter or Markdown tables) and `*.json` in the module folder, so new screens can be designed before backend data exists, and real and mock data can be mixed per endpoint.

## TC-017: Environments: dev and prod

- **Status:** Accepted (2026-11-29)
- **Context:** Even running locally I want a stable prod instance with real data and a dev instance Claude can break freely. No multi-account AWS setup.
- **Decision:** One setting, **`APP_ENV`** = `dev` | `prod` (the common convention).
  - **Every resource name carries its environment, prod included:** `<APP_ID>-prod-public`, `<APP_ID>-dev-public`, Cognito pools, stacks, buckets, log groups, SSM paths. An unlabeled resource is then always a bug, never a guess about whether it's prod.
  - **Exceptions (user-facing):** the prod tunnel hostname and URLs have no suffix (`<APP_ID>.<domain>`); dev would be `<APP_ID>-dev.<domain>` if ever needed. The page title is plain in prod and shows a DEV badge in dev.
  - **Config:** `.env.prod` and `.env.dev`, both gitignored; `.env.example` lists the keys with placeholders.
  - **Locally:** separate DynamoDB Local data folders (`data/prod/`, `data/dev/`) and ports, so both run at once. On AWS: the same stacks for both envs in one account (`make deploy ENV=dev`); day-to-day dev stays local.
  - **Data flows one way:** prod → dev (export/import, or sample data). Never dev → prod. Backups (TC-012) cover prod; dev is disposable.
  - **Default for development is dev.** Claude works against dev unless told otherwise.

## TC-018: Software factory

- **Status:** Accepted. Extends TC-014 (work tracking).
- **Context:** Typing "push, merge, deploy" for every step doesn't scale. The usual advice from people running agent-driven "software factories": a backlog, written guardrails, a Definition of Done per task, and a loop. Constraints: no new paid service, the Claude plan's 5-hour and weekly usage must not run out, and design stays with a human.
- **Options:**

  | Option | Verdict |
  |---|---|
  | Chat-driven work with manual PR review | Safe and cheap, but the owner is the bottleneck. Still how design work happens. |
  | Unattended all-day runs with sub-agent audit loops | Burns tokens undirected; no design check-ins. Not chosen. |
  | **Bounded runs of a single agent over a Markdown backlog, under usage caps** | No new cost; fits the spec-per-module workflow. **Chosen.** |
  | GitHub Issues or Jira as the backlog | Specs with AC checkboxes already are the backlog (TC-014). Not chosen. |

- **Decision:** see [factory.md](../factory/factory.md): usage caps the owner enforces, runs of 15 to 30 minutes with a task cap, stop conditions, one review per task, up to 3 open PRs without conflicts, the factory commits, pushes and opens PRs but never merges or deploys, a design check-in every 3 merged code PRs, and an attempts log so bad ideas aren't retried. A chat follows the same rules; only who says push differs. Emulators before real AWS (TC-019).
- **Consequences:** more PRs to review, so each starts with a Reviewer brief. Claude can't read usage, so the owner watches the meter and stops a run that climbs too fast. The guardrails grow from review comments.

## TC-019: Local AWS emulator

- **Status:** Proposed. Extends TC-002 and TC-018.
- **Context:** The factory needs cheap, fast loops that never touch real AWS. DynamoDB Local covers only the data layer.
- **Option:** [`aws/aws-emulator`](https://github.com/aws/aws-emulator): AWS's own local emulator (CC0 licence, no fee, no AWS account), one HTTPS endpoint for many services. Not for production or security testing.
- **Findings from a spike (Apple silicon, Docker):**
  - No prebuilt image: build one on `amazonlinux:2023-minimal` from AWS's RPM; run with 2 GB memory on `127.0.0.1:9297`. It writes credentials and a CA certificate to the mounted `$HOME/.aws/emulator/9297/`.
  - **Telemetry is on by default**; set `EMULATOR_TELEMETRY=off`.
  - **It checks request signatures**: pass its key pair as `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` and its `ca.pem` as `AWS_CA_BUNDLE`.
  - S3, SSM and DynamoDB calls worked; the backend test suite passed against its DynamoDB. Unlike DynamoDB Local, a new table takes a moment to go ACTIVE, so `ensure_tables()` waits for it (also right for real AWS).
- **Decision (hybrid):** keep DynamoDB Local for the data layer; use the emulator only for what has no local stand-in: S3, SSM and Lambda (point them at it with `AWS_ENDPOINT_URL_S3` / `AWS_ENDPOINT_URL_SSM`). CDK deploys worked in the spike, but nothing depends on them. Add the container only when a task needs it (G3), with a `make` target and compose service, and pin a release: the project is new and changes often.

## Appendix: decisions in short

| Decision | Short why |
|---|---|
| Run locally first; Mac as the server | Free (G4); learn and iterate fast |
| DynamoDB for everything (Local in Docker → AWS) | One technology, ~$0 at rest, serverless fit; learning goal |
| Two tables: public vs. user | Throttle open features; user separation by construction |
| Python + FastAPI backend | Strong data/analytics ecosystem; Swagger for free; MCP SDK |
| React + Vite + MUI, TypeScript | Familiar from work; Vite replaces Webpack |
| Apache ECharts, not Highcharts | Free (Apache 2.0) |
| Module federation from day one | Cheapest now; showcases independent UI modules |
| Markdown/JSON mocks per module | PMs design screens before the backend exists |
| Cognito with Google from day one | Free 10k MAU; familiar from work; no auth migration later |
| CDK in TypeScript | Reuse patterns from work |
| `APP_ID` drives every name | Rename or add a deployment with one key |
| Own AWS account rules: provisioned DynamoDB, Lambda Function URL, SSM, no NAT, $0 budget alert | Stay inside the always-free tier |
| Named Cloudflare Tunnel on a subdomain you own, hostname kept in `.env.prod` | Free; stable URL for Cognito; set up after the app shell |
| Dev and prod side by side via `APP_ENV` (`-dev` / `-prod` on every resource), one account | Simple; real data stays in prod, dev gets copies or samples |
| Export/import + cloud-drive backups | GitHub (code) + drive (data) rebuilds everything |
| Markdown feature specs; GitHub Issues optional; no Jira | Simple; PRs link to specs |
| Spec → plan → PR → CI → review workflow, automated in levels | Toward full AI-driven development |
