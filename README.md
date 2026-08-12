# Trader Risk Cockpit

Trader Risk Cockpit is a read-only crypto trading analytics product designed to answer:

1. What did I actually make after fees and funding?
2. Where am I taking the most risk?
3. Which repeated trading behaviors are hurting performance?

The first MVP connects a public Hyperliquid wallet, imports fills and funding history, normalizes those events into an auditable ledger, and presents evidence-backed performance and behavior insights.

## Development documents

The implementation blueprint is in [`docs/trader-risk-cockpit-mvp`](./docs/trader-risk-cockpit-mvp/README.md).

It includes:

- A time-boxed weekend development sequence.
- Frontend UI and interaction specifications.
- Backend and synchronization architecture.
- MongoDB collections, indexes, and reconciliation rules.
- Hyperliquid integration details and a future Binance adapter design.
- TypeScript DTOs and a validated OpenAPI contract.
- Testing, security, operational, and release checklists.

## Branch strategy

- `main` — production-ready source and documentation.
- `Development` — active integration and feature development.
- `Release` — release stabilization and final verification before promotion to `main`.

## MVP boundary

The weekend MVP is deliberately read-only. It does not execute trades, hold funds, provide signals, accept Binance API keys, or require exchange write permissions.

