import { createMockDashboard, mockConnection, mockPreview, mockTrades } from "./mock-data";
import type {
  AnalysisPeriod,
  ApiEnvelope,
  Connection,
  ConnectionPreview,
  DashboardData,
  Insight,
  SyncRun,
  Trade,
  TradeFilters,
} from "../types/product";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");
const API_TOKEN = process.env.NEXT_PUBLIC_API_AUTH_TOKEN ?? "demo";
const USE_MOCKS = !API_BASE || process.env.NEXT_PUBLIC_USE_MOCK_DATA === "true";
const wait = (ms = 420) => new Promise((resolve) => setTimeout(resolve, ms));
let lastPreview: ConnectionPreview | null = null;

export class ApiClientError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

interface ApiErrorEnvelope {
  error?: { code: string; message: string };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (!API_BASE) throw new ApiClientError("API base URL is not configured", "API_NOT_CONFIGURED", 0);
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${API_TOKEN}`,
      "X-Request-ID": crypto.randomUUID(),
      ...init?.headers,
    },
  });
  if (response.status === 204) return undefined as T;
  const body = await response.json() as ApiEnvelope<T> & ApiErrorEnvelope;
  if (!response.ok) {
    throw new ApiClientError(body.error?.message ?? "Request failed", body.error?.code ?? "REQUEST_FAILED", response.status);
  }
  return body.data;
}

type RawConnection = {
  id: string;
  exchange: "hyperliquid";
  label: string;
  walletAddress: string;
  status: "active" | "error";
  lastSyncAt: string | null;
  lastSuccessfulSyncAt: string | null;
};

type RawPreview = {
  walletAddress: string;
  accountValue: string;
  openPositionCount: number;
  mostRecentActivityAt: string | null;
};

type RawMetric = { value: string | null; previousValue: string | null; changePercent: string | null };
type RawDashboard = {
  period: { key: AnalysisPeriod; from: string };
  metrics: {
    netRealizedPnl: RawMetric;
    fees: RawMetric;
    funding: RawMetric;
    winRatePercent: RawMetric;
    closedTradeCount: number;
    winningTradeCount: number;
    maxDrawdownAmount: string | null;
  };
  performanceSeries: Array<{
    at: string;
    dailyNetRealizedPnl: string;
    cumulativeNetRealizedPnl: string;
    accountEquity: string | null;
    eventCount: number;
  }>;
  costs: {
    fees: string;
    fundingPaid: string;
    fundingReceived: string;
    rebates: string;
    percentOfPositiveGrossPnl: string | null;
  };
  breakdowns: Record<"bySymbol" | "byTimeBucket" | "byDayOfWeek", Array<{
    label: string;
    closedTradeCount: number;
    netRealizedPnl: string;
    winRatePercent: string | null;
    fees: string;
  }>>;
  insights: Array<{
    id: string;
    severity: "important" | "watch" | "positive";
    title: string;
    explanation: string;
    evidence: { sampleSize: number; values: Record<string, string> };
    filterQuery: string | null;
  }>;
  dataQuality: { status: "complete" | "partial" | "stale" | "syncing"; coverageFrom: string | null };
};

type RawTrade = {
  id: string;
  closedAt: string;
  symbol: string;
  side: "long" | "short";
  quantity: string;
  notional: string;
  averageEntryPrice: string;
  averageExitPrice: string;
  grossRealizedPnl: string;
  fees: string;
  allocatedFunding: string | null;
  netResult: string;
  result: "win" | "loss" | "breakeven";
};

type RawSyncRun = {
  id: string;
  status: "queued" | "running" | "succeeded" | "partial" | "failed";
  stage: string;
  progress: { completed: number; total: number };
};

const decimal = (value: string | null | undefined) => Number(value ?? 0);
const currency = (value: string | null | undefined) => new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(decimal(value));

export function mapConnection(raw: RawConnection): Connection {
  return {
    id: raw.id,
    exchange: "Hyperliquid",
    label: raw.label,
    walletAddress: raw.walletAddress,
    status: raw.status === "active" ? "Connected" : "Attention",
    accountValue: lastPreview?.walletAddress.toLowerCase() === raw.walletAddress.toLowerCase() ? lastPreview.accountValue.replace(/^\$/, "") : "0.00",
    openPositions: lastPreview?.walletAddress.toLowerCase() === raw.walletAddress.toLowerCase() ? lastPreview.openPositions : 0,
    importedEvents: 0,
    lastActivityAt: lastPreview?.lastActivityAt ?? raw.lastSuccessfulSyncAt ?? raw.lastSyncAt ?? new Date().toISOString(),
    lastSyncedAt: raw.lastSuccessfulSyncAt ?? raw.lastSyncAt ?? new Date(0).toISOString(),
  };
}

export function mapPreview(raw: RawPreview): ConnectionPreview {
  return {
    walletAddress: raw.walletAddress,
    accountValue: `$${currency(raw.accountValue)}`,
    openPositions: raw.openPositionCount,
    lastActivityAt: raw.mostRecentActivityAt ?? new Date().toISOString(),
    hasActivity: raw.mostRecentActivityAt !== null,
  };
}

function mapTrade(raw: RawTrade): Trade {
  const funding = decimal(raw.allocatedFunding);
  const fees = Math.abs(decimal(raw.fees));
  return {
    id: raw.id,
    closedAt: raw.closedAt,
    symbol: raw.symbol,
    side: raw.side === "long" ? "Long" : "Short",
    notional: decimal(raw.notional),
    size: `${raw.quantity} ${raw.symbol}`,
    entry: decimal(raw.averageEntryPrice),
    exit: decimal(raw.averageExitPrice),
    realizedPnl: decimal(raw.grossRealizedPnl),
    fees,
    funding,
    netResult: decimal(raw.netResult) + funding,
    result: raw.result === "win" ? "Win" : raw.result === "loss" ? "Loss" : "Breakeven",
    duration: "—",
    sourceFillIds: [],
  };
}

function mapInsight(raw: RawDashboard["insights"][number]): Insight {
  const evidence = Object.entries(raw.evidence.values).map(([key, value]) => `${key}: ${value}`).join(" · ");
  const params = new URLSearchParams(raw.filterQuery ?? "");
  return {
    id: raw.id,
    severity: raw.severity === "positive" ? "Positive pattern" : raw.severity === "important" ? "Important" : "Watch",
    title: raw.title,
    finding: raw.explanation,
    evidence: `${evidence || "Evidence available"} · ${raw.evidence.sampleSize} observations`,
    filter: params.get("symbol") ? { symbol: [params.get("symbol")!], context: raw.title } : { context: raw.title },
  };
}

export function mapDashboard(raw: RawDashboard): DashboardData {
  const metric = (id: DashboardData["metrics"][number]["id"], label: string, value: string, detail: string, direction: "positive" | "negative" | "neutral") => ({ id, label, value, detail, direction });
  const net = decimal(raw.metrics.netRealizedPnl.value);
  const costs = decimal(raw.metrics.fees.value) + decimal(raw.metrics.funding.value);
  const rows = (items: RawDashboard["breakdowns"]["bySymbol"]) => items.map((row) => ({ group: row.label, closedTrades: row.closedTradeCount, netPnl: decimal(row.netRealizedPnl), winRate: decimal(row.winRatePercent), fees: Math.abs(decimal(row.fees)) }));
  return {
    period: raw.period.key,
    quality: raw.dataQuality.status,
    coverageStartsAt: raw.dataQuality.coverageFrom ?? raw.period.from,
    metrics: [
      metric("netPnl", "Net realized P&L", `${net >= 0 ? "+" : "−"}$${currency(String(Math.abs(net)))}`, `${raw.metrics.closedTradeCount} closed trades`, net > 0 ? "positive" : net < 0 ? "negative" : "neutral"),
      metric("costs", "Trading costs", `${costs <= 0 ? "−" : "+"}$${currency(String(Math.abs(costs)))}`, "Signed fees and net funding", costs < 0 ? "negative" : "positive"),
      metric("winRate", "Win rate", `${currency(raw.metrics.winRatePercent.value)}%`, `${raw.metrics.winningTradeCount} wins / ${raw.metrics.closedTradeCount} closed`, "neutral"),
      metric("drawdown", "Maximum drawdown", `−$${currency(raw.metrics.maxDrawdownAmount)}`, "Peak-to-trough realized curve", "negative"),
    ],
    chart: raw.performanceSeries.map((point) => ({ date: point.at, label: new Date(point.at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }), cumulativePnl: decimal(point.cumulativeNetRealizedPnl), dailyPnl: decimal(point.dailyNetRealizedPnl), equity: decimal(point.accountEquity), events: point.eventCount })),
    costs: [
      { label: "Trading fees", value: decimal(raw.costs.fees), tone: "negative" },
      { label: "Funding paid", value: decimal(raw.costs.fundingPaid), tone: "negative" },
      { label: "Funding received & rebates", value: decimal(raw.costs.fundingReceived) + decimal(raw.costs.rebates), tone: "positive" },
    ],
    insights: raw.insights.map(mapInsight),
    breakdown: { symbol: rows(raw.breakdowns.bySymbol), time: rows(raw.breakdowns.byTimeBucket), day: rows(raw.breakdowns.byDayOfWeek) },
    recentTrades: [],
  };
}

function mapSync(raw: RawSyncRun): SyncRun {
  return {
    id: raw.id,
    status: raw.status === "running" ? "syncing" : raw.status,
    completedSteps: raw.progress.completed,
    totalSteps: raw.progress.total,
    message: raw.stage,
  };
}

export const productApi = {
  isUsingMocks: USE_MOCKS,

  async getConnections(): Promise<Connection[]> {
    if (!USE_MOCKS) return (await request<RawConnection[]>("/api/v1/connections")).map(mapConnection);
    await wait(300);
    return [mockConnection];
  },

  async previewHyperliquid(walletAddress: string): Promise<ConnectionPreview> {
    if (!USE_MOCKS) {
      lastPreview = mapPreview(await request<RawPreview>("/api/v1/connections/hyperliquid/preview", { method: "POST", body: JSON.stringify({ walletAddress }) }));
      return lastPreview;
    }
    await wait(650);
    return { ...mockPreview, walletAddress };
  },

  async createHyperliquid(walletAddress: string, label: string): Promise<Connection> {
    if (!USE_MOCKS) return mapConnection(await request<RawConnection>("/api/v1/connections/hyperliquid", { method: "POST", body: JSON.stringify({ walletAddress, label }) }));
    await wait(520);
    return { ...mockConnection, walletAddress, label: label || "Hyperliquid" };
  },

  async getDashboard(connectionId: string, period: AnalysisPeriod): Promise<DashboardData> {
    if (!USE_MOCKS) {
      const dashboard = mapDashboard(await request<RawDashboard>(`/api/v1/dashboard/summary?connectionId=${encodeURIComponent(connectionId)}&period=${period}`));
      dashboard.recentTrades = await this.getTrades(connectionId, { query: "", dateRange: period, side: "All", result: "All", symbol: [] });
      return dashboard;
    }
    await wait(380);
    return createMockDashboard(period);
  },

  async getTrades(connectionId: string, filters: TradeFilters): Promise<Trade[]> {
    if (!USE_MOCKS) {
      const query = new URLSearchParams({ connectionId, limit: "100" });
      if (filters.dateRange !== "all") query.set("from", new Date(Date.now() - Number.parseInt(filters.dateRange, 10) * 86_400_000).toISOString());
      if (filters.side && filters.side !== "All") query.set("side", filters.side.toLowerCase());
      if (filters.result && filters.result !== "All") query.set("result", filters.result.toLowerCase());
      if (filters.symbol?.length === 1) query.set("symbol", filters.symbol[0]);
      const trades = (await request<RawTrade[]>(`/api/v1/trades?${query}`)).map(mapTrade);
      const search = filters.query.trim().toUpperCase();
      return trades.filter((trade) => (!search || trade.symbol.includes(search)) && (!filters.symbol?.length || filters.symbol.includes(trade.symbol)));
    }
    await wait(260);
    const search = filters.query.trim().toUpperCase();
    return mockTrades.filter((trade) => (!search || trade.symbol.includes(search)) && (!filters.symbol?.length || filters.symbol.includes(trade.symbol)) && (!filters.side || filters.side === "All" || trade.side === filters.side) && (!filters.result || filters.result === "All" || trade.result === filters.result));
  },

  async startSync(connectionId: string): Promise<SyncRun> {
    if (!USE_MOCKS) return mapSync(await request<RawSyncRun>(`/api/v1/connections/${encodeURIComponent(connectionId)}/sync`, { method: "POST", body: JSON.stringify({ mode: "incremental" }), headers: { "Idempotency-Key": crypto.randomUUID() } }));
    await wait(250);
    return { id: `sync_${Date.now()}`, status: "queued", completedSteps: 0, totalSteps: 3, message: "Sync queued" };
  },

  async getSync(syncRunId: string): Promise<SyncRun> {
    if (!USE_MOCKS) return mapSync(await request<RawSyncRun>(`/api/v1/sync-runs/${encodeURIComponent(syncRunId)}`));
    return { id: syncRunId, status: "succeeded", completedSteps: 3, totalSteps: 3, message: "Sync complete" };
  },

  async removeConnection(connectionId: string): Promise<void> {
    if (!USE_MOCKS) return request<void>(`/api/v1/connections/${encodeURIComponent(connectionId)}`, { method: "DELETE" });
    await wait(350);
  },
};
