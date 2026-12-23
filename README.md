# Mini Market Dashboard

Compare synthetic S&P 500 and Nasdaq-100 levels and daily changes. One Refresh saves both indices together in local SQLite. Reloading restores their shared Eastern Time timestamp. The app needs no account, API key or external market feed.

[Light screenshot](docs/screenshots/light.png) · [Dark screenshot](docs/screenshots/dark.png) · [Mobile screenshot](docs/screenshots/mobile.png)

## Local setup

Install Git, the .NET 10 SDK selected by global.json (10.0.405 or a compatible newer .NET 10 feature band), Node.js 24 with npm, and a modern browser. SQLite is bundled. Run these commands from the repository root after checkout. Initial dependency installation needs internet access.

```sh
dotnet tool restore
dotnet restore --locked-mode
dotnet build -c Release --no-restore
cd src/web
npm ci
cd ../..
```

In one terminal at the repository root start the API.

```sh
dotnet run --project src/api -c Release --no-build
```

In a second terminal at the repository root start Vite.

```sh
cd src/web
npm run dev
```

Open [the dashboard](http://127.0.0.1:5173). Vite forwards /api to [Kestrel](http://127.0.0.1:5080/api/indices). Keep both processes on loopback. Stop each with Ctrl+C.

## Review

1. On a clean database, GET /api/indices returns 204 until the first browser visit. The dashboard initializes SPX at 6,120.00 (+2.00%) and NDX at 19,700.00 (-1.50%). The UTC creation time comes from the local clock.
2. Toggle themes. Tab to Refresh and press Enter. The button disables during the request. Both cards receive the same update time. Prices can repeat. The API revision increases on each successful refresh.
3. Reload or restart the API. Confirm that levels and time survive. Theme selection resets to light. Resize below 768 px to stack the cards.
4. Stop the API and refresh to see the last saved values with an error. Reload to see Retry. Restart the API and retry to recover.

The lines illustrate direction only. The database contains no price history. After a lost response the screen keeps the previous snapshot. Reload may reveal a successful commit.

## Tests and production build

Run after setup. Rebuild Release after changing backend code. From the root run the backend checks.

```sh
dotnet build -c Release --no-restore
dotnet test -c Release --no-build
dotnet ef migrations has-pending-model-changes --project src/api --configuration Release --no-build
```

Run frontend and browser checks from the web directory.

```sh
cd src/web
npm run lint
npm run typecheck
npm run test:unit
npm run build
npx playwright install chromium
npm run test:e2e
```

On Linux use `npx playwright install --with-deps chromium` if system libraries are missing. To use an existing Chromium executable set CHROMIUM to its absolute path. Playwright starts both servers on ports 5081 and 5174 with a separate temporary SQLite file. Keep these ports free. Screenshots and failure traces appear in src/web/test-results. Vite outputs static assets to src/web/dist.

GitHub Actions runs the checks on pull requests to main and pushes to main. It retains reports and traces without deploying.

## Storage and troubleshooting

- Startup applies EF migrations to src/api/data/dashboard.db. Set DatabasePath to an absolute file path to use a separate store. If startup fails check write permissions, free space and competing processes.
- To reset, stop the API, move src/api/data to a backup directory, restart and reload. To restore, stop the API and swap the entire directory back, including SQLite sidecars.
- If the UI reports a load failure check the API URL directly. Confirm both development ports are free and the API launch profile is enabled. A 204 means storage is empty. A 5xx response indicates a fault.
- For a schema change run `dotnet ef migrations add MigrationName --project src/api`, review the generated migration and model snapshot, then rerun all checks.

## Design and test coverage

[Release requirements](docs/product/PRD.md) · [Architecture](docs/architecture/architecture.md) · [API contract](docs/architecture/api-contract.md) · [Acceptance criteria](docs/PRD.md#7-acceptance-criteria) · [Feature specification](docs/specs/001-market-dashboard.md)

| Criteria | Evidence |
| --- | --- |
| AC-01–02 | Concurrent initialization, restart without generation, Chromium reload |
| AC-03–05 | Backend decimal rounding and React positive, negative and neutral styles |
| AC-06–08 | Blocked duplicate requests, invalid pairs and inclusive boundaries |
| AC-09–10 | Failed initialization, retry, transaction rollback, lost acknowledgement |
| AC-11–12 | Tokyo browser with summer and winter ET, keyboard focus, 375 and 1280 px layouts |
| AC-13–15 | Failed storage reads, old revision rejection, invalid timestamps and recovery |
