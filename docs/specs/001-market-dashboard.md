# Feature 001 — Market Dashboard

**Version 1.0 · 21 December 2026 · Proposed feature specification**  
[Approved PRD v1.3](../PRD.md) · [System architecture v1.1](../ARCHITECTURE.md)

## 1. Scope and user journeys

Cover PRD stories US-01 through US-05 and requirements FR-01 through FR-09. Show exactly two synthetic observations in a single snapshot. Live data, history, automatic refresh and sign-in remain outside this feature.

| User action | Request sequence | Expected result |
| --- | --- | --- |
| First visit | GET snapshot, then POST initialize only after 204 | Save and display one complete pair. Concurrent initialisation returns the same pair. |
| Return or browser reload | GET snapshot | Display the saved pair and original time without generation. |
| Refresh | POST refresh once | Keep the old pair until the new pair commits. Replace both cards together. |
| Retry after initial failure | Repeat the read-first flow | Never treat an error as empty storage. |

**Open decision.** AC-10 covers refresh timeouts. Section 3 separates pre-commit failure from a lost response after commit. The latter remains a proposed clarification.

## 2. Dashboard UI

Display “Mini Market Dashboard” with “Synthetic Data” and the explanation “Values are simulated and do not represent live prices.” Each card contains the index name, symbol, current level, daily percentage change and Last updated date and time.

**App** owns the page title, always-visible Synthetic Data label and explanation, two cards, status message and one action button. Store the last accepted snapshot, pending operation and error locally. Derive the view from these values. Never hold the two indices in separate state variables.

**IndexCard** renders one observation and the shared timestamp. Render SPX first and NDX second. Use a light CSS grid with a single column below 768 px and two equal columns above or at that width. Allow text to wrap. Keep visible focus styles and announce status changes through a polite live region.

**Snapshot client** uses relative URLs. On mount or initial Retry, read the saved snapshot. Only a successful empty response permits initialisation. Refresh sends one explicit mutation. Guard repeated activation immediately, disable the button while pending and ignore superseded request completions, including errors. Discard any response older than the displayed revision. Check the complete payload before replacing state.

| State | Visible behaviour |
| --- | --- |
| Initial load | Two placeholders, no invented points or percentages |
| Ready | Both cards and an enabled Refresh button |
| Refresh pending | Keep both cards visible. Disable the button and show “Refreshing…” |
| Initial failure | “Unable to load market data. Please try again.” with Retry |
| Refresh failure | “Refresh failed. Showing the last available data.” Keep both cards and enable Refresh |

Clear the error on success. Avoid polling, browser storage and automatic retries of mutations. Reloading the page reads SQLite through the API.

**Formatting** uses English thousands separators, two decimal places and no currency symbols. Use the returned percentage directly. Positive values are green with a plus sign, negative values red with a minus sign and zero grey as 0.00%. Use Intl.DateTimeFormat with America/New_York, a 24-hour clock and an explicit ET suffix. Assemble the parts as “21 Dec 2026, 15:30:00 ET”. Never use a fixed UTC offset.

## 3. Snapshot processing

Keep the feature in `src/api/Snapshots/`. The frontend uses App, IndexCard and a snapshot client in `src/web/src/`.

| Component | Responsibility |
| --- | --- |
| Snapshot endpoints | Map HTTP actions to service calls and translate outcomes to the contracts below. |
| Snapshot service | Read, initialise or refresh the single row. Return a complete response only after persistence succeeds. |
| Synthetic generator | Produce exactly one observation for each symbol and one UTC timestamp. Supply controllable time and number sources for tests. |
| Snapshot rules | Pure validation, integer bounds, decimal arithmetic and rounding. Reuse when reading persisted data. |
| DbContext | Map the row directly. No generic repository or additional unit-of-work layer. |

### Generation and validation

Use the PRD examples as proposed fixed simulated closes of 6,000.00 for SPX and 20,000.00 for NDX. Define them once in the backend. Store the closes with each snapshot so reading an existing row reproduces the original calculation.

