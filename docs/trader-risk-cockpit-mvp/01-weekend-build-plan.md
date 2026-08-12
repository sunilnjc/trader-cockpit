# Weekend Build Plan

## Assumptions

- One full-stack developer.
- Approximately 18–22 focused hours from Friday evening through Sunday.
- The existing Express, Firebase Admin, MongoDB, and Mongoose backend is retained.
- A separate `web/` React application will be added to this repository.
- A public Hyperliquid wallet with representative history is available for testing.

## Outcome by Sunday night

A user signs in, connects a Hyperliquid wallet, watches a sync complete, and opens a dashboard showing accurate net P&L, trading costs, performance, drawdown, recent trades, and behavior insights.

## Friday evening — foundation (2–3 hours)

### 1. Freeze the scope — 20 minutes

- Copy the “Must ship” list from the README into the issue tracker.
- Mark Binance API, WebSockets, PDF reports, and LLM integration as `post-MVP`.
- Select one public wallet as the golden demo account.

**Gate:** no feature can enter the weekend unless it replaces another must-ship feature.

### 2. Add project structure — 45 minutes

- Create `web/` using Vite, React, and TypeScript.
- Add React Router, TanStack Query, Firebase client SDK, Zod, and one chart library.
- Add backend modules described in the architecture document.
- Add `.env.example` files without real credentials.

**Deliverable:** both frontend and backend boot locally with one command each.

### 3. Establish contracts first — 60 minutes

- Copy the reference DTOs into a shared package or mirror them in frontend and backend.
- Add Zod request validators matching `contracts/openapi.yaml`.
- Add the standard success/error envelopes and request ID middleware.
- Define a `DecimalString` type and prohibit monetary `number` fields.

**Acceptance:** a mocked `/api/v1/dashboard/summary` renders the dashboard skeleton.

### 4. Prepare fixtures — 30 minutes

- Save sanitized Hyperliquid fill, funding, and account-state responses.
- Include a winning closed trade, losing closed trade, fee, funding debit, funding credit, and open position.
- Never make unit tests depend on the live exchange.

## Saturday morning — connection and ingestion (4 hours)

### 5. Authentication and application user — 45 minutes

- Configure Firebase client sign-in.
- Protect `/api/v1/**` with the existing Firebase Admin middleware.
- Upsert a `profiles` record on the first authenticated request.
- Scope every database query by `userId` from the verified token.

**Acceptance:** user A cannot fetch, sync, or delete user B's connection.

### 6. Hyperliquid connection flow — 60 minutes

- Build the “Add wallet” modal.
- Normalize the address to lowercase and validate `^0x[a-fA-F0-9]{40}$`.
- Call a backend preview endpoint; do not call Hyperliquid directly from the browser.
- Save a connection only after the preview succeeds or the user explicitly chooses to save an empty wallet.

**Acceptance:** invalid input gets an inline error; a valid wallet returns account equity and most recent activity time.

### 7. Hyperliquid HTTP client — 75 minutes

- Implement timeouts, retries, response validation, rate-limit logging, and a stable user agent.
- Implement `userFillsByTime`, `userFunding`, and `clearinghouseState` calls.
- Keep request/response mapping isolated behind `ExchangeAdapter`.

**Acceptance:** fixture contract tests pass and a real preview request succeeds.

### 8. Persist raw events — 60 minutes

- Create `exchange_connections`, `sync_runs`, and `raw_exchange_events` models and indexes.
- Upsert source events using a deterministic unique key.
- Store response payloads needed for audit/debugging, but redact any future secret fields.

**Acceptance:** running the same import twice creates zero duplicate events.

## Saturday afternoon/evening — normalization and sync (5 hours)

### 9. Canonical normalization — 2 hours

- Map fills into trade, fee, and realized-P&L ledger entries.
- Map user funding into signed funding entries.
- Persist current position snapshots separately from immutable ledger data.
- Perform every monetary operation with `decimal.js`.

**Acceptance:** each raw fixture has a deterministic normalized result and traceable `sourceEventId`.

### 10. Synchronization orchestration — 90 minutes

- `POST /connections/:id/sync` creates a persisted `sync_run` and returns `202`.
- Push the job into a one-at-a-time in-memory queue.
- Move through `queued → running → succeeded|partial|failed`.
- Save a cursor with last imported timestamps and overlap each next sync by five minutes.
- Rely on unique indexes to remove overlap duplicates.

