# Mini Market Dashboard

Mini Market Dashboard will show the S&P 500 (SPX) and Nasdaq-100 (NDX) side by side using synthetic data. Each card shows the index level, daily percentage change and shared update time in US Eastern Time. A single refresh updates both indices together. The latest complete snapshot persists locally across restarts.

The first release is designed to run locally without sign-in, cloud services or live market feeds. This repository currently contains documentation only.

## Spec-driven development

Start with the user stories and acceptance criteria, then review the proposed architecture and feature contract. Resolve open decisions before implementation and trace tests to the acceptance IDs.

- [Product requirements](docs/PRD.md) define the MVP, business rules and acceptance criteria.
- [Architecture](docs/ARCHITECTURE.md) describes system boundaries, persistence, testing and the planned local workflow.
- [Feature 001 — Market Dashboard](docs/specs/001-market-dashboard.md) specifies the UI states, API contract, snapshot schema and verification checklist.

The supplied PRD is v1.2. The architecture and feature specification reference v1.3. Confirm the baseline before implementation.

## Planned technology stack

| Area | Technology |
| --- | --- |
| Frontend | React, TypeScript, Vite, plain CSS, Node.js 24 and npm |
| Backend | ASP.NET Core Minimal APIs on .NET 10 |
| Local storage | Entity Framework Core 10 and SQLite |
| Testing | xUnit, WebApplicationFactory, Vitest, React Testing Library and Playwright with Chromium |
| Continuous integration | GitHub Actions |
