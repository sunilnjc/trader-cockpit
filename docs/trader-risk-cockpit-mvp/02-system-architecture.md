# System Architecture

## Context

The product is a read-only analytics system. The browser never calls an exchange directly and never receives exchange credentials. The API owns synchronization, normalization, calculation, and authorization.

```mermaid
flowchart LR
    U["Trader"] --> W["React web app"]
    W --> F["Firebase Auth"]
    W -->|"Bearer ID token"| A["Express API"]
    A --> M["Firebase Admin verification"]
    A --> Q["In-process sync queue"]
    Q --> H["Hyperliquid Info API"]
    Q --> D[("MongoDB")]
    A --> D
    A --> E["Analytics engine"]
    E --> D
```

## Runtime components

### React web application

- Handles sign-in, routing, connection onboarding, dashboard presentation, polling, and local filter state.
- Uses TanStack Query for server state and cache invalidation.
- Uses Firebase only for authentication; it does not read application records directly.
- Converts no monetary string to a JavaScript number unless it is only for chart coordinates. Raw values and table values remain decimal strings.

### Express API

- Verifies Firebase ID tokens.
- Enforces resource ownership using the verified Firebase `uid`.
- Validates all request params and bodies with Zod.
- Exposes versioned routes under `/api/v1`.
- Creates request IDs and consistent success/error envelopes.

### Exchange adapter

- Encapsulates exchange-specific HTTP requests and response mapping.
- Returns typed source records to the ingestion layer.
- Does not write MongoDB, calculate product metrics, or know about HTTP responses.

```ts
interface ExchangeAdapter {
  preview(identity: ExchangeIdentity): Promise<ConnectionPreview>;
  fetchFills(input: HistoryWindow): AsyncIterable<SourcePage<SourceFill>>;
  fetchFunding(input: HistoryWindow): AsyncIterable<SourcePage<SourceFunding>>;
  fetchAccountState(identity: ExchangeIdentity): Promise<SourceAccountState>;
}
```

### Ingestion and normalization

- Ingestion stores immutable source events with idempotent keys.
- Normalization converts exchange shapes into canonical ledger entries.
- Every normalized entry links back to a raw source event.
- Re-running normalization is safe because ledger entries also have deterministic unique keys.

### Analytics engine

- Queries normalized ledger entries and snapshots, never raw exchange payloads.
- Uses decimal arithmetic.
- Produces a dashboard result and deterministic insight evidence.
- May cache an analytics snapshot keyed to the latest source watermark.

### Synchronization queue

The weekend version is deliberately small:

- A process-local FIFO with concurrency `1`.
- The persisted `sync_runs` record is the source of truth for UI status.
- On application startup, any `queued` or `running` run older than ten minutes is marked `failed` with code `WORKER_RESTARTED`; the user can retry.
- A per-connection lock prevents concurrent syncs.

This queue is acceptable for a single API instance demonstration. Before horizontal scaling, replace it with BullMQ/Redis, Cloud Tasks, or another durable job service without changing the HTTP contract.

## Main sync sequence

```mermaid
sequenceDiagram
    participant UI as React UI
    participant API as Express API
    participant DB as MongoDB
    participant W as Sync worker
    participant HL as Hyperliquid

    UI->>API: POST /connections/{id}/sync
    API->>DB: verify owner; create queued sync_run
    API-->>UI: 202 + syncRunId
    API->>W: enqueue syncRunId
    W->>DB: acquire connection lock; set running
    W->>HL: fetch fills and funding with overlap
    HL-->>W: paginated source records
    W->>DB: upsert immutable raw events
    W->>DB: upsert normalized ledger entries
    W->>HL: fetch current account state
    W->>DB: save position snapshot and cursor
    W->>DB: reconcile; set succeeded or partial
    loop Every 1–2 seconds
        UI->>API: GET /sync-runs/{id}
        API-->>UI: status and progress
    end
    UI->>API: GET /dashboard/summary
    API-->>UI: metrics, series, insights, data quality
```

## Proposed repository structure

```text
myheartswords-backend/
├── src/
│   ├── app.ts
│   ├── index.ts
│   ├── config/
│   ├── middleware/
│   │   ├── auth.ts
│   │   ├── error-handler.ts
│   │   ├── request-id.ts
│   │   └── validate.ts
│   ├── modules/
│   │   ├── connections/
│   │   ├── sync/
│   │   ├── ledger/
│   │   ├── analytics/
│   │   ├── insights/
│   │   └── reports/
│   ├── integrations/
│   │   ├── exchange-adapter.ts
│   │   ├── hyperliquid/
│   │   └── binance/              # contract/stub only for MVP
│   ├── models/
│   ├── shared/
│   │   ├── decimal.ts
│   │   ├── errors.ts
│   │   └── pagination.ts
│   └── workers/sync-queue.ts
├── web/
│   ├── src/
│   │   ├── app/
│   │   ├── api/
│   │   ├── auth/
│   │   ├── components/
│   │   ├── features/connections/
│   │   ├── features/dashboard/
│   │   ├── features/trades/
│   │   └── styles/
│   └── package.json
└── docs/trader-risk-cockpit-mvp/
```

## Boundaries and invariants

1. Exchange adapters return source data; they do not calculate business metrics.
2. Raw events are immutable and auditable.
3. The canonical ledger is exchange-independent.
4. Monetary values use `Decimal128` at rest, `decimal.js` in calculations, and strings over HTTP.
5. Unrealized P&L is never mixed into realized performance.
6. Every application query includes authenticated `userId` ownership.
7. Data completeness and freshness travel with every dashboard response.

## Configuration

Backend variables:

```dotenv
PORT=3000
MONGODB_URI=mongodb://127.0.0.1:27017/trader-risk-cockpit
HYPERLIQUID_INFO_URL=https://api.hyperliquid.xyz/info
SYNC_MAX_HISTORY_DAYS=90
SYNC_REQUEST_TIMEOUT_MS=10000
SYNC_QUEUE_CONCURRENCY=1
```

Firebase Admin should use workload/application-default credentials in deployed environments. Do not commit a service-account JSON file. The frontend has a separate set of public Firebase client configuration values.

## Production evolution

The first scaling boundary is synchronization, not the REST API. Move jobs to a durable worker when any of these occurs: multiple API instances, more than 100 active connections, syncs regularly exceed 30 seconds, or automatic schedules are introduced. Add WebSockets only for real-time risk alerts; daily/weekly journaling does not need them.

