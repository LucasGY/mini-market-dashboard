# Mini Market Dashboard release requirements

The [approved PRD v1.3](../PRD.md) defines US-01 through US-05, all nine functional requirements, seven nonfunctional requirements and the AC-01 through AC-15 acceptance table. Those requirements apply with the following requested additions.

## Release scope

A local user compares SPX and NDX in one view, refreshes them together and can reopen the latest saved pair. Keep the simulated-data disclosure visible throughout loading, initialization, failure and recovery. Show levels in points and signed daily percentages. Use Eastern Time with the date and seconds for both cards.

| Addition | Acceptance check |
| --- | --- |
| Deterministic seed | A new store initializes to 6,120.00 and 19,700.00 with the actual UTC creation time. Refresh uses bounded synthetic samples. |
| Index endpoint | GET /api/indices returns the same saved snapshot as GET /api/snapshot, including 204 before initialization. |
| Theme selector | Start in light mode. Selecting dark or light changes both cards without a request. Reload resets the selection. |
| Empty state | Show initialization progress while the first pair is being created. Retry begins with a fresh read. |

Trend lines are decorative illustrations based on the current sample. No historical prices are collected. No credentials, trading actions, or background refresh are needed.

## Recovery

AC-10 covers failures before commit. A lost acknowledgement after commit leaves the visible cards unchanged until a successful request. Reload reads the committed row. The [feature specification](../specs/001-market-dashboard.md) records this distinction for product review.
