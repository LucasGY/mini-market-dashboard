# Working on Mini Market Dashboard

Read [release requirements](docs/product/PRD.md), [architecture](docs/architecture/architecture.md) and the [API contract](docs/architecture/api-contract.md) before changing behaviour. Keep the approved baseline and document subsequent scope changes separately.

- Work on feature branches. Keep the app local and synthetic. Do not add live feeds, secrets or deployment steps.
- Keep SPX and NDX in one committed snapshot. Initialise only on a successful empty read. Never retry a mutation automatically.
- Keep EF changes and reviewed migrations together. Exclude local database files, browser traces and generated build output.
- Add deterministic regression tests named with the applicable acceptance IDs. Run the README checks and record any skipped checks.
