export type AppView = "overview" | "learn" | "trades" | "connections";

export type AnalysisPeriod = "7d" | "30d" | "90d" | "all";

export type DataQualityState = "complete" | "partial" | "stale" | "syncing" | "error" | "empty";

export type SyncStatus = "idle" | "queued" | "syncing" | "succeeded" | "partial" | "failed";

export type TradeSide = "Long" | "Short";
export type TradeResult = "Win" | "Loss" | "Breakeven";

export interface Connection {
  id: string;
  exchange: "Hyperliquid";
  label: string;
  walletAddress: string;
  status: "Connected" | "Attention";
  accountValue: string;
  openPositions: number;
  importedEvents: number;
  lastActivityAt: string;
  lastSyncedAt: string;
}

export interface ConnectionPreview {
  walletAddress: string;
  accountValue: string;
  openPositions: number;
  lastActivityAt: string;
  hasActivity: boolean;
}

export interface Metric {
  id: "netPnl" | "costs" | "winRate" | "drawdown";
  label: string;
  value: string;
  detail: string;
  comparison?: string;
  direction: "positive" | "negative" | "neutral";
  help?: string;
}

export interface ChartPoint {
  date: string;
  label: string;
  cumulativePnl: number;
  dailyPnl: number;
  equity: number;
  events: number;
}

export interface CostItem {
  label: string;
  value: number;
  tone: "negative" | "positive" | "neutral";
}

export interface Insight {
  id: string;
  severity: "Important" | "Watch" | "Positive pattern";
  title: string;
  finding: string;
  evidence: string;
  filter?: TradeFilterPreset;
}

export interface BreakdownRow {
  group: string;
  closedTrades: number;
  netPnl: number;
  winRate: number;
  fees: number;
}

export interface Trade {
  id: string;
  closedAt: string;
  symbol: string;
  side: TradeSide;
  notional: number;
  size: string;
  entry: number;
  exit: number;
  realizedPnl: number;
  fees: number;
  funding: number;
  netResult: number;
  result: TradeResult;
  duration: string;
  sourceFillIds: string[];
}

export interface DashboardData {
  period: AnalysisPeriod;
  quality: DataQualityState;
  coverageStartsAt: string;
  metrics: Metric[];
  chart: ChartPoint[];
  costs: CostItem[];
  insights: Insight[];
  breakdown: Record<"symbol" | "time" | "day", BreakdownRow[]>;
  recentTrades: Trade[];
}

export interface TradeFilterPreset {
  symbol?: string[];
  side?: TradeSide | "All";
  result?: TradeResult | "All";
  context?: string;
}

export interface TradeFilters extends TradeFilterPreset {
  query: string;
  dateRange: "7d" | "30d" | "90d" | "all";
}

export interface SyncRun {
  id: string;
  status: SyncStatus;
  completedSteps: number;
  totalSteps: number;
  message: string;
}

export interface ApiEnvelope<T> {
  data: T;
  meta?: Record<string, unknown>;
  requestId?: string;
}

export interface ApiErrorShape {
  error: {
    code: string;
    message: string;
    details?: unknown;
    requestId?: string;
  };
}
