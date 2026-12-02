# Frontend Conventions (TypeScript)

> **Status:** Draft v0. Filled in with the first "golden path" feature.

## Stack

React + Vite + TypeScript · MUI · Apache ECharts (via the `EChart` wrapper in `packages/ui`) · module federation (`@module-federation/vite`) · API types generated from the backend's OpenAPI spec (`packages/api-client`, used by `useApi`) · Cognito login via `react-oidc-context` / `oidc-client-ts` · ESLint · Vitest + Testing Library · pnpm.

## Layout

A pnpm workspace; the shell loads each UI module at runtime with module federation (TC-015).

```
frontend/
  shell/                     host: layout, side menu, module loader
    public/modules.manifest.json   id, title, order, requiresAuth, url (no url = not built yet)
  modules/
    macro/ index/ sector/ stock/   one federated remote per side-menu module
      vite.config.ts         one line: moduleViteConfig({ name, port })
      src/module.tsx         the module's definition (exposed as `./module`)
      src/[Name]Page.tsx     the module's page: where its UI gets built
      src/standalone.tsx     runs the module without the shell
      mocks/*.json           mock API responses (mock mode)
  packages/
    api-client/              TS types generated from the backend's OpenAPI spec (make api-client)
    module-sdk/              ModuleDefinition contract, useApi (+ mock mode), shared deps, module Vite config
    ui/                      shared theme (green), AppLogo, EChart wrapper, MessageCard, renderStandalone
```

## Module contract

A module's `src/module.tsx` default-exports `{ id, title, App, requiresAuth } satisfies ModuleDefinition`. The shell renders `App` under `/[id]/*`; `App` may use react-router `<Routes>` for its own sub-pages. React, react-router, MUI, Emotion and ECharts are shared singletons provided by the shell (`packages/module-sdk/src/federation.js`).

To hide modules in a deployment, list their ids in `NAV_HIDDEN_MODULES` (`.env.[env]`, comma-separated); the shell drops them from the menu and routes and never loads their code. The API and MCP server are unchanged.

To add a module: copy `modules/macro`; change the package name, the id and port in `vite.config.ts`, the id/title in `src/module.tsx`, and rename the page; add a manifest entry whose `url` uses that port. No shell code changes. Ports so far: shell 5173, Macro 5174, Index 5175, Sector 5176, Stock 5177.

## Login

The shell owns login (`shell/src/session.tsx`): Google through Cognito, authorization code + PKCE, session kept in `localStorage` and renewed with the refresh token (30 days). A manifest entry with `requiresAuth: true` shows a "Log in to see …" card to logged-out users instead of loading the module. Modules never handle tokens: the shell registers a token getter and `useApi` sends `Authorization: Bearer …` on every call. Without `COGNITO_*` in `.env.[env]` (no deployed auth stack) the app runs logged out. Browser storage keys start with `[APP_ID]-[env].` so two deployments on one machine never share a session.

## Phone and home screen

- **Layout:** below 900 px (`PHONE_QUERY` in `shell/src/App.tsx`) the side menu becomes a drawer behind a menu button, page padding shrinks, and the header shows only the avatar. Module pages should fit the width: cards and charts fill it; wide tables scroll inside their own box, not the page.
- **Home screen:** `shell/pwa.ts` serves the web app manifest (name from `APP_ID`, icons in `shell/public/`) and the iOS home-screen tags, so "Add to Home Screen" opens the app full screen. No service worker: the app needs live data, and caching would fight module federation.
- To try on a real phone the app needs an HTTPS address (Cognito only allows plain http on `localhost`), e.g. once deployed behind CloudFront. Until then, use Chrome's device toolbar.

## API types

`packages/api-client` holds TypeScript types generated from the backend's OpenAPI spec (`openapi.json` + `src/schema.ts`; don't edit by hand). `useApi('/api/macro/summary', mocks)` is typed from them (for an endpoint that doesn't exist yet, use `useDraftApi<T>(path, mocks)`, which always reads the mock; switch to `useApi` when the endpoint ships): the path must exist and `data` has the backend's response shape. After changing an endpoint or Pydantic model, run `make api-client` and commit the result; CI fails if the committed types are stale.

## Mock mode

`useApi(path, mocks)` fetches the backend path, or in mock mode returns `mocks/[last path segment].json`. Mock mode is on with `pnpm dev:mock` in a module, or `?mock` in the page URL. Markdown mocks (TC-016) come later.

## Rules

- Simple first (G3): one headline read per view, details on drill-down.
- All server data through the generated client; no hand-written fetch calls.
- Charts go through the shared ECharts wrapper for consistent styling.
- Public routes must work logged out; private routes guard on auth.
