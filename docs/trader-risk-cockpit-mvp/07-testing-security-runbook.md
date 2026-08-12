# Testing, Security, and Release Runbook

## Testing strategy

The riskiest code is ingestion and calculation, not the card layout. Put most test effort into deterministic fixtures and reconciliation.

### Unit tests

#### Decimal and sign conventions

- Fee from the exchange always becomes a negative ledger amount.
- Funding received is positive; funding paid is negative.
- Net realized P&L equals gross realized P&L plus signed fees, funding, and rebates.
- Decimal addition does not introduce binary floating-point drift.
- Undefined ratios return `null`; they do not return `Infinity`, `NaN`, or zero.

#### Fill grouping

Cover:

- One open and one complete close.
- Multiple entry fills and one close.
- Partial close.
- Position flip in one fill.
- Long and short episodes.
- Same timestamp for multiple fills.
- Fee allocation during a flip.
- Liquidation/forced close when present in fixtures.

#### Metrics

- Win rate excludes open positions.
- Breakeven rule uses an explicit decimal tolerance.
- Profit factor is gross wins divided by absolute gross losses.
- Maximum drawdown uses the peak-to-subsequent-trough series.
- Period boundary handling is consistent with the user's timezone for grouping and UTC for storage.
- Previous-period comparison uses an equal-length, immediately preceding interval.

#### Insights

- Each rule enforces minimum sample size.
- Evidence values reproduce the predicate that triggered the insight.
- An insight disappears when the threshold is no longer met.
- No rule tries to infer intent, emotion, addiction, or financial suitability.

### Adapter contract tests

Use saved JSON fixtures for:

- Valid current Hyperliquid payload.
- Empty account.
- Additive unknown fields.
- Missing required field.
- Maximum-size fills page.
- Funding credit and debit.
- `429`, timeout, `500`, and invalid JSON.

These tests assert source DTOs, not MongoDB writes.

### Repository/model tests

- Raw-event unique index rejects/reuses a duplicate.
- Ledger `entryKey` is idempotent.
- Every query includes `userId` and connection ownership.
- Soft-deleted connections are excluded.
- Decimal128 values serialize to exact strings.
- Cursor ordering remains stable when two trades share a timestamp.

### API integration tests

| Scenario | Expected result |
|---|---|
| Missing bearer token | `401 AUTH_REQUIRED` |
| User A requests user B's connection | `404 CONNECTION_NOT_FOUND` |
| Invalid wallet shape | `400 VALIDATION_FAILED` |
| Duplicate wallet for same user | `409 CONNECTION_EXISTS` |
| Same idempotency key twice | Same `syncRunId` |
| Second sync while active | `409 SYNC_IN_PROGRESS` |
| Funding page fails after fills | Terminal `partial` with warning |
| Invalid cursor | `400 VALIDATION_FAILED` |
| More than 100 requested trades | `400 VALIDATION_FAILED` |

### End-to-end happy path

1. Sign in as a new user.
2. Add a valid public wallet.
3. Confirm preview values.
4. Start sync and observe progress.
5. Open dashboard and compare at least three raw fills against displayed net results.
6. Open one insight and verify its filtered evidence.
7. Trigger an incremental resync; counts do not inflate.
8. Reload the browser; state remains.

## Golden fixture dataset

Create a tiny human-verifiable fixture with these expected components:

| Event | Gross P&L | Fee | Funding | Expected net |
|---|---:|---:|---:|---:|
| BTC winning close | 100.00 | -5.00 | 0.00 | 95.00 |
| ETH losing close | -40.00 | -3.00 | 0.00 | -43.00 |
| Funding received | 0.00 | 0.00 | 2.50 | 2.50 |
| Funding paid | 0.00 | 0.00 | -1.00 | -1.00 |
| Total | 60.00 | -8.00 | 1.50 | 53.50 |

The golden dashboard must therefore show:

- Gross realized P&L `60.00`.
- Fees `-8.00` under the ledger sign convention.
- Net funding `1.50`.
- Net realized P&L `53.50`.
- Win rate `50.00` with 1 win and 2 closed trades.
- Profit factor `2.50` before fees, if defined over gross trade outcomes.

Document whether UI “Trading costs” shows signed `-8.00` or display magnitude `8.00`; the API remains signed.

## Security model

### Threat boundaries

- Browser input and all exchange responses are untrusted.
- Firebase token verification proves application identity, not ownership of a public wallet address.
- The Hyperliquid address is public financial activity but should still be treated as sensitive user-associated data.
- Future Binance credentials would be secrets with meaningful account-read exposure even if trading is disabled.

