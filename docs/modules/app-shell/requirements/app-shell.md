# App shell (walking skeleton)

- **Status:** Done, except AC13 (export/import, postponed).
- **Requirement IDs:** NAV-1, NAV-4, DAT-4, DAT-5, NFR-1, NFR-2, NFR-3, NFR-7, NFR-8, NFR-9
- **Goals:** G3, G4, G5
- **Issues / PRs:** —

## User story

As the developer (and later as a non-programmer building UI modules with Claude), I want a working, deployable shell with **no product logic yet**: side menu, login, one placeholder module per section, each backed by a simple API. Then every future feature is "fill in a module", not "build infrastructure".

## Acceptance criteria

### Frontend shell and modules

- [x] AC1. Given the app is running locally, when I open it, then I see a layout with a side menu listing **Macro, Index, Sector, Stock**, in the order defined by a module manifest.
- [x] AC2. Each menu item loads a **separately built UI module** (module federation remote) at runtime; adding a module = adding a manifest entry, not editing the shell's code.
- [x] AC3. Each module page calls its own API endpoint (e.g. `GET /api/macro/summary`) and renders the placeholder response in a card and one ECharts chart (dummy series).
- [x] AC4. A module can run **standalone** (`pnpm dev` inside the module) against either the local API or **mock data from Markdown/JSON files** in the module's `mocks/` folder.
- [x] AC5. If a module fails to load, the shell shows an error card for that module and the rest of the app keeps working.

### Auth and user separation

- [x] AC6. Macro, Index and Sector are viewable logged out. Stock requires login.
- [x] AC7. Login with **Google** via Cognito works locally (`localhost` callback); the session persists across browser restarts (refresh token). Facebook dropped for now (2026-12-01); can be added as another identity provider later.
- [x] AC8. `GET /api/me` returns the caller's user id; a test proves user A cannot read user B's items.

### Backend

- [x] AC9. FastAPI app with **one router per module** (`macro`, `index`, `sector`, `stock`) plus `me` and `health`; each module router lives in its own package (module boundary), sharing one DynamoDB access layer.
- [x] AC10. Swagger UI at `/docs`, generated from Pydantic models; the frontend client is generated from that spec.
- [x] AC11. Two DynamoDB tables (`<APP_ID>-<env>-public`, `<APP_ID>-<env>-user`) created automatically on DynamoDB Local at startup.
- [x] AC12. MCP server exposing `health` and `get_module_summary(module)`, callable from Claude Desktop/Code.
- [ ] AC13. `export` / `import` CLI round-trips both tables to CSV/JSON (TC-012). **Postponed:** build when the tables hold real data.

### Running, config, automation

- [x] AC14. `docker compose up` starts DynamoDB Local and the API; the frontend shell and modules start with one `pnpm dev` from the repo root.
- [x] AC15. **Every resource name derives from `APP_ID` and `APP_ENV`** (`-dev` / `-prod` suffix on every resource, own data folder and ports per env, TC-017); changing it (e.g. `example-strategy-app` → `my-new-app`) changes table names, page title, cookie names, etc. Frontend dev servers (Vite, ports 5173–5178) are dev-only; prod serves the built frontend.
- [x] AC16. **GitHub Actions CI** on every PR: backend (ruff, type check, pytest) and frontend (eslint, tsc, vitest, build).
- [x] AC17. A `make`/`just`-style task runner documents every command (`setup`, `dev`, `test`, `lint`, `mcp`, `infra-*`; `export` / `import` with AC13).
- [x] AC18. Zero product logic or personal data anywhere in this feature.
- [x] AC19. Given `NAV_HIDDEN_MODULES=sector` in `.env.[env]`, then Sector is missing from the side menu and its routes, and nothing else changes; unset, all modules show.
- [x] AC20. Given a phone-width screen (narrower than 900 px), then the side menu collapses into a menu button in the header that opens it as a drawer (closing after a choice), and pages, cards and charts fit the width without the page scrolling sideways.
- [x] AC21. Given the app open in a phone browser, then it can be added to the home screen: a web app manifest (name from `APP_ID`, the chart logo as icon, theme colour) and iOS home-screen tags, so it opens full screen like an app.

## Out of scope (follow-up features)

- Full AWS deployment: the frontend and login are hosted on S3 + CloudFront and the API on one Lambda with the prod DynamoDB tables (`make deploy ENV=prod`, see development.md).
- Cloudflare Tunnel (hostname from `.env.prod`): feature **app-tunnel**.
- Any real data sources or product logic.

## Decisions

- Module federation from day one (TC-015).
- MUI components; Apache ECharts for charts (TC-004).
