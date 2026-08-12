# Exchange Integrations

## Weekend integration decision

Implement Hyperliquid over HTTP. Do not implement exchange WebSockets or accept Binance API keys during the weekend.

Neither Hyperliquid public Info API calls nor standard Binance API access normally require paying the exchange for an API subscription. Cost is not the main catch. Engineering and security are:

- Rate limits and finite history windows.
- Pagination and partial failures.
- Stable deduplication across overlapping imports.
- Signed request clock drift for Binance.
- Safe storage and rotation of API secrets.
- Exchange-specific P&L, funding, transfer, and position semantics.
- Regional/API availability and user permission configuration.

## Adapter boundary

```ts
type ExchangeName = "hyperliquid" | "binance";

interface HistoryWindow {
  identity: ExchangeIdentity;
  fromMs: number;
  toMs: number;
  cursor?: string;
}

interface SourcePage<T> {
  items: T[];
  nextCursor?: string;
  coverageLimited: boolean;
}
```

Every adapter must provide stable source IDs, event time, raw payload, normalized direction/sign hints, and explicit coverage limitations. It must not write to MongoDB.

## Hyperliquid

### Authentication and cost

The public Info API accepts a wallet or subaccount address and does not need an API key for this product's read-only queries. This means the weekend connection stores no exchange secret. If the user trades through a subaccount, query the actual subaccount address, not an agent wallet.

The product should say that adding a public address is not proof of ownership. Add a signed-message challenge later if ownership claims or private annotations depend on it.

### Endpoint

```text
POST https://api.hyperliquid.xyz/info
Content-Type: application/json
```

Official references:

- [Info endpoint](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint)
- [Rate limits](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/rate-limits-and-user-limits)
- [WebSocket subscriptions](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/websocket/subscriptions)
- [Historical data](https://hyperliquid.gitbook.io/hyperliquid-docs/historical-data)

### Calls used by the MVP

Current account state:

```json
{
  "type": "clearinghouseState",
  "user": "0x1111111111111111111111111111111111111111"
}
```

Fills by time:

```json
{
  "type": "userFillsByTime",
  "user": "0x1111111111111111111111111111111111111111",
  "startTime": 1786464000000,
  "endTime": 1786550400000,
  "aggregateByTime": false
}
```

Funding history:

```json
{
  "type": "userFunding",
  "user": "0x1111111111111111111111111111111111111111",
  "startTime": 1786464000000,
  "endTime": 1786550400000
}
```

Before coding, run fixture/contract probes against the current official API because exchange payloads can add fields and request variants may evolve. Validate the fields you use, while tolerating unknown additive response fields.

### Pagination and history

- `userFillsByTime` responses are capped; official documentation notes a maximum response size and access to only the most recent fill history window.
- Request bounded time windows. Start with 24-hour windows and shrink when a response hits the cap.
- Advance using the last returned event timestamp plus one millisecond, but also overlap the next scheduled sync by five minutes.
- Deduplicate by a stable source identifier. For fills, prefer the exchange hash/time/coin/direction combination when a single stable ID is not supplied.
- Mark `coverage.limitedBySource = true` when the requested start predates accessible API data.
- Older monthly archive ingestion is explicitly outside the weekend scope.

### Source ID derivation

Use native identifiers where possible. If one event lacks a globally stable ID:

```text
sha256(exchange | wallet | eventType | time | symbol | nativeHash | distinguishingFields)
```

Canonicalize field order and decimal text before hashing. Never hash the complete JSON serialization with unstable property ordering.

### Rate limiting and resiliency

- Global client concurrency: 2; sync queue concurrency: 1.
- HTTP timeout: 10 seconds.
- Retry network failure, `408`, `429`, and `5xx` up to three attempts.
- Exponential backoff with jitter: approximately 500 ms, 1.5 s, 4 s; honor `Retry-After` when present.
- Do not retry validation failures or unexpected `4xx` responses.
- Persist the last completed page boundary only after its raw records are safely upserted.
- If fills succeed but funding fails, continue positions, mark the run `partial`, and warn that net P&L may be incomplete.

### Response validation

Use Zod passthrough objects:

- Required fields used in calculations must parse successfully.
- Decimal-like values remain strings until passed to `decimal.js`.
- Unknown fields are retained in raw payloads and ignored by normalization.
- A missing required financial field produces `UPSTREAM_INVALID_RESPONSE`; it does not default to zero.

### Why HTTP polling is enough

The dashboard is a journal/review tool, not a liquidation alarm. Manual sync and optional periodic HTTP sync meet the MVP promise. Later, Hyperliquid offers WebSocket subscriptions such as user fills, funding, ledger updates, account state, and order updates; use those only when real-time alerting becomes a validated requirement.

## Binance future adapter

### Why it is not in the weekend critical path

Binance Futures requires signed USER_DATA requests, timestamp/`recvWindow` handling, secure key storage, symbol-specific pagination, permission education, and regional testing. A rushed implementation creates more product risk than value.

### User permission policy

When implemented:

- Ask users to create a dedicated API key.
- Require read permission only.
- Tell users to keep trading disabled and withdrawals disabled.
- Recommend IP allowlisting when deployment egress IPs are stable.
- Reject or warn when supplied permissions exceed read-only needs, where the API exposes that metadata.
- Store the API secret only in a managed secret store; Mongo stores an opaque `credentialRef`.
- Encrypt key identifiers at rest as well if they are not required for display.

### USDⓈ-M Futures REST calls

The adapter contract should cover the current official routes:

| Purpose | Route |
|---|---|
| Account state | `GET /fapi/v3/account` |
| Positions | `GET /fapi/v3/positionRisk` |
| Account trades | `GET /fapi/v1/userTrades` |
| Income/funding/fees | `GET /fapi/v1/income` |
| Orders | `GET /fapi/v1/allOrders` |
| Commission | `GET /fapi/v1/commissionRate` |
| Leverage brackets | `GET /fapi/v1/leverageBracket` |
| Large historical exports | `/fapi/v1/trade/asyn`, `/income/asyn`, `/order/asyn` and their ID routes |

Official references:

- [Binance derivatives REST API catalog](https://developers.binance.com/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/rest-api)
- [Binance API catalog](https://developers.binance.com/en/docs/catalog)

### Signing flow

1. Synchronize server time and track offset.
2. Build a canonical query string including `timestamp` and a small `recvWindow`.
3. HMAC-SHA256 sign with the secret.
4. Send API key in the official key header.
5. On timestamp errors, refresh time offset once; do not enter an unlimited retry loop.

The signer belongs below the adapter and must redact query signatures, key headers, and secret material from logs.

### Binance CSV fallback

If time remains, implement CSV as a separate connection type:

- Upload on the backend only; size limit 10 MB.
- Detect the known export schema by required headers.
- Parse rows as strings and validate every decimal/timestamp.
- Show a preview with accepted/rejected counts before committing.
- Hash file bytes and row identity for repeatable imports.
- Store rejected row number and reason; never silently skip malformed rows.

CSV is not automatically equivalent to API completeness. The UI must state which exports are required for fills, income/funding, and transfers.

## Integration observability

Log structured fields only:

```json
{
  "event": "exchange_request_completed",
  "exchange": "hyperliquid",
  "operation": "userFillsByTime",
  "requestId": "req_...",
  "syncRunId": "syn_...",
  "status": 200,
  "durationMs": 412,
  "itemCount": 382,
  "attempt": 1
}
```

Do not log full wallet histories by default. It is acceptable to log an abbreviated or one-way-hashed wallet identifier for correlation.

