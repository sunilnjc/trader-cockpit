import type {
  AnalysisPeriod,
  Connection,
  ConnectionPreview,
  DashboardData,
  Trade,
} from "../types/product";

const now = Date.now();
const isoMinutesAgo = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
const isoDaysAgo = (days: number, hour = 16) => {
  const date = new Date(now - days * 86_400_000);
  date.setUTCHours(hour, 20, 0, 0);
  return date.toISOString();
};

export const mockConnection: Connection = {
  id: "con_hl_primary",
  exchange: "Hyperliquid",
  label: "Main perps",
  walletAddress: "0x7a43c2e81d9f49042a0b5a38c72f0c36618f9b21",
  status: "Connected",
  accountValue: "47,892.46",
  openPositions: 2,
  importedEvents: 1842,
  lastActivityAt: isoMinutesAgo(48),
  lastSyncedAt: isoMinutesAgo(3),
};

export const mockPreview: ConnectionPreview = {
  walletAddress: mockConnection.walletAddress,
  accountValue: "$47,892.46",
  openPositions: 2,
  lastActivityAt: isoMinutesAgo(48),
  hasActivity: true,
};

const symbols = ["BTC", "ETH", "SOL", "HYPE", "DOGE"];
const rawTrades: Array<Omit<Trade, "id" | "closedAt" | "result" | "sourceFillIds"> & { daysAgo: number }> = [
  { daysAgo: 0, symbol: "BTC", side: "Long", notional: 18640, size: "0.284 BTC", entry: 65418.2, exit: 66182.4, realizedPnl: 217.03, fees: 16.82, funding: -3.15, netResult: 197.06, duration: "3h 14m" },
  { daysAgo: 1, symbol: "ETH", side: "Short", notional: 12480, size: "3.62 ETH", entry: 3447.1, exit: 3372.4, realizedPnl: 270.41, fees: 11.24, funding: 2.82, netResult: 261.99, duration: "8h 42m" },
  { daysAgo: 2, symbol: "SOL", side: "Long", notional: 9120, size: "63.8 SOL", entry: 142.92, exit: 139.17, realizedPnl: -239.25, fees: 8.41, funding: -1.42, netResult: -249.08, duration: "1h 08m" },
  { daysAgo: 3, symbol: "HYPE", side: "Long", notional: 7480, size: "191.3 HYPE", entry: 39.1, exit: 40.96, realizedPnl: 355.82, fees: 6.77, funding: -0.86, netResult: 348.19, duration: "12h 21m" },
  { daysAgo: 4, symbol: "BTC", side: "Short", notional: 24550, size: "0.378 BTC", entry: 64947.2, exit: 65388.4, realizedPnl: -166.78, fees: 22.12, funding: 4.03, netResult: -184.87, duration: "47m" },
  { daysAgo: 5, symbol: "DOGE", side: "Long", notional: 5160, size: "31,620 DOGE", entry: 0.1632, exit: 0.1688, realizedPnl: 177.07, fees: 4.64, funding: -0.39, netResult: 172.04, duration: "5h 32m" },
  { daysAgo: 6, symbol: "ETH", side: "Long", notional: 15400, size: "4.53 ETH", entry: 3399.6, exit: 3363.2, realizedPnl: -164.89, fees: 13.87, funding: -2.27, netResult: -181.03, duration: "2h 55m" },
  { daysAgo: 8, symbol: "SOL", side: "Short", notional: 6800, size: "47.2 SOL", entry: 144.08, exit: 140.62, realizedPnl: 163.31, fees: 6.13, funding: 1.11, netResult: 158.29, duration: "7h 05m" },
  { daysAgo: 10, symbol: "BTC", side: "Long", notional: 32200, size: "0.498 BTC", entry: 64654.5, exit: 64274.1, realizedPnl: -189.44, fees: 28.98, funding: -5.62, netResult: -224.04, duration: "4h 16m" },
  { daysAgo: 12, symbol: "HYPE", side: "Short", notional: 8240, size: "213 HYPE", entry: 38.68, exit: 37.51, realizedPnl: 249.21, fees: 7.42, funding: 0.72, netResult: 242.51, duration: "9h 48m" },
  { daysAgo: 14, symbol: "ETH", side: "Long", notional: 11200, size: "3.35 ETH", entry: 3343.3, exit: 3421.5, realizedPnl: 261.97, fees: 10.08, funding: -1.82, netResult: 250.07, duration: "1d 2h" },
  { daysAgo: 17, symbol: "SOL", side: "Long", notional: 12600, size: "91 SOL", entry: 138.46, exit: 135.92, realizedPnl: -231.14, fees: 11.34, funding: -3.04, netResult: -245.52, duration: "6h 11m" },
  { daysAgo: 20, symbol: "BTC", side: "Long", notional: 19750, size: "0.312 BTC", entry: 63301.3, exit: 64018.7, realizedPnl: 223.83, fees: 17.78, funding: -2.91, netResult: 203.14, duration: "14h 04m" },
  { daysAgo: 23, symbol: "DOGE", side: "Short", notional: 4200, size: "26,910 DOGE", entry: 0.1561, exit: 0.1588, realizedPnl: -72.66, fees: 3.78, funding: 0.44, netResult: -75.99, duration: "2h 18m" },
  { daysAgo: 27, symbol: "ETH", side: "Short", notional: 16800, size: "5.18 ETH", entry: 3243.2, exit: 3177.9, realizedPnl: 338.25, fees: 15.12, funding: 3.76, netResult: 326.89, duration: "18h 31m" },
];

