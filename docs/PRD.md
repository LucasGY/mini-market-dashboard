# Mini Market Dashboard — Product Requirements Document

| Document field | Value |
| --- | --- |
| Version | 1.2 |
| Date | 21 December 2026 |
| Release | Local development, synthetic data only |
| Status | Dashboard requirements agreed. |
| Audience | Product, engineering and QA |

## 1. Product objectives

An individual investor should be able to open one page and see the simulated level, daily percentage change and update time of the S&P 500 and Nasdaq-100. The dashboard demonstrates how market data flows through the application without relying on a live market feed.

**Success means** a user can compare both indices without navigating away, identify the data as synthetic, refresh both values together and tell when a refresh has failed.

## 2. MVP scope

The first release runs locally without sign-in. It includes one English-language dashboard, a synthetic data source, manual refresh and storage of the latest complete snapshot. A **snapshot** is one pair of index observations generated at the same time.

The backend generates both observations locally using the rules in Section 5. No separate data service or credentials are required.

## 3. User stories and journeys

| ID | User story | Requirements | Acceptance tests |
| --- | --- | --- | --- |
| US-01 | As an investor, I want to compare both simulated indices at a glance so I can see which gained or lost more. | FR-01–04, FR-07 | AC-01, AC-03–05, AC-11 |
| US-02 | As a returning user, I want to see the last saved pair and its age even if generation fails. | FR-04, FR-07 | AC-02, AC-13 |
| US-03 | As a user, I want to refresh both cards together so I can compare values from the same moment. | FR-05–07 | AC-06, AC-08, AC-14 |
| US-04 | As a user, I want to recognise a failed update and retry without losing my last valid comparison. | FR-06–08 | AC-07, AC-09–10, AC-13–15 |
| US-05 | As a keyboard or mobile user, I want to read both cards and operate the controls on my device. | FR-05, FR-08–09 | AC-12 |

### Expected journeys

1. **First visit.** The user opens the dashboard. If no snapshot exists, the backend generates and saves one before displaying both cards.
2. **Return visit.** The user reopens or reloads the page. The application reads the saved snapshot and displays its original timestamp. Reloading the browser does not generate new values.
3. **Manual refresh.** The user selects **Refresh**. Both cards continue showing the last successful snapshot until the new pair has been saved. They then update together.
4. **Recovery.** If the first load fails, the user can select **Retry**. If a refresh fails, the user can still read the previous values and try again.

The distinction between a browser reload and selecting **Refresh** is a proposed clarification. It makes the saved snapshot useful across sessions.

## 4. Functional requirements

All requirements below are release priorities.

| ID | Requirement |
| --- | --- |
| FR-01 | Show exactly two cards in order, S&P 500 (SPX) followed by Nasdaq-100 (NDX). |
| FR-02 | Each card shows the index name, symbol, current level, daily percentage change and last update date and time. |
| FR-03 | Keep a visible **Synthetic Data** label near the page title in every state. Explain that values are simulated and do not represent live prices. |
| FR-04 | Load the most recent complete snapshot on entry. Generate one if storage is empty. |
| FR-05 | Provide one **Refresh** control for both cards. Disable it while a request is pending and restore it after success or failure. |
| FR-06 | Generate synthetic observations in the backend. Reject missing, duplicate or unexpected indices and invalid data. |
| FR-07 | Calculate daily changes in the backend. Save both observations together and retain only the latest successful snapshot. |
| FR-08 | Preserve the original values and timestamps after a failed refresh. Provide a clear way to retry. |
| FR-09 | Use a light theme. Place cards side by side on wide screens and stack them on narrow screens. |

## 5. Business rules

### 5.1 Synthetic values and daily change

- Each index has its own fixed, positive simulated previous close. It remains constant across refreshes and restarts. Calendar days, holidays and trading sessions do not change it.
- Generate each current level within 3% above or below its own previous close, inclusive. Use positive, finite levels with two decimal places.
- Calculate **daily change (%) = (current level − previous close) ÷ previous close × 100**. Use the two-decimal levels and round the final percentage once to two decimal places. Round exact ties away from zero.
- Reject a zero or negative previous close, a missing or nonnumeric level, or a value outside the permitted range. Never substitute zero for unavailable data.
- A new observation may have the same rounded level as the preceding observation. A successful refresh requires a new generation event, not a visibly different price.

| Simulated previous close | Current level | Displayed change | Treatment |
| ---: | ---: | ---: | --- |
| 6,000.00 | 6,120.00 | +2.00% | Green |
| 20,000.00 | 19,700.00 | −1.50% | Red |
| 6,000.00 | 6,000.00 | 0.00% | Grey |

### 5.2 Display and time

- Show index points with thousands separators and two decimal places. Omit currency symbols.
- Use the rounded percentage to select the sign and colour. Any change that rounds to zero appears as **0.00%** in grey. Always convey direction through text as well as colour.
- **Last updated** means the time the local generator generated the snapshot. Both cards share this timestamp. Store it in UTC and display it in US Eastern Time with daylight saving applied, for example **21 Dec 2026, 15:30:00 ET**.
- Reading a saved snapshot must preserve its timestamp. Reject missing or invalid timestamps. An older response must never overwrite a newer saved snapshot.

### 5.3 Loading and errors

