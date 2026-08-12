# Trader Risk Cockpit API

Express/TypeScript backend for the read-only Trader Risk Cockpit MVP. It imports public Hyperliquid account history, stores auditable normalized records, and exposes dashboard and trade APIs.

## Run locally without keys

```bash
cp .env.example .env
npm install
npm run dev
```

The default API is `http://localhost:4000/api/v1`. With `DEV_AUTH_BYPASS=true`, protected requests still require the documented header, but `Bearer demo` is accepted:

```bash
curl http://localhost:4000/api/v1/connections \
  -H 'Authorization: Bearer demo'
```

Use `Bearer dev:<user-id>` to exercise user isolation locally. The server uses an in-memory repository when `MONGODB_URI` is blank. Restarting it clears demo data.

## Commands

- `npm run dev` — watch mode.
- `npm run build` — strict TypeScript build.
- `npm test` — fixture, API, analytics, auth-isolation, and adapter tests.
- `npm start` — run compiled output.

## Configuration and credentials

| Variable | Required | Purpose |
|---|---:|---|
| `PORT` | No | HTTP port; default `4000`. |
| `WEB_ORIGIN` | Yes when deployed | Explicit browser CORS origin. |
| `MONGODB_URI` | Production | Enables persistent Mongoose repositories and indexes. |
| `FIREBASE_PROJECT_ID` | Production | Firebase Admin project used to verify ID tokens. |
| `GOOGLE_APPLICATION_CREDENTIALS` | One deployment option | Path to a service-account file kept outside the repository. Prefer workload identity in managed hosting. |
| `HYPERLIQUID_INFO_URL` | No | Public Info API; no exchange key is needed. |
| `DEV_AUTH_BYPASS` | Local only | Must be `false` in production. |

There are no Binance credentials in this MVP. Do not add a service-account JSON file or exchange secret to source control.

## API

All application responses use `{ data, meta: { requestId } }`; errors use `{ error: { code, message, retryable, requestId } }`.

- `GET /health`
- `POST /connections/hyperliquid/preview`
- `POST /connections/hyperliquid`
- `GET /connections`
- `GET|PATCH|DELETE /connections/:connectionId`
- `POST /connections/:connectionId/sync`
- `GET /sync-runs/:syncRunId`
- `GET /dashboard/summary?connectionId=...&period=30d`
- `GET /trades?connectionId=...`
- `GET /trades/:tradeId`

The full contract is in `../docs/trader-risk-cockpit-mvp/contracts/openapi.yaml`.

## Architecture boundaries

- `integrations/` validates untrusted exchange responses and never writes storage.
- `repositories/` selects in-memory or MongoDB persistence without changing services.
- `modules/sync/` owns idempotency, source overlap, normalization orchestration, and partial-run behavior.
- `modules/analytics/` performs deterministic `decimal.js` calculations; money remains strings over HTTP and Decimal128 in MongoDB.
- `models/` declares the documented indexes for connections, sync runs, raw events, ledger entries, position snapshots, analytics snapshots, insights, and closed trades.

## Current MVP limitations

- The queue is process-local and concurrency-one; a durable worker is required before horizontal scaling.
- Initial HTTP history is split into seven-day windows and limited to the configured 90-day lookback. Exchange caps can still make coverage partial.
- Each Hyperliquid fill with non-zero `closedPnl` is represented as one closed-trade aggregate. Multi-fill episode grouping, partial-close allocation, and funding-to-trade allocation require the next normalization iteration.
- Previous-period comparisons, equity-based drawdown percentage, user timezone grouping, WebSockets, scheduled sync, Binance, CSV import, reports, and LLM commentary are outside this backend cut.
- Adding a public wallet does not prove ownership. Signed-wallet ownership challenges are a future control.
