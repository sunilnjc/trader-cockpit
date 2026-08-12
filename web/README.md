# Trader Cockpit Web

Responsive Vinext/React frontend for the Trader Risk Cockpit.

## Run with mock contracts

```bash
cp .env.example .env
npm install
npm run dev
```

The default environment uses deterministic fixtures, so every screen and data-quality state works without an API, database, or credentials.

## Connect the local backend

Start `../server` on port `4000`, then configure:

```dotenv
NEXT_PUBLIC_USE_MOCK_DATA=false
NEXT_PUBLIC_API_BASE_URL=http://localhost:4000
NEXT_PUBLIC_API_AUTH_TOKEN=demo
NEXT_PUBLIC_SITE_URL=http://localhost:3001
```

`NEXT_PUBLIC_API_AUTH_TOKEN=demo` is development-only. Production authentication must obtain a Firebase ID token and attach it through the API client's token provider.

## Commands

- `npm run dev` — local development.
- `npm run build` — production Sites-compatible build.
- `npm run lint` — ESLint validation.
- `npm test` — build, rendered HTML checks, and backend-to-UI contract adapter tests.

## Structure

- `app/components/product/` — dashboard, onboarding, trades, connections, charts, and interaction states.
- `app/components/ui/` — accessible shared primitives.
- `app/components/shell/` — responsive shell components.
- `app/lib/api-client.ts` — real API adapter and zero-config mock switch.
- `app/lib/mock-data.ts` — deterministic presentation fixtures.
- `app/types/product.ts` — UI presentation models, intentionally separate from OpenAPI DTOs.
- `tests/api-contract.test.ts` — field and signed-decimal contract mapping checks.