| State | User experience |
| --- | --- |
| Initial loading | Show two placeholder cards without fabricated values. |
| Ready | Show both cards and enable **Refresh**. |
| Refreshing | Keep the current cards visible and show **Refreshing…** on the disabled control. |
| Initial load failed | Show “Unable to load market data. Please try again.” and **Retry**. |
| Refresh failed | Show “Refresh failed. Showing the last available data.” Keep both cards unchanged and re-enable **Refresh**. |

Clear the error after a successful retry. A storage read error is a load failure and must not be treated as an empty database.

## 6. Non-functional requirements and technology constraints

- **NFR-01 — Frontend.** React with TypeScript.
- **NFR-02 — Backend.** ASP.NET Core on .NET 10.
- **NFR-03 — Storage.** SQLite for local development. Azure SQL is the intended production database for a future release. Production migration and deployment are outside this release.
- **NFR-04 — Usability.** At 375 px and 1,280 px viewport widths, all required fields and controls must be readable without horizontal scrolling. Refresh and Retry must work by keyboard and have visible focus indicators.
- **NFR-05 — Data integrity.** A failed generation, validation or save must never leave a mixture of old and new observations. A restart must preserve the last successful pair.
- **NFR-06 — Reproducibility.** Tests must be able to reproduce exact levels, timestamps and generation failures offline. Random results must never determine whether a test passes.
- **NFR-07 — Local isolation.** The running application must need no cloud services, external market feeds or market credentials. Keep unauthenticated services local.

## 7. Acceptance criteria

| ID | Given | When | Then |
| --- | --- | --- | --- |
| AC-01 | Storage is empty and generation succeeds | The user opens the page | One complete synthetic snapshot is saved and two fully populated, clearly labelled cards appear. |
| AC-02 | A snapshot was saved before restart | The user reopens the page with generation disabled | Both saved values and original timestamps appear without generating new data. |
| AC-03 | The previous close is 6,000.00 | The current level is 6,120.00 | The card shows 6,120.00 and green +2.00%. |
| AC-04 | The previous close is 20,000.00 | The current level is 19,700.00 | The card shows red −1.50%. |
| AC-05 | The previous close is 6,000.00 | The current level is 5,999.99 | The card shows grey 0.00% without a minus sign. |
| AC-06 | A valid pair is visible | The user activates Refresh repeatedly during one pending request | Only one refresh starts. Both cards update together after a successful save. |
| AC-07 | A valid pair is saved | The local generator returns only SPX, duplicate symbols, a zero previous close or an unexpected symbol | Each case fails validation. Neither saved observation changes. |
| AC-08 | The previous close is 6,000.00 | The local generator supplies boundary values | 5,820.00 and 6,180.00 are accepted. 5,819.99 and 6,180.01 are rejected. |
| AC-09 | No data is saved and generation fails | The initial load fails and the user retries after recovery | The initial error gives way to two valid cards. |
| AC-10 | A pair is already visible | A refresh times out or storage fails during the save | The prior values and timestamps survive both the failure and a subsequent reload. The user can retry. |
| AC-11 | The local generator supplies 20:30 UTC on 21 December or 19:30 UTC on 21 June 2026 | The dashboard displays the corresponding snapshot | Both examples show 15:30 ET on the correct date, regardless of browser time zone. |
| AC-12 | The dashboard is viewed at the two specified widths | The user navigates by keyboard | Cards stack on mobile and sit side by side on desktop. Controls are accessible and values remain legible. |
| AC-13 | A saved pair exists but storage cannot be read | The user opens the dashboard | Show the initial error and Retry. Do not generate or overwrite data. Once storage recovers, Retry loads the original pair. |
| AC-14 | A newer pair is already saved | An earlier response arrives late | The older pair cannot replace the newer one in storage or on screen. |
| AC-15 | The local generator returns valid levels but a missing or invalid timestamp | The user refreshes | Reject the entire pair and show the refresh error. Retry with valid data clears the error and updates both cards. |

## 8. Out-of-scope features

Live market feeds, historical charts, automatic refresh, streaming, trading calendars, authentication, watchlists, portfolios, dark mode, localisation and cloud deployment are outside the first release.

## 9. Instructions for an autonomous coding agent

Use this document as the product acceptance baseline for a future implementation task. It does not authorise implementation or deployment by itself.

1. Inspect the repository instructions and existing project structure before planning changes. Preserve compatible conventions.
2. Use the reload behaviour in Section 3 as the working assumption and document it in the change summary.
3. For reproducible local examples, use simulated previous closes of 6,000.00 for SPX and 20,000.00 for NDX unless existing project fixtures specify otherwise. These are suggested defaults, not market quotes.
4. Deliver the first-load and saved-read journeys first, followed by refresh, validation, recovery and responsive presentation. Keep all deferred features outside the change.
5. Verify calculation boundaries with deterministic tests, persistence and rollback with SQLite integration tests, and the user journeys in a browser.
6. Report the commands run, results by acceptance ID, any skipped checks and remaining assumptions. Never report an unexecuted check as passing.

## 10. Definition of done

- [ ] All five stories and FR-01 through FR-09 are covered by the delivered behaviour.
- [ ] AC-01 through AC-15 pass with recorded evidence, including both viewport widths and Eastern Time conversions.
- [ ] NFR-01 through NFR-07 are verified by build, local startup, dependency review and test results.
- [ ] The repository documents prerequisites, local startup, test execution and how to reset synthetic data.
