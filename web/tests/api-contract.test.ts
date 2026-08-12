import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mapConnection, mapDashboard, mapPreview } from "../app/lib/api-client";

describe("backend-to-UI contract adapters", () => {
  it("maps the OpenAPI connection preview without field drift", () => {
    assert.deepEqual(mapPreview({
      walletAddress: "0x1111111111111111111111111111111111111111",
      accountValue: "1053.5",
      openPositionCount: 2,
      mostRecentActivityAt: "2026-08-12T12:00:00.000Z",
    }), {
      walletAddress: "0x1111111111111111111111111111111111111111",
      accountValue: "$1,053.50",
      openPositions: 2,
      lastActivityAt: "2026-08-12T12:00:00.000Z",
      hasActivity: true,
    });
  });

  it("maps lowercase backend connection states into presentation states", () => {
    assert.equal(mapConnection({
      id: "con_contract",
      exchange: "hyperliquid",
      label: "Main perps",
      walletAddress: "0x1111111111111111111111111111111111111111",
      status: "active",
      lastSyncAt: null,
      lastSuccessfulSyncAt: null,
    }).status, "Connected");
  });

  it("maps the golden backend dashboard and preserves signed decimal semantics", () => {
    const dashboard = mapDashboard({
      period: { key: "30d", from: "2026-07-13T00:00:00.000Z" },
      metrics: {
        netRealizedPnl: { value: "53.5", previousValue: null, changePercent: null },
        fees: { value: "-8", previousValue: null, changePercent: null },
        funding: { value: "1.5", previousValue: null, changePercent: null },
        winRatePercent: { value: "50", previousValue: null, changePercent: null },
        closedTradeCount: 2,
        winningTradeCount: 1,
        maxDrawdownAmount: "43",
      },
      performanceSeries: [{ at: "2026-08-12T00:00:00.000Z", dailyNetRealizedPnl: "53.5", cumulativeNetRealizedPnl: "53.5", accountEquity: "1053.5", eventCount: 4 }],
      costs: { fees: "-8", fundingPaid: "-1", fundingReceived: "2.5", rebates: "0", percentOfPositiveGrossPnl: "6.5" },
      breakdowns: {
        bySymbol: [{ label: "BTC", closedTradeCount: 1, netRealizedPnl: "95", winRatePercent: "100", fees: "-5" }],
        byTimeBucket: [],
        byDayOfWeek: [],
      },
      insights: [],
      dataQuality: { status: "complete", coverageFrom: "2026-07-13T00:00:00.000Z" },
    });
    assert.equal(dashboard.metrics[0].value, "+$53.50");
    assert.equal(dashboard.metrics[1].value, "−$6.50");
    assert.deepEqual(dashboard.costs.map((item) => item.value), [-8, -1, 2.5]);
    assert.deepEqual(dashboard.breakdown.symbol[0], { group: "BTC", closedTrades: 1, netPnl: 95, winRate: 100, fees: 5 });
  });
});