export const mockTrades: Trade[] = rawTrades.map((trade, index) => ({
  ...trade,
  id: `trd_${String(index + 1).padStart(3, "0")}`,
  closedAt: isoDaysAgo(trade.daysAgo, 8 + ((index * 3) % 15)),
  result: (trade.netResult > 0 ? "Win" : trade.netResult < 0 ? "Loss" : "Breakeven") as Trade["result"],
  sourceFillIds: [`hl_${913820 + index * 2}`, `hl_${913821 + index * 2}`],
}));

const pnlPath = [
  -82, 24, 117, 42, 206, 318, 244, 455, 396, 566,
  491, 677, 802, 698, 914, 1048, 967, 1188, 1352, 1231,
  1493, 1607, 1428, 1681, 1870, 1744, 1968, 2214, 2079, 2436,
];

function chartForPeriod(period: AnalysisPeriod) {
  const length = period === "7d" ? 7 : period === "30d" ? 30 : period === "90d" ? 30 : 30;
  const slice = pnlPath.slice(-length);
  return slice.map((pnl, index) => {
    const daysAgo = slice.length - 1 - index;
    const date = new Date(now - daysAgo * 86_400_000);
    const previous = index === 0 ? 0 : slice[index - 1];
    return {
      date: date.toISOString(),
      label: date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
      cumulativePnl: pnl,
      dailyPnl: pnl - previous,
      equity: 45456 + pnl,
      events: 2 + ((index * 7) % 9),
    };
  });
}