**Acceptance:** the browser can poll a sync to completion; application restart leaves a visible interrupted run that can be retried.

### 11. Reconciliation — 60 minutes

- Compute event counts and sums by event type after normalization.
- Compare derived realized P&L and costs against exchange-provided values when available.
- Mark a run `partial` if a page fails or reconciliation exceeds tolerance.

**Acceptance:** the dashboard never silently labels partial data as complete.

### 12. Backend integration tests — 30 minutes

- Test auth isolation, idempotency, pagination, partial upstream failure, and invalid upstream payloads.

## Sunday morning — analytics (4 hours)

### 13. Metrics engine — 2 hours

Calculate for a selected period:

- Gross realized P&L.
- Fees.
- Funding.
- Net realized P&L = gross realized P&L + signed fees + signed funding + rebates. Fees are negative ledger amounts.
- Win rate and trade count.
- Average win and average loss.
- Profit factor.
- Equity curve and maximum peak-to-trough drawdown.
- Performance grouped by symbol, day of week, and four-hour UTC bucket.

**Rules:** keep unrealized P&L separate; return `null`, not zero, when a metric is undefined.

### 14. Deterministic insights — 75 minutes

Implement rule templates that cite their evidence:

- **Size after a loss:** median notional of the next trade is at least 25% higher than baseline; minimum five observations.
- **Cost drag:** fees plus negative funding consume at least 20% of positive gross P&L.
- **Weak time window:** a four-hour bucket has at least five closed trades and materially negative net P&L.
- **Concentration:** one symbol contributes over 60% of absolute loss or notional exposure.

Each insight includes severity, title, plain-language explanation, metric values, sample size, and a link to filtered trades.

### 15. Analytics snapshot and API — 45 minutes

- Cache summary results by connection, period, and source watermark.
- Invalidate naturally when the latest successful sync watermark changes.
- Return a data-quality object with coverage, freshness, and warnings.

## Sunday afternoon — UI and finish (5–6 hours)

### 16. Dashboard implementation — 2.5 hours

- Build KPI cards, equity curve, cost breakdown, insight list, and trades table.
- Use skeletons during first load and preserve prior data during refresh.
- Make every insight clickable to its supporting trade subset.

### 17. Failure and empty states — 45 minutes

- No connection.
- Connected wallet with no trading history.
- Sync queued/running.
- Partial history.
- Stale data.
- Upstream rate limit or timeout.
- Invalid/deleted connection.

### 18. End-to-end verification — 60 minutes

- New user flow in an incognito browser.
- Real wallet sync followed by a second idempotent sync.
- Manual metric comparison for at least three closed trades.
- Mobile viewport, keyboard navigation, and color-contrast pass.

### 19. Demo and deployment preparation — 45 minutes

- Seed no private credentials.
- Add health endpoint and environment validation.
- Write a two-minute demo script.
- Record known limitations beside the demo link.

## Cut order when time slips

Cut features in this order:

1. Binance CSV import.
2. Weekly report page.
3. Day/time and symbol charts; keep the equity curve.
4. More than three insight rules.
5. Connection management polish.

Never cut authentication isolation, decimal-safe calculations, idempotent ingestion, data-quality warnings, or retryable errors.

## Task board

| ID | Task | Estimate | Depends on | Done when |
|---|---:|---:|---|---|
| BE-01 | API envelopes, validation, request ID | 1h | — | Contract tests pass |
| BE-02 | Connection models/routes | 1h | BE-01 | CRUD is user-scoped |
| BE-03 | Hyperliquid adapter | 1.5h | BE-01 | Fixtures + live preview pass |
| BE-04 | Raw event ingestion | 1h | BE-02, BE-03 | Re-import adds no duplicates |
| BE-05 | Normalizer + ledger | 2h | BE-04 | Golden calculations pass |
| BE-06 | Sync orchestration | 1.5h | BE-04 | Polling reaches terminal state |
| BE-07 | Analytics + insights | 3h | BE-05 | Golden dashboard passes |
| FE-01 | Auth + shell | 1h | — | Protected route works |
| FE-02 | Wallet onboarding | 1.5h | BE-02, BE-03 | Connection and sync start work |
| FE-03 | Dashboard | 2.5h | BE-07 | All states render |
| QA-01 | Security, E2E, demo | 2h | all | Release checklist passes |
