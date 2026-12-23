# Mini Market Dashboard — Software architecture

**Version 1.1 · 21 December 2026 · Proposed design**  
Product baseline — [Approved PRD v1.3](./PRD.md)  

## 1. System overview

One developer can run the entire application with two local processes and a SQLite file. React owns presentation. ASP.NET Core owns business rules and persistence. The browser has no direct access to the database.

```mermaid
flowchart TD
    UI["React + TypeScript in the browser"] -->|HTTP / JSON via Vite| API["ASP.NET Core 10 Minimal APIs"]
    API --> Rules["Feature logic"]
    Rules --> EF["Entity Framework Core 10"]
    EF --> DB[("SQLite")]
```

Vite serves the frontend and proxies API calls during development. All backend components share one process. Both servers bind to loopback. The application runs without external services or credentials.

The [PRD](./PRD.md) defines product behaviour. This document owns shared engineering decisions. [Feature 001 — Market Dashboard](./specs/001-market-dashboard.md) owns its UI states, routes, data model, business rules and acceptance scenarios. Update the relevant spec when a feature changes.

| Decision | Reason and trade-off |
| --- | --- |
| One repository and one backend project | A feature change, its tests and both sides of the HTTP contract can ship in one pull request. |
| React state and native fetch | One page consumes one resource. There is no shared client cache or navigation to manage. |
| EF Core 10 with the SQLite provider | Typed storage access and migrations support local development. Azure SQL will require provider-specific verification later. |
| One local API process | A small in-process write lock is sufficient. Revisit concurrency before running multiple instances. |

## 2. Repository structure

Paths below describe the intended repository. Create files only when their responsibilities are implemented.

| Path | Responsibility |
| --- | --- |
| `README.md` | Prerequisites, startup, tests, reset and troubleshooting |
| `docs/PRD.md`, `docs/ARCHITECTURE.md` | Approved behaviour and technical design |
| `docs/specs/` | Numbered feature specifications and their contracts |
| `MiniMarketDashboard.slnx`, `global.json` | API and test projects, selected .NET 10 SDK |
| `.nvmrc`, `.gitignore` | Node version and exclusions for builds, local data and test output |
| `src/web/` | Vite project, TypeScript configuration, npm manifest and lockfile |
| `src/web/src/` | Page components, API clients, formatters, CSS and adjacent unit tests |
| `src/web/e2e/` | Playwright scenarios and browser fixtures |
| `src/api/` | API project, Program entry point and local configuration |
| `src/api/<feature>/` | Endpoints, response records, business rules and service for one feature |
| `src/api/Data/` | DbContext, entity mappings and EF migrations |
| `tests/Api.Tests/` | One xUnit project for rules and HTTP integration tests |
| `.github/workflows/ci.yml` | Build and test workflow |

Keep the web and API package managers independent. Commit dependency lockfiles and migrations. Ignore the entire API-local `data/` directory, including SQLite journal files. No root JavaScript workspace, shared contracts package or separate domain project is needed.


## 3. Frontend architecture

Use Vite, React, TypeScript and plain CSS. Keep the page component responsible for request state and user actions. Pass typed data to presentational components. Keep formatting functions pure and place HTTP calls in a small feature client using native fetch. Add shared modules only when a second feature needs them.

Use relative API paths through the development proxy. Validate the response before updating the page. Ignore results from superseded requests and preserve usable content during recoverable failures. Use semantic controls, keyboard navigation and visible focus indicators.

## 4. Backend architecture

Keep one ASP.NET Core project. The entry point configures hosting, dependencies, migrations, error handling and route registration. Organise each feature in one folder.

- Minimal API handlers bind requests and translate service outcomes into HTTP responses.
- Feature services coordinate business rules and persistence. Keep calculations independent of HTTP and EF Core for direct testing.
- Use a scoped DbContext directly. Keep database entities internal and expose explicit response records. Avoid a generic repository or a separate project for each layer.

## 5. Persistence strategy

SQLite file — `src/api/data/dashboard.db`, resolved relative to the API content root.

Apply versioned EF Core migrations on local startup before accepting requests. Stop startup with a clear diagnostic if migration fails. Keep writes atomic and enforce critical invariants with database constraints. Feature specs define tables, transaction boundaries and concurrency decisions.

