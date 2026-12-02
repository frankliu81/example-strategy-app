# Building UI Features as a PM (with Claude)

How a PM, Biz Dev or anyone non-technical builds a new screen or a whole new module, using the real backend where it exists and **mock data** where it doesn't. You describe; Claude builds; you look at it in the browser and iterate.

> **Status:** Current as of the app shell (2026-12-01). Recipes A–C work today; D (demo sandbox) needs the AWS deploy feature and is not built yet.

> **For Claude:** a PM or Biz Dev person has pointed you at this file. They are not programmers. Follow this guide end to end: set up locally, build their page or module with mocks where data is missing, show it running and give them the URL. Explain in plain language, make decisions on technical details yourself, ask only about what the screen should do. Respect [CLAUDE.md](../../CLAUDE.md) (privacy check, conventions, small PRs).

## Concepts in one minute

- **Shell:** the frame of the app: header, login, side menu, layout. You rarely touch it.
- **Module:** one side-menu section (Macro, Index, Sector, Stock). Each lives in `frontend/modules/[name]/`, runs and builds on its own, and can't break the others.
- **Page:** a screen inside a module, in `frontend/modules/[name]/src/`.
- **API:** where real data comes from. Browse what exists at http://localhost:8001/docs (Swagger) while the app runs.
- **Mocks:** JSON files in `frontend/modules/[name]/mocks/` that stand in for API data, e.g. `mocks/summary.json` for `/api/macro/summary`.

## One-time setup

Use **Claude Code** in VS Code (smoother for running the app) or **Claude Cowork** ([developer-setup.md](developer-setup.md)). Then ask: *"Set up the app on my machine and start it."* Claude follows [development.md](development.md#setup): installs the tools, runs `make setup`, `make up` (database and API) and `pnpm dev` (the UI), and opens http://localhost:5173. You need Docker Desktop and access to the GitHub repo.

## Recipes

### A. Add a page to an existing module

1. Tell Claude what you want: *"In Macro, add a Calendar page listing next week's market-moving events: date, event, importance."*
2. Claude writes or updates the module's spec (`docs/modules/[module]/requirements/[module].md`) and asks about anything unclear. Approve it.
3. If the API already has the data, Claude uses it (`useApi`). If not, Claude creates a mock (e.g. `mocks/calendar.json`) with realistic sample rows you can edit, and reads it with `useDraftApi` (recipe C).
4. Claude builds the page. Open the URL it gives you, look, and say what to change.
5. When you're happy, Claude opens a PR and gives you the link. A developer reviews and merges.

### B. Create a new module

1. *"Create a new module called Reports, public, with a list page."*
2. Claude follows the recipe in [frontend.md](frontend.md#module-contract): copies `frontend/modules/macro`, gives it a new id and port, renames the page, and adds an entry to `frontend/shell/public/modules.manifest.json` so it appears in the side menu. If it should be private, the entry gets `"requiresAuth": true` and logged-out users see "Log in to see Reports".
3. Same loop as above: look, adjust, PR.

### C. Design ahead of the backend (mock-first)

- Mocks are plain JSON files you can edit yourself, named after the last part of the API path. For `/api/macro/calendar`, the file is `frontend/modules/macro/mocks/calendar.json`:

  ```json
  [
    { "date": "2026-12-09", "event": "FOMC decision", "importance": "high" },
    { "date": "2026-12-11", "event": "CPI (Nov)", "importance": "high" }
  ]
  ```

- A page reads a not-yet-built endpoint with `useDraftApi`, which always uses the mock. Endpoints that exist use `useApi`, so real and mock data can be mixed on one page.
- To see a whole module on mocks: add `?mock` to the URL, or run `pnpm dev:mock` inside the module's folder.
- When a developer builds the real endpoint, the mock is the **specification** for its response. They switch the page to `useApi`, and the generated API types check that the backend matches. Keep the mock's shape realistic.

## D. Demo sandbox (not built yet)

The plan: your own deployed copy of the app with your version of one module swapped in, at a URL you can share with a client or the dev team. Module federation makes this cheap (only the module list differs). It comes with the AWS deploy feature; until then, share your screen or a PR with screenshots.

## Rules of the road

- Stay inside your module's folder; shared pieces (`frontend/packages/`) and the shell are developer territory. Ask Claude if you think they need changing.
- No real customer or personal data in mocks; sample data only.
- Small changes, one PR each. Screenshots in the PR help reviewers.
- If something breaks, tell Claude what you see; don't hand-edit generated files (`frontend/packages/api-client/`).

## What a developer does

Reviews the PR, builds real API endpoints that replace mocks (using the mock as the contract, then `make api-client`), and maintains the shell, module SDK and shared UI.
