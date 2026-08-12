# Trader Risk Cockpit

Trader Risk Cockpit is a read-only crypto trading analytics product designed to answer:

1. What did I actually make after fees and funding?
2. Where am I taking the most risk?
3. Which repeated trading behaviors are hurting performance?

The first MVP connects a public Hyperliquid wallet, imports fills and funding history, normalizes those events into an auditable ledger, and presents evidence-backed performance and behavior insights.

## Current implementation

The `Development` branch contains the working full-stack MVP foundation:

- `web/` — responsive Trader Cockpit UI with onboarding, dashboard, trades, connections, all data-quality states, and deterministic mock mode.
- `server/` — Express/TypeScript API with public Hyperliquid integration, Firebase-ready authentication, in-memory or MongoDB repositories, synchronization, analytics, and tests.
- `docs/` — architecture, product, data model, OpenAPI, DTO, testing, and implementation documents.

See [Implementation status](./docs/IMPLEMENTATION_STATUS.md) for what works, how the mock/API contract is wired, and what configuration is still required.

## Run tonight's build

Mock UI, requiring no credentials:

```bash
cd web
cp .env.example .env
npm install
npm run dev
```

API in zero-key development mode:

```bash
cd server
cp .env.example .env
npm install
npm run dev
```

To connect the UI to the local API, set these values in `web/.env` and restart the UI:

```dotenv
NEXT_PUBLIC_USE_MOCK_DATA=false
NEXT_PUBLIC_API_BASE_URL=http://localhost:4000
NEXT_PUBLIC_API_AUTH_TOKEN=demo
```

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
