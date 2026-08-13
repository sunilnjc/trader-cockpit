# Implementation Status

## Completed on `Development`

### Frontend

- Responsive dark risk-review interface for desktop and mobile.
- Overview dashboard with KPIs, realized P&L chart, cost analysis, deterministic insights, breakdowns, and recent trades.
- Trade explorer with search, period, side, result, and symbol filters plus evidence drawer.
- Hyperliquid connection preview, confirmation, and initial synchronization flow.
- Connections list, sync, add, and remove interactions.
- Complete, syncing, partial-history, stale, backend-offline, and empty-wallet states.
- Practical Learning Lab with fictional scenarios, a live paper-trade P&L calculator, rule-based plan coaching, a plain-language glossary, and a device-local practice journal.
- Keyboard focus, semantic status announcements, reduced-motion handling, and textual chart support.
- Social preview image and finished product metadata.

### Backend

- Express/TypeScript API under `/api/v1`.
- Standard success/error envelopes and request IDs.
- Helmet, explicit CORS, rate limits, body limits, auth isolation, and redacted logs.
- Zero-key in-memory development repository.
- MongoDB/Mongoose production repository and documented indexes.
- Firebase Admin-ready token verifier with an explicit local bypass.
- Hyperliquid public Info API client for preview, fills, funding, and current account state.
- Idempotent process-local sync queue with persisted run states, overlap, deduplication, partial-run warnings, and retry-safe imports.
- Decimal-safe realized P&L, fees, funding, win rate, profit factor, drawdown, breakdowns, and deterministic insights.
- Connection, sync, dashboard, paginated trades, and trade detail endpoints.

## UI ↔ backend contract strategy

The OpenAPI contract in `docs/trader-risk-cockpit-mvp/contracts/openapi.yaml` is the source API shape. The two UI data modes share one presentation model:

```text
deterministic mock fixtures ─┐
                            ├─> UI presentation DTOs ─> screens
backend OpenAPI responses ─> adapter
```

This separation is intentional. Backend money remains decimal strings and signed values; the UI adapter formats those values without changing the API contract. Backend statuses such as `active`, `running`, and `positive` are mapped to user-facing labels only at the presentation boundary.

Contract coverage currently verifies:

- Hyperliquid connection preview field mapping.
- Backend connection status mapping.
- Golden dashboard P&L and cost signs.
- Breakdown values and fee magnitudes.
- Backend golden fixture: gross P&L `60`, fees `-8`, funding `1.5`, net realized P&L `53.5`, profit factor `2.5`.
- Authentication isolation, input rejection, idempotent sync, partial funding failure, cursor pagination, and upstream response parsing.

## Local modes

### Mock UI

No API, database, authentication provider, or key is needed.

```dotenv
NEXT_PUBLIC_USE_MOCK_DATA=true
```

### Real local API

The backend runs at `http://localhost:4000/api/v1` with memory persistence. Protected routes accept the development-only token `Bearer demo`.

```dotenv
NEXT_PUBLIC_USE_MOCK_DATA=false
NEXT_PUBLIC_API_BASE_URL=http://localhost:4000
NEXT_PUBLIC_API_AUTH_TOKEN=demo
```

Never deploy the development token or `DEV_AUTH_BYPASS=true`.

## Configuration needed from the owner

No Hyperliquid key or paid API plan is required.

For a persistent shared environment, provide:

1. `MONGODB_URI` — MongoDB Atlas or another TLS MongoDB connection string.
2. `FIREBASE_PROJECT_ID` — the Firebase project used by the frontend identity flow and backend token verification.
3. Firebase server credentials — preferably workload identity in the deployment platform; otherwise a service account supplied as `GOOGLE_APPLICATION_CREDENTIALS` outside the repository.
4. `WEB_ORIGIN` — deployed frontend origin for CORS.
5. `NEXT_PUBLIC_SITE_URL` — deployed frontend URL for canonical/social metadata.
6. The frontend Firebase public configuration when real Google/email sign-in is implemented: API key, auth domain, project ID, app ID, and optional measurement ID.

Do not send secrets through source control. Use the selected hosting provider's encrypted environment-variable/secret settings.

## Next integration tasks

1. Choose MongoDB and Firebase projects and populate deployment secrets.
2. Replace the current UI demonstration sign-in button with Firebase client authentication and pass fresh ID tokens through the existing API client token provider.
3. Run the same contract suite against a deployed staging API.
4. Test a representative real wallet and manually reconcile several closed fills.
5. Promote `Development` to `Release` only after the staging checklist passes.

The complete scope and acceptance checklist for this milestone are in `docs/NEXT_MVP.md`.

## Deliberate MVP limitations

- The server queue is process-local, so production horizontal scaling needs a durable worker/queue.
- HTTP history is limited to the configured lookback and the exchange's available history.
- One non-zero `closedPnl` fill currently becomes one closed-trade record; multi-fill episode grouping and funding allocation are the next ledger iteration.
- The UI sign-in interaction is a demonstration until Firebase client configuration is supplied.
- Learning Lab verdicts evaluate plan completeness, position sizing, account risk, and reward-to-risk. They do not predict market direction or label a trade as guaranteed to win.
- The practice journal is intentionally browser-local in this cut; it is not synchronized between devices.
- Previous-period comparison, user-timezone grouping, WebSockets, scheduled sync, Binance, CSV import, reports, and LLM narratives are not in this cut.