### Required MVP controls

1. Verify Firebase token signature, issuer, audience, and expiry using Firebase Admin.
2. Derive `userId` only from the verified token; never accept it in body/query params.
3. Query resources with both `_id` and `userId`.
4. Validate request and upstream response schemas.
5. Rate-limit preview, sync, and general API routes.
6. Limit JSON body size to 100 KB and future CSV files to 10 MB.
7. Configure CORS with the explicit frontend origin; do not use wildcard origins with credentials.
8. Add Helmet headers and disable the Express-powered-by header.
9. Redact authorization headers, tokens, wallet history payloads, and any future signatures/secrets from logs.
10. Use HTTPS in every deployed environment.
11. Keep service-account credentials outside source control.
12. Return generic external messages with a request ID; keep diagnostic details server-side.

### Firebase setup catch

The current backend imports `serviceAccountKey.json` directly. That is convenient locally but must not be committed or baked into an image. Prefer application-default credentials or a secret-mounted file selected by environment. Add a startup check that fails clearly when credentials are absent.

### Future Binance secret design

- The API accepts a key/secret once over TLS.
- It immediately stores them in a managed secret service and receives an opaque reference.
- MongoDB stores the reference and masked display metadata only.
- Decryption is available only to the sync worker identity.
- Deletion removes both the application connection and secret.
- Rotation creates a new secret version and tests account access before activation.
- Never expose secret values through read APIs or logs.

## Privacy and product safety

- State that analytics are informational and not financial advice.
- Avoid “you should buy/sell” language.
- Let the user delete a connection and its imported data.
- Define a retention policy before a public launch.
- Provide a disclosure that public-wallet data is processed and associated with the signed-in profile.
- Do not use imported trading data to train models without separate, explicit consent.

## Observability

Every request log includes:

- `requestId`, method, route template, status, duration.
- Authenticated user as a stable one-way hash, not email.
- For sync routes: `connectionId`, `syncRunId`, exchange, stage, counts.
- For upstream requests: operation, attempt, status, duration, rate-limit metadata.

Metrics worth collecting after MVP:

- Sync success/partial/failure rate.
- Upstream latency and `429` rate.
- Raw events received versus inserted.
- Reconciliation warning rate.
- Dashboard calculation latency and cache hit rate.
- Active connections and last-success age.

## Local runbook

### Prerequisites

- Node.js version supported by the existing project.
- Reachable MongoDB.
- Firebase project/client configuration.
- Firebase Admin credentials through application-default credentials or a local ignored secret.

### Start sequence

1. Copy environment examples and populate local values.
2. Start MongoDB.
3. Install root and `web/` dependencies.
4. Start the API in development mode.
5. Start the Vite web application.
6. Confirm `/api/v1/health` before testing authentication.
7. Run unit/integration tests before using a real wallet.

### Common failures

| Symptom | Check |
|---|---|
| `401` on every API call | Firebase project IDs match client and Admin configuration |
| Hyperliquid preview times out | Info URL, local network, 10-second timeout, upstream status |
| Duplicate counts grow | Unique source ID composition and database index creation |
| P&L differs by a small amount | Fee/funding signs, decimal parsing, partial close grouping |
| P&L differs materially | Missing history page, capped response, position flip, source coverage warning |
| Sync stuck after restart | Startup reconciliation of stale `queued/running` runs |
| Dashboard looks current but isn't | `dataQuality.lastSuccessfulSyncAt` and source watermark invalidation |

## Release gate

All items are required for a public demo:

- [ ] No exchange key, Firebase Admin secret, or Mongo URI is committed.
- [ ] Auth isolation tests pass.
- [ ] Golden ledger and analytics tests pass.
- [ ] Duplicate sync creates zero additional financial entries.
- [ ] Partial funding failure produces a visible caveat.
- [ ] Invalid upstream payload does not default missing money to zero.
- [ ] Mobile and keyboard flows work.
- [ ] Privacy/public-wallet disclosure is visible.
- [ ] Error logs can be correlated by request ID.
- [ ] Known history-window limitations are documented in the UI.
- [ ] Demo wallet values were manually spot-checked.

## Two-minute demo script

1. “This is a read-only review tool; it cannot place trades.”
2. Add a public Hyperliquid wallet and show the account preview.
3. Start sync and briefly show stage/progress.
4. Lead with net realized P&L after fees and funding.
5. Open cost drag and one behavior insight.
6. Click through to the supporting trades.
7. Point out freshness/coverage so the audience knows when data is partial.
8. End with the roadmap: Binance read-only adapter, durable scheduled sync, weekly report, and alerts.

