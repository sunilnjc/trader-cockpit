# MongoDB Data Model

## Storage rules

- Store timestamps as UTC BSON dates and serialize them as ISO 8601.
- Store money, quantity, price, P&L, and rates as MongoDB `Decimal128`.
- Serialize decimal values as strings in every API response.
- Store wallet addresses normalized to lowercase.
- Preserve raw source data needed for auditing; never mutate it after insertion.
- Every user-owned document includes `userId`, copied from the verified Firebase `uid`.

## Collection relationship

```mermaid
erDiagram
    PROFILE ||--o{ EXCHANGE_CONNECTION : owns
    EXCHANGE_CONNECTION ||--o{ SYNC_RUN : starts
    EXCHANGE_CONNECTION ||--o{ RAW_EXCHANGE_EVENT : imports
    RAW_EXCHANGE_EVENT ||--o{ LEDGER_ENTRY : normalizes_to
    EXCHANGE_CONNECTION ||--o{ POSITION_SNAPSHOT : captures
    EXCHANGE_CONNECTION ||--o{ ANALYTICS_SNAPSHOT : computes
    ANALYTICS_SNAPSHOT ||--o{ INSIGHT : contains
```

## `profiles`

```ts
{
  _id: ObjectId,
  userId: string,                 // Firebase uid
  email?: string,
  timezone: string,               // IANA name, default UTC
  reportingCurrency: "USD",
  createdAt: Date,
  updatedAt: Date
}
```

Indexes:

- Unique `{ userId: 1 }`.

## `exchange_connections`

```ts
{
  _id: ObjectId,
  userId: string,
  exchange: "hyperliquid" | "binance_csv" | "binance_api",
  label: string,
  identity: {
    walletAddress?: string,
    accountReference?: string
  },
  credentialRef?: string,         // future secret-manager reference; never raw secret
  status: "active" | "error" | "deleted",
  syncCursor: {
    fillsAfterMs?: number,
    fundingAfterMs?: number,
    latestSourceTimeMs?: number
  },
  coverage: {
    from?: Date,
    to?: Date,
    limitedBySource: boolean
  },
  lastSyncAt?: Date,
  lastSuccessfulSyncAt?: Date,
  lastError?: { code: string, message: string, at: Date },
  deletedAt?: Date,
  createdAt: Date,
  updatedAt: Date
}
```

Indexes:

- `{ userId: 1, status: 1 }`.
- Unique partial `{ userId: 1, exchange: 1, "identity.walletAddress": 1 }` where `status != deleted`.

## `sync_runs`

```ts
{
  _id: ObjectId,
  userId: string,
  connectionId: ObjectId,
  idempotencyKey?: string,
  status: "queued" | "running" | "succeeded" | "partial" | "failed",
  stage: "queued" | "fills" | "funding" | "positions" | "normalize" | "reconcile" | "done",
  progress: { completed: number, total: number },
  window: { from: Date, to: Date },
  counts: {
    received: number,
    inserted: number,
    duplicates: number,
    normalized: number
  },
  warnings: Array<{ code: string, message: string }>,
  error?: { code: string, message: string, retryable: boolean },
  startedAt?: Date,
  finishedAt?: Date,
  createdAt: Date,
  updatedAt: Date
}
```

Indexes:

- `{ userId: 1, connectionId: 1, createdAt: -1 }`.
- Unique partial `{ connectionId: 1, idempotencyKey: 1 }` when key exists.
- Partial unique lock can be emulated in application logic by rejecting any recent `queued|running` run for a connection.
- Optional TTL `{ createdAt: 1 }` after 90 days, but only after operational needs are understood.

## `raw_exchange_events`

```ts
{
  _id: ObjectId,
  userId: string,
  connectionId: ObjectId,
  exchange: "hyperliquid" | "binance",
  eventType: "fill" | "funding" | "ledger" | "account_state",
  sourceEventId: string,
  sourceTime: Date,
  fetchedAt: Date,
  payloadVersion: number,
  payload: object,
  normalizedAt?: Date,
  createdAt: Date
}
```

Indexes:

- Unique `{ connectionId: 1, eventType: 1, sourceEventId: 1 }`.
- `{ connectionId: 1, sourceTime: 1 }`.
- `{ connectionId: 1, normalizedAt: 1 }`.

For an account-state snapshot without a stable exchange ID, derive `sourceEventId = sha256(connectionId + fetchedAtRoundedToMinute + canonicalPayload)`.

## `ledger_entries`

