# Trader Risk Cockpit — Weekend MVP

This folder is the implementation blueprint for a one-developer weekend MVP of a read-only crypto trading analytics product.

## Product promise

Connect a Hyperliquid wallet and answer three questions in under five minutes:

1. What did I actually make after fees and funding?
2. Where am I taking the most risk?
3. Which repeated behaviors are hurting performance?

The MVP does **not** place trades, hold funds, provide signals, or recommend assets. It analyses public Hyperliquid account history and presents deterministic, evidence-backed observations.

## Weekend scope

### Must ship

- Firebase sign-in.
- Add a Hyperliquid wallet address.
- Import fills, funding entries, and the current account state using read-only Info API calls.
- Store immutable source events and normalized ledger entries.
- Calculate net realized P&L, fees, funding, win rate, profit factor, average win/loss, and maximum drawdown.
- Show a dashboard, trade history, sync status, and at least three deterministic insights.
- Handle empty, loading, partial-history, stale-data, and failed-sync states.
- Protect user-owned application data with Firebase bearer authentication.

### Stretch only

- Binance CSV import.
- PDF/CSV reports.
- Wallet-signature ownership proof.
- Email alerts.
- An LLM-written weekly review.

### Explicitly excluded

- Trade execution or exchange write permissions.
- Live WebSockets.
- Binance API-key connection.
- Copy trading, signals, or financial advice.
- Tax-lot accounting.
- Redis, Kafka, or a separate worker deployment.
- Backfilling Hyperliquid data older than the API history window.

## Important product decision

Hyperliquid public account information can be read with a wallet address and does not require a paid API plan or a user API key. Binance read-only API access is generally not a paid product either, but it adds signed requests, key custody, permissions, regional differences, and more reconciliation work. It is designed in these documents but deliberately removed from the weekend critical path.

## Document map

| Document | What it answers |
|---|---|
| [01-weekend-build-plan.md](./01-weekend-build-plan.md) | What to build, in what order, and what to cut |
| [02-system-architecture.md](./02-system-architecture.md) | Services, modules, runtime flow, and repository layout |
| [03-ui-specification.md](./03-ui-specification.md) | Screens, components, interactions, and UI states |
| [04-backend-api-contracts.md](./04-backend-api-contracts.md) | HTTP rules, routes, examples, and error behavior |
| [05-data-model.md](./05-data-model.md) | MongoDB collections, fields, indexes, and invariants |
| [06-exchange-integrations.md](./06-exchange-integrations.md) | Hyperliquid implementation and the future Binance adapter |
| [07-testing-security-runbook.md](./07-testing-security-runbook.md) | Tests, security controls, operations, and demo checklist |
| [contracts/dtos.ts](./contracts/dtos.ts) | Shared reference DTOs and domain types |
| [contracts/openapi.yaml](./contracts/openapi.yaml) | Machine-readable MVP REST contract |

## Definition of done

The MVP is done when a new user can sign in, add a valid Hyperliquid wallet, complete a repeatable sync without duplicates, and see metrics that reconcile to stored source data. A failed external request must produce a visible retry path rather than a blank dashboard. No exchange secret or trade permission is accepted anywhere in the product.

## Architecture decisions

| Decision | Weekend choice | Upgrade path |
|---|---|---|
| Frontend | React + Vite + TypeScript | Next.js only if SSR becomes useful |
| API | Existing Express + TypeScript application | Split worker after sustained usage |
| Authentication | Firebase Auth | Add wallet signature as ownership proof |
| Database | Existing MongoDB/Mongoose | Mongo remains suitable for event + analytics data |
| Arithmetic | `decimal.js`; Mongo `Decimal128`; DTO decimal strings | Keep this invariant permanently |
| Synchronization | In-process serial queue with persisted `sync_runs` | BullMQ/Redis or managed job queue |
| Insights | Deterministic rules with evidence | Optional LLM narrative over computed facts |
| Live updates | HTTP polling | Hyperliquid WebSocket subscriptions |

:codex-annotation{index="1"}

The original “Trader risk cockpit and journal” concept is preserved, but reduced to a credible weekend build. Cross-exchange exposure, liquidation alerts, tax exports, Binance API connection, and AI reviews are roadmap items rather than hidden MVP commitments.

