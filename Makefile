# Every command for working on the app. ENV=dev (default) or ENV=prod: make up ENV=prod
ENV ?= dev
ENV_FILE := $(wildcard .env.$(ENV))
COMPOSE := APP_ENV=$(ENV) docker compose $(if $(ENV_FILE),--env-file $(ENV_FILE))
AWS_PROFILE ?= $(shell grep -s '^AWS_PROFILE=' .env.$(ENV) | cut -d= -f2)
CDK := cd infra && APP_ENV=$(ENV) pnpm -s cdk --profile $(AWS_PROFILE)
GOOGLE_SECRET_FILE := .secrets/google-client-secret-$(ENV)
APP_ID ?= $(or $(shell grep -s '^APP_ID=' .env.$(ENV) | cut -d= -f2),example-strategy-app)
# Hosted modules read the real API (on Lambda). DEPLOY_MOCK=true deploys sample data instead.
DEPLOY_MOCK ?= false

.PHONY: smoke test-changed help setup up down logs dev test lint install-hooks fmt api-client mcp mcp-login mcp-logout infra-synth infra-bootstrap infra-deploy deploy

help:  ## List commands
	@grep -E '^[a-z-]+:.*##' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  make %-16s %s\n", $$1, $$2}'

setup:  ## Install backend, frontend and infra dependencies
	cd backend && uv sync
	cd frontend && pnpm install
	cd infra && pnpm install

up:  ## Start DynamoDB Local and the API (Swagger: http://localhost:8001/docs in dev)
	$(COMPOSE) up -d --build

down:  ## Stop the containers (data stays in data/<env>/)
	$(COMPOSE) down

dev:  ## Start the shell (http://localhost:5173) and every UI module; needs `make up` for the API
	cd frontend && pnpm dev

logs:  ## Follow the API logs
	$(COMPOSE) logs -f api

test:  ## Run backend tests (needs `make up` for DynamoDB Local) and frontend tests
	cd backend && uv run pytest
	cd frontend && pnpm test
	cd infra && pnpm test

# The main paths end to end, through the app and its database: the entry point Lambda uses, sign-in
# and keeping users apart, and the chat's tools. Every deploy runs them first. Keep it to seconds.
SMOKE_TESTS := $(addprefix tests/test_,api.py lambda_handler.py auth.py user_separation.py mcp.py)

smoke:  ## The quick end-to-end tests every deploy runs (needs `make up`)
	cd backend && uv run pytest -q $(SMOKE_TESTS)

test-changed:  ## Run only the tests my changes can break (all of them if a shared file changed)
	cd backend && uv run python ../scripts/test-changed.py

install-hooks:  ## Run lint, tests and the privacy check before every git push (CI only runs on main)
	ln -sf ../../scripts/pre-push .git/hooks/pre-push

lint:  ## Lint, format check and type check
	cd backend && uv run ruff check . && uv run ruff format --check . && uv run pyright
	cd frontend && pnpm lint && pnpm typecheck
	cd infra && pnpm typecheck

fmt:  ## Auto-format and fix lint
	cd backend && uv run ruff format . && uv run ruff check --fix .

api-client:  ## Regenerate the frontend API types from the backend's OpenAPI spec (after API changes)
	@# APP_ID pinned to the committed default, so CI (which has no .env) generates the same file.
	cd backend && APP_ID=example-strategy-app uv run --quiet python -m app.openapi > ../frontend/packages/api-client/openapi.json
	cd frontend && pnpm -s --filter @app/api-client generate

mcp:  ## Run the MCP server over stdio: make mcp ENV=dev|prod (always explicit; Claude Desktop can't answer a prompt)
	@test "$(origin ENV)" = "command line" -a "$(ENV)" != "" || { echo "Usage: make mcp ENV=dev|prod" >&2; exit 1; }
	@cd backend && APP_ENV=$(ENV) uv run --quiet python -m app.mcp.server

mcp-login:  ## Sign the local MCP server in to the deployed app (browser, Google): make mcp-login ENV=dev|prod
	@test "$(origin ENV)" = "command line" -a "$(ENV)" != "" || { echo "Usage: make mcp-login ENV=dev|prod" >&2; exit 1; }
	@cd backend && APP_ENV=$(ENV) uv run --quiet python -m app.mcp.signin login

mcp-logout:  ## Remove the local MCP server's saved sign-in: make mcp-logout ENV=dev|prod
	@test "$(origin ENV)" = "command line" -a "$(ENV)" != "" || { echo "Usage: make mcp-logout ENV=dev|prod" >&2; exit 1; }
	@cd backend && APP_ENV=$(ENV) uv run --quiet python -m app.mcp.signin logout

infra-synth:  ## Synthesize the CDK stacks (no AWS access needed)
	cd infra && APP_ENV=$(ENV) pnpm -s cdk synth -q

infra-bootstrap:  ## One-time per account and region: CDK bootstrap (after `aws login`)
	$(CDK) bootstrap

infra-deploy:  ## Deploy the stacks for ENV; writes their outputs into .env.<env>
	@# Only CloudFront may call the API: a random secret per env, created once, never printed.
	@if ! grep -qs '^ORIGIN_SECRET=' .env.$(ENV); then \
	  echo "ORIGIN_SECRET=$$(openssl rand -hex 24)" >> .env.$(ENV) && echo "Created ORIGIN_SECRET in .env.$(ENV)"; fi
	$(CDK) deploy --all --require-approval never --outputs-file ../data/$(ENV)/cdk-outputs.json \
	  $(if $(wildcard $(GOOGLE_SECRET_FILE)),--parameters $(APP_ID)-$(ENV)-auth:GoogleClientSecret="$$(cat ../$(GOOGLE_SECRET_FILE))")
	scripts/cdk-outputs-to-env.py $(ENV)

deploy:  ## Build the frontend for ENV and deploy everything (prod: S3 + CloudFront + Cognito)
	$(MAKE) smoke
	cd frontend && APP_ENV=$(ENV) VITE_MOCK=$(DEPLOY_MOCK) pnpm -s build
	$(MAKE) infra-deploy ENV=$(ENV)
	@grep -s '^WEB_URL=' .env.$(ENV) || true
	$(MAKE) check-live ENV=$(ENV)

.PHONY: check-live
check-live:  ## Call the deployed app: page 200, /api/health 200, /api/me 401 (asks for login); deploy ends with it
	@u=$$(grep -s '^WEB_URL=' .env.$(ENV) | cut -d= -f2-); test -n "$$u" || { echo "No WEB_URL in .env.$(ENV)"; exit 1; }; \
	for want in /:200 /api/health:200 /api/me:401; do p=$${want%:*}; \
	  got=$$(curl -s -o /dev/null -m 60 --retry 2 -w '%{http_code}' "$$u$$p"); \
	  test "$$got" = "$${want#*:}" || { echo "LIVE CHECK FAILED: $$p answered $$got, expected $${want#*:} ($(ENV))"; exit 1; }; \
	done; echo "Live check passed ($(ENV))"
