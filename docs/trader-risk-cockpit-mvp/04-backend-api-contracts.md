# Backend API Contracts

The machine-readable source is [contracts/openapi.yaml](./contracts/openapi.yaml). This document explains behavior that is easy to miss when reading schemas.

## Conventions

- Base path: `/api/v1`.
- JSON content type except future CSV upload routes.
- All protected routes require `Authorization: Bearer <Firebase ID token>`.
- All timestamps are ISO 8601 UTC strings.
- All monetary, price, rate, percentage, and quantity values are decimal strings.
- IDs are opaque strings; clients must not infer that they are MongoDB ObjectIds.
- Unknown JSON fields are rejected for mutation requests.

## Response envelopes

Success:

```json
{
  "data": {},
  "meta": {
    "requestId": "req_01J..."
  }
}
```

Cursor collection:

```json
{
  "data": [],
  "meta": {
    "requestId": "req_01J...",
    "nextCursor": "eyJ0aW1lIjoiLi4uIn0",
    "hasMore": true
  }
}
```

Error:

```json
{
  "error": {
    "code": "UPSTREAM_RATE_LIMITED",
    "message": "Hyperliquid is temporarily rate limiting requests.",
    "retryable": true,
    "details": { "retryAfterSeconds": 12 },
    "requestId": "req_01J..."
  }
}
```

Do not send stack traces, upstream response bodies, Firebase details, or secret values to clients.

## Error codes

| HTTP | Code | Meaning |
|---:|---|---|
| 400 | `VALIDATION_FAILED` | Params/body do not satisfy the contract |
| 401 | `AUTH_REQUIRED` | Bearer token missing, expired, or invalid |
| 403 | `FORBIDDEN` | Authenticated but not allowed to access the resource |
| 404 | `CONNECTION_NOT_FOUND` | Resource absent or not owned by the caller |
| 409 | `CONNECTION_EXISTS` | Active wallet connection already exists |
| 409 | `SYNC_IN_PROGRESS` | A recent run already owns the connection lock |
| 422 | `EXCHANGE_IDENTITY_INVALID` | Address is valid in shape but rejected/unusable upstream |
| 429 | `RATE_LIMITED` | Product-level throttling |
| 502 | `UPSTREAM_INVALID_RESPONSE` | Exchange returned an unexpected schema |
| 503 | `UPSTREAM_UNAVAILABLE` | Exchange timeout or service failure |
| 503 | `UPSTREAM_RATE_LIMITED` | Exchange rate limit; retry later |
| 500 | `INTERNAL_ERROR` | Unexpected application failure |

Return `404`, rather than `403`, when a connection exists but belongs to another user. This reduces resource enumeration.

## Endpoints

### `GET /health`

Public liveness endpoint. It must not reveal dependency secrets.

Response:

```json
{
  "data": {
    "status": "ok",
    "version": "0.1.0",
    "time": "2026-08-12T10:00:00.000Z"
  },
  "meta": { "requestId": "req_..." }
}
```

### `POST /connections/hyperliquid/preview`

Validates the address by requesting a current public account state. Does not persist a connection.

Request:

```json
{ "walletAddress": "0x1111111111111111111111111111111111111111" }
```

Response `200`:

```json
{
  "data": {
    "walletAddress": "0x1111...1111",
    "accountValue": "24580.42",
    "openPositionCount": 2,
    "mostRecentActivityAt": "2026-08-11T19:02:13.000Z"
  },
  "meta": { "requestId": "req_..." }
}
```

### `POST /connections/hyperliquid`

Creates an active connection. It does not automatically start a sync at the API layer; the UI calls the sync route after creation, making failures and retries explicit.

Request:

```json
{
  "walletAddress": "0x1111111111111111111111111111111111111111",
  "label": "Main perps"
}
```

Response `201` returns a `ConnectionDto`.

### `GET /connections`

Returns active connections owned by the caller, newest first. Weekend MVP does not paginate this small collection.

### `GET /connections/{connectionId}`

Returns one connection, including coverage and last sync summary.

### `PATCH /connections/{connectionId}`

Only changes the label.

```json
{ "label": "Trading wallet" }
```

### `DELETE /connections/{connectionId}`

Soft deletes the connection and returns `204`. Future asynchronous cleanup may purge imported records. It never makes an exchange call.

### `POST /connections/{connectionId}/sync`

Creates or returns a synchronization run.

Headers:

- `Idempotency-Key`: optional, recommended UUID generated once per user action.

Request:

```json
{ "mode": "incremental" }
```

`full` mode is supported for developer/admin repair but should not be exposed as a normal UI control during the weekend.

Response `202`:

```json
{
  "data": {
    "id": "syn_01J...",
    "connectionId": "con_01J...",
    "status": "queued",
    "stage": "queued",
    "progress": { "completed": 0, "total": 5 },
    "counts": { "received": 0, "inserted": 0, "duplicates": 0, "normalized": 0 },
    "warnings": [],
    "createdAt": "2026-08-12T10:00:00.000Z"
  },
  "meta": { "requestId": "req_..." }
}
```

Idempotency behavior:

- Same connection and same key returns the original run for at least 24 hours.
- A new key while another run is queued/running returns `409 SYNC_IN_PROGRESS` plus the active run ID.
- Retrying after a terminal `failed` run creates a new run.

### `GET /sync-runs/{syncRunId}`

Returns run progress. Poll every two seconds; stop at `succeeded`, `partial`, or `failed`.

### `GET /dashboard/summary`

Query:

- `connectionId`: required.
- `period`: `7d|30d|90d|all`, default `30d`.

Response contains:

- `period` and `freshness`.
- `metrics`.
- Daily cumulative series.
- Cost components.
- Symbol/time/day breakdowns.
- Insights with evidence.
- Data-quality coverage and warnings.

Metrics are computed from normalized entries whose `occurredAt` falls inside the period. `all` begins at known coverage start.

### `GET /trades`

Query:

- `connectionId` required.
- `from`, `to` optional ISO timestamps.
- `symbol` repeatable or comma-delimited; choose one server convention and document it in generated client code.
- `side=long|short`.
- `result=win|loss|breakeven`.
- `timeBucket` optional `0-4|4-8|8-12|12-16|16-20|20-24`, interpreted in the user's configured timezone.
- `limit` default 50, maximum 100.
- `cursor` opaque.

Sort order is closed time descending, then ID descending for stability. A cursor embeds both values and is base64url encoded; it is not accepted as a database expression.

### `GET /trades/{tradeId}`

Returns the closed-trade aggregate plus all linked fills, fees, funding allocation if available, and raw source references. Raw payload content may be summarized rather than returned verbatim.

## Internal service contracts

HTTP controllers should call services with explicit ownership arguments:

```ts
getDashboard(input: {
  userId: string;
  connectionId: string;
  period: AnalysisPeriod;
}): Promise<DashboardSummaryDto>;
```

Never pass a connection ID alone to a database service that returns user-owned data.

## Rate limiting and caching

- Preview: maximum 10 requests/minute/user and 30/minute/IP.
- Sync creation: maximum 5 requests/minute/user; connection lock provides additional protection.
- Dashboard/trades: maximum 120 requests/minute/user.
- Cache dashboard snapshots in Mongo keyed by source watermark; use `ETag` later if needed.
- Never cache authenticated JSON in shared public caches.

## Versioning rules

- Additive response fields are allowed within `v1`.
- Do not rename fields, change sign conventions, or change units within `v1`.
- New exchange-specific input belongs in a new creation route, not optional ambiguity in the Hyperliquid route.
- Increment `calculatorVersion` when a metric formula changes and recompute snapshots.

