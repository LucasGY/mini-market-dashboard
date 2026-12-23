# Local HTTP API

All routes return Cache-Control no-store. No credentials, query parameters or request body are required. Clients cannot specify prices or timestamps.

| Method | Path | Result |
| --- | --- | --- |
| GET | /api/indices or /api/snapshot | 200 with the latest snapshot or 204 with no body when empty |
| POST | /api/snapshot/initialize | 201 with Location /api/snapshot on creation or 200 with the existing pair |
| POST | /api/snapshot/refresh | 200 with a committed replacement and incremented revision |

All successful nonempty responses have the following JSON shape. Time is UTC. Levels are points and change is in percentage points. The order is fixed.

```json
{
  "revision": 1,
  "generatedAtUtc": "2026-12-21T20:30:00Z",
  "indices": [
    {"symbol":"SPX","name":"S&P 500","level":6120,"dailyChangePercent":2},
    {"symbol":"NDX","name":"Nasdaq-100","level":19700,"dailyChangePercent":-1.5}
  ]
}
```

Only 204 permits initialization. On initial errors offer Retry, which reads first. A failed refresh preserves the visible snapshot. Never automatically replay a refresh. If the response is lost after commit, GET reveals the saved revision.

Errors use application/problem+json with numeric status, title and code.

| Status | Codes | Action |
| --- | --- | --- |
| 409 | snapshot_missing, snapshot_conflict | Reload to read current storage |
| 500 | generation_failed, snapshot_invalid | Check generation or the saved row before retrying |
| 503 | storage_unavailable, operation_timeout | Check local storage availability and retry manually |