1. Generate integer hundredths of an index point uniformly across each inclusive range. For SPX this is 582,000 through 618,000. For NDX it is 1,940,000 through 2,060,000.
2. Require exactly one SPX and one NDX. Reject missing, duplicate or unexpected symbols, invalid UTC time, invalid precision, nonpositive values, unexpected closes and levels outside the inclusive bounds. Reject invalid input before any write.
3. Calculate change with decimal arithmetic as **(current − close) × 100 ÷ close**. Round once to two decimal places, with midpoint ties away from zero. Normalise rounded zero to unsigned zero.
4. Use one UTC generation time for both cards. Allow equal levels across refreshes. A new revision distinguishes generation events even when the displayed second is identical.

### Consistency and recovery

Use a single process-wide write guard shared by all requests. Keep the DbContext scoped to each request.

- **Read** retrieves one complete row without tracking. Missing row means empty. Treat malformed data or read failure as an error. Never initialise on a failed read.
- **Initialise** acquires the write guard and rechecks storage. Return an existing row unchanged if another tab already populated it.
- **Refresh** acquires the same guard before reading or generating. Reject a generation timestamp earlier than the saved one. Increment the revision even if levels repeat. An empty store requires initialisation first.
- **Commit** writes the entire row in one atomic insert or update. Use the prior revision as an EF concurrency token. A conflict must not overwrite the winner. Release the guard in all outcomes. Reads during a refresh may see the previous committed row.
- **Timeouts** use a proposed five-second server operation budget. Pass cancellation through lock acquisition and database calls. Check cancellation before committing and roll back uncommitted work on failure. Avoid automatic replay of refresh requests.

**AC-10 clarification for product review.** A timeout before commit must preserve the old row across reloads. If the database commits and the response is subsequently lost, the browser cannot know whether the write succeeded. Keep the visible cards unchanged on transport failure and read the committed state on reload. That reload may reveal a newer pair. Test this separately and leave the broader timeout guarantee open for approval. A client timeout alone cannot guarantee rollback of a completed write.

## 4. Database schema

One row holds both indices so a single write replaces the entire pair. Adding an index would require a schema change.

SQLite file — `src/api/data/dashboard.db`, resolved relative to the API content root. Table — `LatestSnapshot`. All fields are required.

| Column | SQLite type | Constraint or meaning |
| --- | --- | --- |
| Id | INTEGER | Primary key, explicitly assigned, constrained to 1 |
| Revision | INTEGER | Positive integer, starts at 1, increases on each committed replacement |
| GeneratedAtUtcMs | INTEGER | Positive Unix epoch milliseconds in UTC, validated as a representable instant |
| SpxCloseHundredths | INTEGER | Positive SPX reference close |
| SpxLevelHundredths | INTEGER | Positive SPX current level |
| NdxCloseHundredths | INTEGER | Positive NDX reference close |
| NdxLevelHundredths | INTEGER | Positive NDX current level |

Add a database check for each pair requiring 100 × level to fall between 97 × close and 103 × close inclusive. Use 64-bit integer arithmetic. The primary key and singleton check permit zero or one row. Zero rows is the initial state. There is no seed snapshot, history table or secondary index.

The backend derives percentages, names and symbols when mapping the row to the response. Persisting integer hundredths preserves exact point values and avoids floating-point rounding in storage.

## 5. REST API contracts

Base path — `/api`. All operations are local and unauthenticated. No query parameters or request bodies are required. The caller cannot supply prices, symbols or dates. Use `Cache-Control: no-store` on responses.

| Method and path | Success | Effect |
| --- | --- | --- |
| GET `/api/snapshot` | 200 with snapshot or 204 with no body | Read only. A 204 is the only signal to initialise. |
| POST `/api/snapshot/initialize` | 201 with snapshot and Location `/api/snapshot` if created, otherwise 200 with existing snapshot | Create only if absent. Safe to repeat. |
| POST `/api/snapshot/refresh` | 200 with the newly committed snapshot | Replace the existing pair once per successful request. Never retry automatically. |

A separate initialisation action keeps GET read-only and avoids generating two snapshots when tabs first open together. The extra request occurs only on an empty database.

### Success representation

Responses with a snapshot use `application/json`. All fields are required and non-null. The table gives one coherent synthetic example. Numeric JSON values may omit trailing zeros.

| Field | Type | Example or rule |
| --- | --- | --- |
| revision | Integer | 7 |
| generatedAtUtc | String | 2026-12-21T20:30:00.000Z, UTC ISO 8601 |
| indices | Array | Exactly two objects in SPX, NDX order |
| indices[].symbol | String | SPX or NDX |
| indices[].name | String | S&P 500 or Nasdaq-100 |
| indices[].level | Number | 6120.00 or 19700.00, in points |
| indices[].dailyChangePercent | Number | 2.00 or −1.50, in percentage points. The UI appends the percent sign without multiplying by 100. |

