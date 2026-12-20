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
- Claude can read the app through the MCP server: see [Connect Claude (MCP)](#connect-claude-mcp) below.

## Connect Claude (MCP)

The local MCP server lets Claude read the app and, once you sign in, your own data ([backend.md](backend.md#mcp-server) has the design). It talks to a **deployed** app, so deploy first (`make deploy ENV=dev`, which writes `WEB_URL` and the sign-in settings to `.env.dev`). `ENV` is always explicit: `dev` or `prod`.

1. **Deploy the auth stack once** so the sign-in callback exists: `make infra-deploy ENV=dev` (and `prod`).
2. **Sign in once per environment:** `make mcp-login ENV=dev`. The browser opens Google; when it says "Signed in", the token is saved to `~/.config/[APP_ID]/mcp-dev.json` (readable only by you, outside the repo). It renews itself; after about 30 days unused, run the command again. `make mcp-logout ENV=dev` removes it.
3. **Add the server to Claude:**
   - **Claude Code, inside this repo:** nothing to add. The repo's `.mcp.json` registers `app-dev`. Claude Code starts it whenever you open it in this repo (the file belongs to the project), after you approve it the first time; `/mcp` lists the tools. Approving only starts the server; it does not sign in, so do step 2 first, otherwise `get_preferences` answers "Not signed in: run `make mcp-login ENV=dev`".
   - **Claude Desktop:** open Settings, search for "MCP" (it sits under Developer or "Local MCP servers" depending on the version), choose **Edit config**, and add this under `mcpServers`, with `[path to this repo]` being the folder you cloned:

     ```json
     "app-dev": {
       "command": "make",
       "args": ["-s", "-C", "[path to this repo]", "mcp", "ENV=dev"],
       "env": { "PATH": "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin" }
     }
     ```

     The `env` line matters: Claude Desktop starts with a short `PATH`, and `make` needs to find `uv` (`which uv` shows where it is; use that folder). Restart Claude Desktop. Add a second entry named `app-prod` with `"ENV=prod"` for prod.
4. **Try it:** ask "list the app's modules", then "what are my preferences?".

**What runs where, in short**

An **MCP server** is a program that offers tools (here `get_module_summary`) to Claude, which is the MCP client. The same program can run in two places, and what changes is how Claude reaches it:

- **Local:** the program runs on your machine. Claude starts it itself, from the command in its config, and talks to it through the program's standard input and output. There is no address.
- **Hosted:** the program runs in AWS. Claude does not start it; it is already running. You paste its **URL** into Claude's connectors (or another chat app's; see [Connect a chat app](#connect-a-chat-app-hosted-mcp)), and Claude reaches it over the internet. The URL is only the *address* of the program, like a phone number is the address of a person.

Either way the MCP server then gets data from the app. The local one does it by calling the app's API as you. `ENV=dev` or `ENV=prod` picks which deployed app the local server calls.

**Think of a TV remote.** You, pressing the buttons, are Claude. The **remote** is the MCP server, the program that offers the buttons. The **TV** is the app and its data in AWS. A local server is a remote lying on your couch; a hosted server is a remote kept in the cloud that you reach by its URL. The remote holds no picture of its own: each press is sent to the TV. The dev and prod entries run the same code, from whatever branch the repo folder has checked out; only `ENV` differs, which picks the app's address, the login pool and the token file.

**What rebuilds the local MCP server when code changes? Nothing.** There is no build step: `make mcp` runs the Python source directly with [uv](https://docs.astral.sh/uv/) (a fast Python runner that installs the dependencies listed in `backend/` on first use). The program reads the code once, when it starts, and keeps that version until it stops. After editing anything under `backend/app/` that the server uses, restart it: reconnect it in Claude Code's `/mcp`, or quit and reopen Claude Desktop. Deploying (`make deploy`) never changes the local server; it only updates the app in AWS that the server calls, so a change to both needs both: deploy, then restart the server.

Three pieces, then: **the app** (web and API in AWS, as dev and prod), **the local MCP server** (a program on your machine), and **your login for it** (`make mcp-login`, a token file in your home folder).

| Question | Claude Desktop | Claude Code |
|---|---|---|
| Which servers start? | **Every** entry in `claude_desktop_config.json`: dev and prod both run, side by side, each with the same tool names. Keep the prod entry out of the file until you want it, so there is nothing to mix up | **Every** entry in the repo's `.mcp.json` that you approved (today only `app-dev`). `/mcp` shows each server and lets you enable or disable it |
| When does it start? | When the app opens. After editing the config, quit and reopen | When a session starts in a folder that has `.mcp.json` (this repo) |
| I changed `.mcp.json` or approved a server in a running session. How do I get it? | n/a | Open `/mcp` and reconnect or enable the server there (it has no form for adding one; new ones come from the file or from `claude mcp add` in a terminal). If it still isn't listed, resume the same conversation in a new process (`claude --continue`): the history stays, and the servers are read again |
| Where do I run `make mcp-login ENV=dev`? | In any normal terminal, in this repo. Not inside Claude | The same |
| Does one login cover both? | Yes: one token file per environment, shared by both apps. Dev and prod are separate logins | Same file |
| What if I forgot to log in? | The tool fails with "Not signed in: run `make mcp-login ENV=dev`" and Claude tells you the command. Nothing fails silently, and no browser pops up | Same |

Running `make mcp ENV=dev` by hand starts the same server, but a server like this talks over its standard input and output, so nothing can connect to it afterwards. It is only a quick check that it starts without an error (for example `uv` not found, or a missing `ENV`). To try the tools interactively, use the MCP Inspector (`npx @modelcontextprotocol/inspector make -s mcp ENV=dev`), which starts the server itself and gives you a page to call the tools; the tests in `tests/test_mcp*.py` call the tools in code.

For prod, add `"app-prod": { "command": "make", "args": ["-s", "mcp", "ENV=prod"] }` next to `app-dev` in `.mcp.json` (or just in your own Claude Code scope), and the same entry with `ENV=prod` to Claude Desktop's config.

### Connect a chat app (hosted MCP)

The hosted server lives at your site's address plus `/api/mcp` (a chat app needs an `https` URL; the site's CloudFront address is one). The chat apps differ in where you paste it; the sign-in is the same.

1. Deploy the auth stack so the site has its own MCP client: `make infra-deploy ENV=dev` (it writes `COGNITO_MCP_CLIENT_ID` to `.env.dev`).
2. `make mcp-client ENV=dev` prints the client id and secret (read from Cognito, never stored in the repo).
3. Add the connector. In a **Claude connector** (Claude on the web or desktop: Settings, Connectors, add a custom connector), paste `[WEB_URL]/api/mcp`, open the advanced settings and paste the client id and secret, then sign in with Google. In **Claude Code**, from a terminal: `claude mcp add --transport http app-hosted-dev [WEB_URL]/api/mcp --client-id [id] --client-secret --callback-port 8766`, then sign in from `/mcp`. Other chat apps that take a URL, client id and secret work the same way; **Gemini** (Developer Mode: `gemini.google.com/devmode`, **Create new**, **Show more**) is one example.
4. Some apps use a redirect address that depends on the server URL (Gemini shows it behind a **Copy redirect URI** button once the URL is typed). Put it in `MCP_CALLBACK_URLS` in `.env.dev` (comma-separated) and run `make infra-deploy ENV=dev` again. Prod has no MCP client until this is set.
5. Try `get_playbook`, then `list_modules`.

A chat app reads a server's tool list, tool text and instructions **once, when it connects**; anything a tool *returns* is fresh on every call. So reconnect only when a tool was added, removed or reworded; a change to the data or logic behind a tool, or to the playbook text, needs only a deploy.

If something fails: "Not signed in" means run `make mcp-login ENV=[env]`; "port 8765 is busy" means close whatever holds it and retry; `make mcp` with no `ENV` prints a usage line on purpose.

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
