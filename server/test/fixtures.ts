import type { ExchangeAdapter, HistoryWindow, SourcePage } from "../src/integrations/exchange-adapter";
import type { SourceAccountState, SourceFill, SourceFunding } from "../src/domain/types";

const now = Date.now() - 60_000;

export const goldenFills: SourceFill[] = [
  fill("btc-win", "BTC", "100", "-5", now - 3000, "long"),
  fill("eth-loss", "ETH", "-40", "-3", now - 2000, "short")
];
export const goldenFunding: SourceFunding[] = [
  funding("fund-credit", "BTC", "2.5", now - 1500),
  funding("fund-debit", "ETH", "-1", now - 1000)
];

export class FixtureAdapter implements ExchangeAdapter {
  constructor(private readonly failFunding = false) {}
  async preview(walletAddress: string) { return { walletAddress: walletAddress.toLowerCase(), accountValue: "1000", openPositionCount: 0, mostRecentActivityAt: new Date(now).toISOString() }; }
  async fetchFills(input: HistoryWindow): Promise<SourcePage<SourceFill>> { return { items: goldenFills.filter((item) => within(item.sourceTime, input)), coverageLimited: false }; }
  async fetchFunding(input: HistoryWindow): Promise<SourcePage<SourceFunding>> { if (this.failFunding) throw new Error("funding failed"); return { items: goldenFunding.filter((item) => within(item.sourceTime, input)), coverageLimited: false }; }
  async fetchAccountState(): Promise<SourceAccountState> { return { exchange: "hyperliquid", capturedAt: new Date().toISOString(), accountValue: "1053.5", marginUsed: "0", withdrawable: "1053.5", positions: [], raw: { fixture: true } }; }
}

function fill(sourceEventId: string, symbol: string, closedPnl: string, fee: string, time: number, side: "long" | "short"): SourceFill {
  return { exchange: "hyperliquid", sourceEventId, sourceTime: new Date(time).toISOString(), symbol, direction: side === "long" ? "Close Long" : "Close Short", side, quantity: "1", price: "100", notional: "100", closedPnl, fee, feeCurrency: "USDC", isMaker: false, nativeOrderId: sourceEventId, raw: { sourceEventId } };
}
function funding(sourceEventId: string, symbol: string, amount: string, time: number): SourceFunding { return { exchange: "hyperliquid", sourceEventId, sourceTime: new Date(time).toISOString(), symbol, amount, rate: "0.0001", notional: "100", currency: "USDC", raw: { sourceEventId } }; }
function within(time: string, input: HistoryWindow): boolean { const value = Date.parse(time); return value >= input.fromMs && value <= input.toMs; }
