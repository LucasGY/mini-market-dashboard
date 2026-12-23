# Implemented architecture

The [original design](../ARCHITECTURE.md) describes the single-process API and local SQLite trade-offs. The solution is Dashboard.slnx. See [setup and verification](../../README.md) for executable commands.

1. Vite serves React and proxies relative API calls to Kestrel. The dashboard keeps one snapshot, one request guard and one local theme choice. The client rejects malformed, older or non-advancing refresh results. Intl formats America/New_York independently of the browser zone.
2. Program.cs registers Minimal API handlers, a scoped MarketDb and SnapshotService, and replaceable Generator and TimeProvider instances. Startup migrates the configured database before serving requests.
3. Snapshots/Model.cs defines the singleton entity, SQLite constraints, seed, generator and validation. Levels and closes are integer hundredths. Percentage calculations use decimal arithmetic and round midpoint ties away from zero. Only the API knows the reference closes.
4. Reads use a single untracked query. Writers share a semaphore and recheck the current revision inside the guard. Each write uses a transaction and EF concurrency token. Cancellation before commit rolls back changes. A five-second server deadline and eight-second client timeout limit pending work. SQLite lock waits can delay cancellation.
5. Migrations live in src/api/Migrations. The database is local to one API instance. Multiple writers across processes, history, production hosting and authenticated access are outside this design.

The [HTTP contract](api-contract.md) describes error and retry behavior. Tests use temporary database paths. Browser tests start the Release API and a separate Vite server and block external browser HTTP requests.