export function createMockDashboard(period: AnalysisPeriod = "30d"): DashboardData {
  const periodMultiplier = period === "7d" ? 0.42 : period === "30d" ? 1 : period === "90d" ? 2.34 : 4.8;
  return {
    period,
    quality: "complete",
    coverageStartsAt: isoDaysAgo(period === "7d" ? 7 : period === "30d" ? 30 : 90),
    metrics: [
      { id: "netPnl", label: "Net realized P&L", value: `+$${(2436.18 * periodMultiplier).toLocaleString("en-US", { maximumFractionDigits: 0 })}`, detail: "+5.3% return on closed trades", comparison: "+18.4% vs prior period", direction: "positive", help: "Closed P&L minus fees, plus signed funding and rebates." },
      { id: "costs", label: "Trading costs", value: `−$${(486.74 * periodMultiplier).toLocaleString("en-US", { maximumFractionDigits: 0 })}`, detail: "16.7% of positive gross P&L", comparison: "−3.1% vs prior period", direction: "negative", help: "Fees plus funding paid, less funding received and rebates." },
      { id: "winRate", label: "Win rate", value: "61.8%", detail: `${Math.round(34 * periodMultiplier)} wins / ${Math.round(55 * periodMultiplier)} closed`, comparison: "+4.2 pts vs prior period", direction: "positive" },
      { id: "drawdown", label: "Maximum drawdown", value: "−$1,184", detail: "−2.6% from peak equity", comparison: "Improved by $316", direction: "positive" },
    ],
    chart: chartForPeriod(period),
    costs: [
      { label: "Trading fees", value: -392.18 * periodMultiplier, tone: "negative" },
      { label: "Funding paid", value: -146.42 * periodMultiplier, tone: "negative" },
      { label: "Funding received & rebates", value: 51.86 * periodMultiplier, tone: "positive" },
    ],
    insights: [
      { id: "ins_size_after_loss", severity: "Important", title: "Size increased after losses", finding: "Your next-trade median notional was 38% higher after a loss.", evidence: "$18.4k vs $13.3k median · 12 observations", filter: { result: "Loss", context: "Size after losses" } },
      { id: "ins_sol", severity: "Watch", title: "SOL is dragging results", finding: "SOL contributed the largest net loss despite a moderate trade count.", evidence: "−$684 net · 9 closed trades · 33% win rate", filter: { symbol: ["SOL"], context: "SOL concentration" } },
      { id: "ins_morning", severity: "Positive pattern", title: "Mornings are your strongest window", finding: "Trades closed from 06:00–12:00 UTC had your highest profit factor.", evidence: "+$1,420 net · 18 closed trades · 2.1 profit factor", filter: { context: "Morning performance" } },
    ],
    breakdown: {
      symbol: [
        { group: "SOL", closedTrades: 9, netPnl: -684.12, winRate: 33.3, fees: 94.12 },
        { group: "DOGE", closedTrades: 6, netPnl: -118.44, winRate: 50, fees: 48.28 },
        { group: "ETH", closedTrades: 15, netPnl: 704.62, winRate: 60, fees: 132.46 },
        { group: "HYPE", closedTrades: 8, netPnl: 886.51, winRate: 75, fees: 69.31 },
        { group: "BTC", closedTrades: 17, netPnl: 1647.61, winRate: 70.6, fees: 147.57 },
      ],
      time: [
        { group: "00:00–06:00", closedTrades: 12, netPnl: -326.2, winRate: 41.7, fees: 118.22 },
        { group: "18:00–00:00", closedTrades: 10, netPnl: 402.72, winRate: 60, fees: 92.31 },
        { group: "12:00–18:00", closedTrades: 15, netPnl: 939.66, winRate: 66.7, fees: 132.58 },
        { group: "06:00–12:00", closedTrades: 18, netPnl: 1420, winRate: 72.2, fees: 143.63 },
      ],
      day: [
        { group: "Monday", closedTrades: 8, netPnl: -188.2, winRate: 37.5, fees: 72.2 },
        { group: "Friday", closedTrades: 7, netPnl: 118.2, winRate: 57.1, fees: 61.4 },
        { group: "Wednesday", closedTrades: 12, netPnl: 526.38, winRate: 66.7, fees: 106.2 },
        { group: "Thursday", closedTrades: 13, netPnl: 862.1, winRate: 69.2, fees: 118.5 },
        { group: "Tuesday", closedTrades: 15, netPnl: 1117.7, winRate: 73.3, fees: 128.44 },
      ],
    },
    recentTrades: mockTrades.slice(0, 6),
  };
}

export const allSymbols = symbols;
