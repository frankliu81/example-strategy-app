# Requirements

Requirement IDs referenced by module specs. Add your product's requirements in new sections; keep IDs stable (never renumber or reuse).

> **Template:** these are the platform requirements the app shell delivers. Add product requirements (e.g. a `PRD-` section) per project.

## Navigation

| ID | Requirement | Goal | Priority |
|---|---|---|---|
| NAV-1 | Side menu of modules (Macro, Index, Sector, Stock) in the order of a module manifest. A deployment can hide modules by config (`NAV_HIDDEN_MODULES`). | G3 | P1 |
| NAV-4 | Public pages need no login; private modules (e.g. Stock) require login. | G5 | P1 |

## Data and API

| ID | Requirement | Goal | Priority |
|---|---|---|---|
| DAT-4 | REST API documented with **OpenAPI / Swagger**; the frontend's API types are generated from it. | G5 | P1 |
| DAT-5 | **MCP server** exposing the app's public data to Claude. | G2 | P1 |

## Non-functional

| ID | Requirement | Goal | Priority |
|---|---|---|---|
| NFR-1 | **$0 recurring cost** when idle, locally and on AWS. | G4 | P1 |
| NFR-2 | Runs fully on a Mac (Docker for local services); deploys to AWS with CDK without re-architecture. | G5 | P1 |
| NFR-3 | Social login (Google) with persistent sessions; user separation on every private record. | G5 | P1 |
| NFR-7 | **Renameable:** one `APP_ID` setting drives all resource names. | G5 | P1 |
| NFR-8 | **Export/import** of all data to CSV (+ JSON) and back, for moving between environments and deployments (postponed until the tables hold real data). | G5 | P2 |
| NFR-9 | Public data and per-user data live in separate tables. | G5 | P1 |
