# UI Specification

## Experience goal

The interface should feel like a risk review, not another trading terminal. The visual hierarchy is:

1. Net result after costs.
2. Whether the data is complete and fresh.
3. The behavior or concentration that deserves attention.
4. Evidence in charts and individual trades.

## Information architecture

```text
/login
/onboarding
/dashboard
/trades
/connections
```

The weekend build may implement `/dashboard` and `/trades` as tabs on one page. URLs should still hold filters so insight links are shareable within the signed-in session.

## Application shell

### Desktop

- Left navigation: Overview, Trades, Connections.
- Top bar: selected connection, analysis period, last-synced time, Sync button, profile menu.
- Main content: maximum width 1440 px, 24 px outer spacing.

### Mobile

- Compact top bar with wallet label and overflow menu.
- Period selector below the title.
- Single-column cards.
- Trades become a horizontally scrollable table or compact list.

## Design tokens

| Token | Suggested value | Use |
|---|---|---|
| Background | `#07111F` | App surface |
| Raised surface | `#0D1B2A` | Cards and dialogs |
| Primary text | `#F3F7FA` | Titles and values |
| Secondary text | `#94A7B8` | Labels and explanations |
| Accent | `#39D0C8` | Actions and selected states |
| Positive | `#42C77A` | Positive amount plus icon/label |
| Negative | `#FF6B6B` | Loss plus icon/label |
| Warning | `#F2B84B` | Partial/stale data |
| Border | `#203448` | Card and input boundaries |

Do not communicate profit/loss using color alone. Include `+`/`−`, an arrow or icon, and text such as “profit” or “loss” where context is ambiguous.

## Screen 1 — sign in

### Content

- Product name and the line: “Understand what is helping or hurting your trading.”
- Google sign-in and/or email sign-in using configured Firebase providers.
- Short trust statement: “Read-only analytics. We never ask for trading or withdrawal permission.”
- Link to privacy information.

### States

- Submitting: disable the selected sign-in action and show a spinner.
- Authentication error: actionable message without exposing raw Firebase codes.
- Returning user: route to dashboard if a connection exists, otherwise onboarding.

## Screen 2 — connect Hyperliquid wallet

### Flow

1. Explain that Hyperliquid history is public by address.
2. Ask for an optional label and required `0x` wallet address.
3. Validate locally, then call `POST /connections/hyperliquid/preview`.
4. Show a confirmation card with abbreviated address, account value, open-position count, and recent-activity time.
5. On confirmation, call `POST /connections/hyperliquid` and immediately start a sync.

### Fields

| Field | Rules |
|---|---|
| Wallet address | Required; trim; `0x` plus 40 hexadecimal characters |
| Label | Optional; 1–40 characters; default `Hyperliquid` |

### Copy

- Public-data notice: “Anyone with this address can view its public Hyperliquid activity. Adding it here does not prove you own it.”
- Error: “We could not reach Hyperliquid. Check the address and try again.”
- Empty account: allow save, but say “No recent trading activity was found.”

## Screen 3 — dashboard

### Header

- `Trading review` title.
- Period segmented control: 7D, 30D, 90D, All.
- Freshness text: `Updated 3 minutes ago`.
- Sync action with states `Sync`, `Queued`, `Syncing 2/3`, `Retry sync`.

### Data-quality banner

Display above all financial metrics when:

- Import is still running.
- A sync is partial.
- Coverage begins later than the requested period.
- Last success is older than 24 hours.
- A reconciliation warning exists.

Example: “Partial history: funding data could not be fully loaded. P&L may be overstated. Retry.”

### KPI cards

1. **Net realized P&L** — primary value; tooltip shows formula.
2. **Trading costs** — fees and net funding, with percentage of positive gross P&L.
3. **Win rate** — percentage plus wins/closed trades.
4. **Maximum drawdown** — amount and percentage when equity baseline exists.

Each card includes comparison to the immediately preceding equal-length period when available. Omit comparison for `All`.

### Equity/performance chart

- Default series: cumulative net realized P&L.
- Optional second line: account equity snapshots; label clearly because open-position moves affect it.
- Hover shows timestamp, cumulative net P&L, daily net P&L, and event count.
- Never imply missing dates are zero; use a dashed gap for missing coverage.

