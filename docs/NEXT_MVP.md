# Next MVP — Trusted Real-Data Staging

## Outcome

Turn the current mock-ready product into a private staging system where one user can sign in, add a public Hyperliquid wallet, synchronize real historical activity, and see persistent results that can be reconciled against the exchange.

This milestone does **not** place trades, hold funds, request private exchange keys, or make market predictions.

## Why this is next

The frontend screens, backend routes, mock contract adapter, public Hyperliquid connector, and core calculations already exist. The largest remaining product risk is trust: authentication, persistence, end-to-end integration, and ledger correctness with real-world fills.

## Delivery sequence

### 1. Private staging foundation

- Create the Firebase project and enable the selected sign-in method.
- Create the MongoDB database and apply the documented indexes.
- Deploy the API with encrypted environment variables.
- Restrict CORS to the staging frontend origin.
- Disable every development authentication bypass.

### 2. Real frontend authentication

- Replace the demonstration sign-in with Firebase client authentication.
- Send a fresh Firebase ID token through the existing API client.
- Handle signed-out, expired-token, retry, and unauthorized states.
- Verify that one user cannot read another user's connection or trades.

### 3. First end-to-end wallet sync

- Add one representative public Hyperliquid wallet address.
- Preview it, confirm it, start a sync, and poll the sync status.
- Persist the connection, sync run, fills, funding, normalized trades, and summaries.
- Refresh and restart services to prove the data survives.

### 4. Ledger correctness pass

- Group related partial fills into a single closed-trade episode.
- Allocate funding and fees consistently across each episode.
- Reconcile at least five representative closed trades by hand.
- Show partial-history or upstream-error warnings instead of silently presenting incomplete data.

### 5. Operational readiness

- Add structured error monitoring and basic sync metrics.
- Add a staging smoke test covering sign-in → connect → sync → dashboard → trade detail.
- Document backup, secret rotation, rollback, and data-deletion procedures.
- Keep the current process-local queue for a single staging instance; introduce a durable queue only before horizontal scaling or scheduled synchronization.

## Acceptance checklist

The MVP is ready for `Release` when:

1. A new user can sign in without a development token.
2. The user can add a public wallet and complete a sync.
3. Dashboard totals and several trade details reconcile with source activity.
4. Data persists across browser sessions and API restarts.
5. Incomplete or failed imports are clearly marked.
6. Authentication isolation, contract tests, frontend tests, and backend tests pass in staging.
7. No private key, seed phrase, exchange secret, or trading permission is requested.

## Inputs needed from the owner

- `MONGODB_URI`
- `FIREBASE_PROJECT_ID`
- Firebase frontend public configuration
- Firebase server identity through workload identity or `GOOGLE_APPLICATION_CREDENTIALS`
- The selected backend hosting URL
- `WEB_ORIGIN` and `NEXT_PUBLIC_SITE_URL`

No Hyperliquid API key or paid Hyperliquid API plan is needed for the current public read-only integration.

## Explicitly later

- Binance integration
- Live order execution
- AI-generated market calls or “buy/sell now” advice
- Cross-device learning journal sync
- Historical outcome probabilities, until the dataset and evaluation method are defined and validated
- Scheduled sync, WebSockets, mobile push notifications, tax exports, and multi-exchange portfolio views