**Future Azure SQL transition.** Retain the HTTP contract and business rules. Add the SQL Server EF provider at migration time, map the 64-bit fields to bigint, create provider-specific migrations and rerun persistence and concurrency tests against SQL Server. Reassess deployment, authentication and multi-instance writes then. No Azure resources or second provider are required now.

## 6. HTTP conventions

Keep endpoints under `/api`. Use read-only GET requests and explicit POST actions for mutations. Use camelCase JSON fields, UTC ISO 8601 timestamps and numeric values without presentation formatting. Define required fields, units, success statuses and retry semantics in the owning feature spec.

Return errors as `application/problem+json` with numeric `status`, text `title` and a stable string `code`. Keep stack traces and file paths in local logs. Distinguish empty results from failures. Never replay a mutation automatically when the commit outcome is unknown.

## 7. Testing strategy

| Layer | Tools | Responsibility |
| --- | --- | --- |
| Business rules | xUnit | Deterministic calculations, validation and boundary cases |
| HTTP and storage | WebApplicationFactory, xUnit and temporary SQLite files | Contracts, persistence across restarts, failure recovery and concurrent writes |
| Frontend | Vitest and React Testing Library | Component behaviour, formatting and request states |
| Browser | Playwright with Chromium | Integrated journeys, responsive layout, keyboard interaction and visible feedback |

Use controlled inputs in test hosts only. Keep browser and integration databases separate from developer data. Test the real API on core journeys and intercept requests for hard-to-reproduce browser failures. Each feature spec maps tests to acceptance IDs.

Name tests with the relevant acceptance IDs. Record the test run, any skipped checks and keyboard or viewport evidence with the pull request. Verify NFR-01–03 through builds and restart tests, NFR-04 through browser checks, NFR-05–06 through fault injection and NFR-07 through a local run with external networking disabled after dependency installation.

## 8. Continuous integration

Use one GitHub Actions workflow on pull requests targeting main and pushes to main. Run one Linux job with read-only repository contents permission. Cancel superseded runs on the same pull request.

1. Check out the repository. Install the SDK and Node versions selected by the repository. Restore locked NuGet dependencies and run npm ci in the web directory.
2. Build the solution in Release mode and run xUnit tests. Check that the EF model has no pending migration changes.
3. Run frontend linting, TypeScript checking, Vitest in single-run mode and the production Vite build.
4. Install Chromium and its system dependencies. Let Playwright start both applications, wait for readiness and run browser tests against isolated storage.
5. Fail the job on a failed check. Retain test reports and failure traces for diagnosis. Do not upload the database or deploy anything.

Use the same commands locally and in CI. No deployment credentials, service containers, branch-specific environments or build matrix are needed.

## 9. Local development workflow

The following commands define the intended developer interface for the future repository. They have not been run against an implementation.

**Prerequisites.** Git, .NET 10 SDK, Node.js 24 with npm and a browser. Pin the chosen runtime versions in the repository. Use a local .NET tool manifest for the matching EF Core CLI. SQLite requires no separate database server.

| Step | Working directory | Command or action |
| --- | --- | --- |
| Restore backend | Repository root | `dotnet tool restore` then `dotnet restore --locked-mode` |
| Restore frontend | `src/web` | `npm ci` then `npx playwright install chromium` |
| Start API | Repository root, terminal 1 | `dotnet watch --project src/api run` using the local profile at `http://127.0.0.1:5080` |
| Start web | `src/web`, terminal 2 | `npm run dev` at `http://127.0.0.1:5173`. Vite proxies `/api` to port 5080. |
| Smoke test | Browser | Open the web URL, refresh once, reload and verify the saved timestamp persists. |
| Check backend | Repository root | `dotnet build -c Release`, `dotnet test -c Release --no-build`, `dotnet ef migrations has-pending-model-changes --project src/api` |
| Check frontend | `src/web` | `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run build` |
| Check full application | `src/web` | `npm run test:e2e`. Use dedicated ports and a temporary database so tests cannot change the developer snapshot. |

**Schema changes.** Add a named EF migration in the API project, review the generated changes and commit them with the model. Test both a clean database and an existing database. Do not mix migrations with ad hoc schema creation.

**Reset synthetic data.** Stop the API, move its local data directory to a backup location, restart the API and reload the page. Migrations create an empty database and the first visit generates a new pair. To restore the backup, stop the API before swapping directories.

**Scope boundary.** This design covers the approved local MVP only. Production hosting, live feeds, login, historical storage and background scheduling remain deferred.
