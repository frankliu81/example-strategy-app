# example-strategy-app

A starter for AI-assisted web apps: a React **shell with module federation**, a **FastAPI** backend, **Google login** through Cognito, an **MCP server** so Claude can read the app, and AWS infrastructure as code (**CDK**), all free to run. The sample modules (Macro, Index, Sector, Stock) are placeholders for a strategy dashboard; replace them with your own.

It is also a worked example of **spec-driven development with Claude**: requirements, conventions and decisions live in the repo, every change is a small reviewed PR, and a PM can build a screen with mock data ([developer-pm.md](docs/development/developer-pm.md)).

> **Status:** app shell complete. Quick start: [development.md](docs/development/development.md#setup).

## Quick start

```
brew install uv && corepack enable
make setup        # backend, frontend and infra dependencies
make up           # DynamoDB Local + API (Swagger: http://localhost:8001/docs)
pnpm dev          # shell + modules: http://localhost:5173
```

Login needs the auth stack deployed (`make infra-deploy`, see development.md); without it the app runs logged out.

## Documentation

| Area | Doc | Purpose |
|---|---|---|
| Requirements | [goals.md](docs/requirements/goals.md) · [requirements.md](docs/requirements/requirements.md) | Why, and requirement IDs (fill in G1 and product requirements per project) |
| Architecture | [architecture.md](docs/architecture/architecture.md) · [technology-choices.md](docs/architecture/technology-choices.md) | Structure and decisions (TC entries) |
| Development | [development.md](docs/development/development.md) | Setup, running, testing, infrastructure |
| Development | [ai-workflow.md](docs/development/ai-workflow.md) | Spec → plan → PR → review → merge with Claude |
| Development | [developer-setup.md](docs/development/developer-setup.md) | Working with Claude: GitHub access, Claude in Chrome |
| Development | [developer-pm.md](docs/development/developer-pm.md) | Building UI modules as a PM, with mock data |
| Development | [backend.md](docs/development/backend.md) · [frontend.md](docs/development/frontend.md) · [code-review.md](docs/development/code-review.md) | Conventions and review checklist |
| Development | [aws-account-security.md](docs/development/aws-account-security.md) | Hardening a personal AWS account before the first deploy |
| Modules | [docs/modules/](docs/modules/README.md) | Requirements per module |
| AI agents | [CLAUDE.md](CLAUDE.md) | Entry point and hard rules for Claude |

## Repo layout

```
backend/       FastAPI API, module routers, MCP server, tests (Python, uv)
frontend/      Shell, UI modules (module federation), shared packages (pnpm)
infra/         AWS CDK stacks (TypeScript)
docs/          Requirements, architecture, development docs, module specs
scripts/       Utility scripts (privacy check, CDK outputs to .env)
context/       Private background material (gitignored, never committed)
data/          Local data: DynamoDB Local, deploy outputs (gitignored)
```

## Starting a new project from this

Change `APP_ID` (in `.env.dev` / `.env.prod`; the committed default is `example-strategy-app`), fill in G1 in goals.md, replace the sample modules with yours ([frontend.md](docs/development/frontend.md#module-contract)), and keep the workflow.