The Synthetic Data label is unconditional in the UI, including when no response exists. Previous closes remain internal.

### Error representation

Follow the [shared HTTP conventions](../ARCHITECTURE.md#6-http-conventions). Log the operation, revision when known and exception on the server.

| Status | Code | Meaning and recovery |
| --- | --- | --- |
| 409 | snapshot_missing | Refresh found no row. Reload to run the normal initialisation flow. |
| 409 | snapshot_conflict | Stale candidate or concurrent write. Preserve the displayed pair. Reload to read the winner. |
| 500 | generation_failed | Synthetic generation failed or produced invalid data. No write. |
| 500 | snapshot_invalid | Stored row failed validation. Do not overwrite it. |
| 503 | storage_unavailable | Database read or save failed. Retry after recovery. |
| 503 | operation_timeout | Server deadline expired before commit and no change was committed. |

Map errors to the PRD messages according to whether a previous snapshot is visible. A network failure has no guaranteed HTTP status. Never translate an error to 204.

## 6. Acceptance tests

Use deterministic inputs for exact assertions. Inject a fixed clock and scripted generation results in the test host only. Use real temporary SQLite files per integration test, including a second host opening the same file for restart tests. Never expose a test-control endpoint in the running application.

| Suite | What to exercise | PRD coverage |
| --- | --- | --- |
| xUnit rules | Positive, negative, zero, both midpoint signs, malformed pairs, fixed closes, bounds and invalid time | AC-03–05, AC-07–08, AC-15 |
| xUnit HTTP and SQLite using WebApplicationFactory | Empty GET, first creation, concurrent initialisation, restart with generator disabled, repeat refresh, statuses and response shape | AC-01–02, AC-06 |
| xUnit failure and concurrency tests | Simulate read failure, throw during save, cancel before commit, reject older candidates and reopen the database after failures | AC-07, AC-09–10, AC-13–15 |
| Vitest and React Testing Library | Render states, signed percentages, same-value refresh, blocked double activation, retry, out-of-order responses and both ET dates | AC-03–06, AC-09–11, AC-13–15 |
| Playwright with Chromium | Real API first visit, refresh and reload. Use intercepted responses for slow requests and error paths. Test keyboard focus and overflow at 375 px and 1,280 px. | AC-01–02, AC-06, AC-09–12 |

For AC-11 run the browser with a non-US time zone and check both June and December. For AC-14 deliberately deliver an old result after a newer one. For AC-10 distinguish rollback from lost acknowledgement. Use a separate temporary database for browser tests. Assert revision changes instead of expecting random prices to differ.

### Verification checklist

Use the [PRD acceptance criteria](../PRD.md#7-acceptance-criteria) as the pass conditions. Record evidence against each ID.

| ID | Decisive check |
| --- | --- |
| AC-01 | Empty database produces one saved row and two labelled cards. |
| AC-02 | Restart with generation disabled. Verify the same values, revision and time. |
| AC-03 | 6,120.00 against 6,000.00 displays green +2.00%. |
| AC-04 | 19,700.00 against 20,000.00 displays red −1.50%. |
| AC-05 | 5,999.99 against 6,000.00 displays grey 0.00%. |
| AC-06 | Repeated clicks during a pending refresh cause one request and one atomic UI update. |
| AC-07 | Missing, duplicate or unexpected symbols and a zero close leave storage intact. |
| AC-08 | Accept 5,820.00 and 6,180.00. Reject a hundredth beyond either limit. |
| AC-09 | First generation fails. Retry after recovery shows both cards. |
| AC-10 | Cancel before commit or fail the save. Reload confirms the original pair. Record post-commit response loss separately pending review. |
| AC-11 | 20:30 UTC on 21 December and 19:30 UTC on 21 June 2026 both display 15:30 ET. |
| AC-12 | Check 375 px and 1,280 px, no horizontal overflow, visible keyboard focus and activation of both controls. |
| AC-13 | Fail the read. Confirm no generation, then recover the saved pair via Retry. |
| AC-14 | Deliver a stale result last. Both screen and storage retain the newer pair. |
| AC-15 | Reject missing and invalid timestamps. A successful retry clears the error. |