```ts
{
  _id: ObjectId,
  userId: string,
  connectionId: ObjectId,
  rawEventId: ObjectId,
  sourceEventId: string,
  entryKey: string,                // stable key including component type
  occurredAt: Date,
  type: "trade_fill" | "realized_pnl" | "fee" | "funding" |
        "rebate" | "deposit" | "withdrawal" | "transfer" | "liquidation",
  symbol?: string,
  side?: "long" | "short",
  quantity?: Decimal128,
  price?: Decimal128,
  notional?: Decimal128,
  amount: Decimal128,              // signed reporting-currency amount
  currency: string,
  tradeGroupKey?: string,          // groups entries belonging to a fill/closed position
  metadata: {
    feeType?: string,
    orderId?: string,
    transactionHash?: string,
    isMaker?: boolean
  },
  createdAt: Date
}
```

Sign convention:

- Profit, funding received, rebates, and deposits are positive.
- Loss, fee, funding paid, and withdrawals are negative.
- `trade_fill` may use `amount = 0`; its quantity/price/notional describe execution.

Indexes:

- Unique `{ connectionId: 1, entryKey: 1 }`.
- `{ connectionId: 1, occurredAt: -1 }`.
- `{ connectionId: 1, type: 1, occurredAt: -1 }`.
- `{ connectionId: 1, symbol: 1, occurredAt: -1 }`.
- `{ connectionId: 1, tradeGroupKey: 1 }`.

## `position_snapshots`

```ts
{
  _id: ObjectId,
  userId: string,
  connectionId: ObjectId,
  capturedAt: Date,
  accountValue: Decimal128,
  marginUsed?: Decimal128,
  withdrawable?: Decimal128,
  positions: Array<{
    symbol: string,
    side: "long" | "short",
    size: Decimal128,
    entryPrice?: Decimal128,
    markPrice?: Decimal128,
    notional?: Decimal128,
    leverage?: Decimal128,
    liquidationPrice?: Decimal128,
    unrealizedPnl?: Decimal128
  }>,
  createdAt: Date
}
```

Indexes:

- `{ connectionId: 1, capturedAt: -1 }`.
- Optional retention after product requirements are known; do not TTL the only reconciliation history.

## `analytics_snapshots`

```ts
{
  _id: ObjectId,
  userId: string,
  connectionId: ObjectId,
  period: "7d" | "30d" | "90d" | "all",
  periodFrom: Date,
  periodTo: Date,
  sourceWatermark: Date,
  calculatorVersion: number,
  metrics: object,
  series: object,
  breakdowns: object,
  dataQuality: object,
  calculatedAt: Date,
  createdAt: Date
}
```

Indexes:

- Unique `{ connectionId: 1, period: 1, sourceWatermark: 1, calculatorVersion: 1 }`.
- `{ connectionId: 1, calculatedAt: -1 }`.

## `insights`

```ts
{
  _id: ObjectId,
  userId: string,
  connectionId: ObjectId,
  analyticsSnapshotId: ObjectId,
  ruleId: string,
  ruleVersion: number,
  severity: "watch" | "important" | "positive",
  title: string,
  explanation: string,
  evidence: {
    sampleSize: number,
    values: Record<string, string>,
    tradeIds?: ObjectId[]
  },
  filterQuery?: string,
  createdAt: Date
}
```

Indexes:

- Unique `{ analyticsSnapshotId: 1, ruleId: 1 }`.

## Closed-trade grouping

Exchange fills do not always arrive as one clean “trade.” For the MVP:

1. Sort fills by wallet, symbol, and time.
2. Maintain signed position quantity and weighted average entry.
3. A fill that reduces absolute position realizes part of a closed trade.
4. Allocate fill fee proportionally between closing and opening portions when a fill flips the position.
5. Generate a stable `tradeGroupKey` from connection, symbol, opening episode, and closing sequence.
6. Test partial closes and position flips with golden fixtures.

If Hyperliquid provides realized `closedPnl` on a fill, preserve it as the source of truth and use the position engine primarily for grouping and validation.

## Reconciliation invariants

- Sum of `realized_pnl` ledger entries equals reported closed P&L within a small decimal tolerance.
- Sum of `fee`, `funding`, and `rebate` entries equals dashboard cost components.
- `netRealizedPnl = grossRealizedPnl + fees + funding + rebates`, because costs already carry negative signs.
- `ending equity ≈ opening equity + deposits + withdrawals + net realized P&L + unrealized P&L`, with transfers handled according to source semantics.
- A mismatch creates a data-quality warning; it is never silently rounded away.