### Cost breakdown

- Horizontal stacked bar or three rows for fees, funding paid, funding received/rebates.
- Show signed amounts and net drag.
- If gross positive P&L is non-positive, display the amount but suppress “percentage consumed.”

### Insights panel

Each card includes:

- Severity label: `Watch`, `Important`, or `Positive pattern`.
- Plain-language title.
- One-sentence finding.
- Evidence line with values and sample size.
- `Review trades` link with encoded filters.

Example:

> Important — You increased size after losses. Your next-trade median notional was 38% higher after a loss across 12 observations. Review trades.

Avoid clinical diagnoses or moral language. Say what the data shows, not why the person acted.

### Performance breakdown

- Tabs: Symbol, Time of day, Day of week.
- Table is the base accessible view; a bar chart may be added on desktop.
- Columns: group, closed trades, net P&L, win rate, fees.
- Sort by net P&L ascending by default to show problems first.

### Recent trades

- Columns: closed time, symbol, side, size/notional, entry, exit, realized P&L, fees, net result.
- Open positions are not mixed into closed trades.
- Row opens a detail drawer showing source and ledger components.

## Screen 4 — trade explorer

### Filters

- Date range.
- Symbol multi-select.
- Side: long, short.
- Result: win, loss, breakeven.
- Time bucket.
- Insight context, passed from dashboard links.

Filters update the URL query string. Apply server-side because the imported history may exceed browser-friendly sizes.

### Pagination

- Cursor-based “Load more”.
- Page size 50 by default, maximum 100.
- Preserve rows during filter refresh to prevent layout flashing.

## Screen 5 — connections

- Connection card: exchange, label, abbreviated wallet, status, most recent successful sync, imported event count.
- Actions: Sync, Rename, Remove.
- Removal confirmation: “This removes imported analytics from your account. It does not affect the wallet or exchange.”
- The backend may soft-delete immediately and purge data later; the UI should treat removal as final.

## Component tree

```text
App
├── AuthProvider
├── QueryClientProvider
├── AppShell
│   ├── Sidebar
│   ├── TopBar
│   │   ├── ConnectionPicker
│   │   ├── PeriodPicker
│   │   └── SyncButton
│   └── Outlet
├── DashboardPage
│   ├── DataQualityBanner
│   ├── KpiGrid
│   ├── PerformanceChart
│   ├── CostBreakdown
│   ├── InsightList
│   ├── BreakdownTable
│   └── RecentTradesTable
├── TradesPage
│   ├── TradeFilters
│   ├── TradesTable
│   └── TradeDetailDrawer
└── ConnectionsPage
    ├── ConnectionCard
    └── AddConnectionDialog
```

## Client data flow

- `useAuthToken()` returns a fresh Firebase ID token.
- API client attaches `Authorization: Bearer <token>` and `X-Request-ID` where useful.
- Dashboard query key: `['dashboard', connectionId, period]`.
- Sync mutation receives `syncRunId`; UI polls `['sync-run', id]` every two seconds until terminal.
- On `succeeded` or `partial`, invalidate dashboard, trades, connections, and insights queries.
- Keep previous dashboard data during background sync and overlay freshness status.

## Loading, empty, and error matrix

| Situation | UI behavior | Primary action |
|---|---|---|
| First dashboard load | Skeletons shaped like final content | None |
| No connection | Explain value and three-step process | Add wallet |
| Empty wallet | Zero-state illustration; do not fabricate charts | Change wallet |
| Sync running | Progress banner; keep prior metrics visible | View status |
| Partial sync | Warning banner and metric caveat | Retry |
| Rate limited | Show backoff time when known | Retry later |
| Backend offline | Preserve cached view as stale | Retry |
| Unauthorized | Refresh token once, then sign in | Sign in |

## Accessibility acceptance criteria

- All controls work with keyboard alone.
- Visible focus rings meet contrast requirements.
- Charts have adjacent textual summaries or tables.
- Status changes use an `aria-live="polite"` region.
- Dialog focus is trapped and returned to its trigger.
- Tables have headers and meaningful empty states.
- Motion respects `prefers-reduced-motion`.

