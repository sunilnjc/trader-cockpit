export type AnalysisPeriod = "7d" | "30d" | "90d" | "all";
export type TradeSide = "long" | "short";
export type TradeResult = "win" | "loss" | "breakeven";
export type SyncStatus = "queued" | "running" | "succeeded" | "partial" | "failed";
export type SyncStage = "queued" | "fills" | "funding" | "positions" | "normalize" | "reconcile" | "done";

export interface Connection {
  id: string;
  userId: string;
  exchange: "hyperliquid";
  label: string;
  walletAddress: string;
  status: "active" | "error" | "deleted";
  coverage: { from: string | null; to: string | null; limitedBySource: boolean };
  syncCursor: { fillsAfterMs?: number; fundingAfterMs?: number; latestSourceTimeMs?: number };
  lastSyncAt: string | null;
  lastSuccessfulSyncAt: string | null;
  lastError: { code: string; message: string; at: string } | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SyncRun {
  id: string;
  userId: string;
  connectionId: string;
  idempotencyKey?: string;
  status: SyncStatus;
  stage: SyncStage;
  progress: { completed: number; total: number };
  counts: { received: number; inserted: number; duplicates: number; normalized: number };
  warnings: Array<{ code: string; message: string }>;
  error: { code: string; message: string; retryable: boolean } | null;
  window: { from: string; to: string };
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SourceFill {
  exchange: "hyperliquid";
  sourceEventId: string;
  sourceTime: string;
  symbol: string;
  direction: string;
  side: TradeSide;
  quantity: string;
  price: string;
  notional: string;
  closedPnl: string;
  fee: string;
  feeCurrency: string;
  isMaker: boolean | null;
  nativeOrderId: string | null;
  raw: Record<string, unknown>;
}

export interface SourceFunding {
  exchange: "hyperliquid";
  sourceEventId: string;
  sourceTime: string;
  symbol: string;
  amount: string;
  rate: string | null;
  notional: string | null;
  currency: string;
  raw: Record<string, unknown>;
}

export interface SourceAccountState {
  exchange: "hyperliquid";
  capturedAt: string;
  accountValue: string;
  marginUsed: string | null;
  withdrawable: string | null;
  positions: Array<{
    symbol: string;
    side: TradeSide;
    size: string;
    entryPrice: string | null;
    markPrice: string | null;
    notional: string | null;
    leverage: string | null;
    liquidationPrice: string | null;
    unrealizedPnl: string | null;
  }>;
  raw: Record<string, unknown>;
}

export interface Trade {
  id: string;
  userId: string;
  connectionId: string;
  sourceEventId: string;
  symbol: string;
  side: TradeSide;
  openedAt: string;
  closedAt: string;
  quantity: string;
  notional: string;
  averageEntryPrice: string;
  averageExitPrice: string;
  grossRealizedPnl: string;
  fees: string;
  allocatedFunding: string | null;
  netResult: string;
  result: TradeResult;
  fillCount: number;
  fills: Array<{
    sourceEventId: string;
    occurredAt: string;
    direction: string;
    quantity: string;
    price: string;
    notional: string;
    fee: string;
    isMaker: boolean | null;
  }>;
}

export interface RawEvent {
  id: string;
  userId: string;
  connectionId: string;
  exchange: "hyperliquid";
  eventType: "fill" | "funding" | "account_state";
  sourceEventId: string;
  sourceTime: string;
  fetchedAt: string;
  payloadVersion: number;
  payload: Record<string, unknown>;
  normalizedAt: string | null;
}

export interface FundingEntry {
  id: string;
  userId: string;
  connectionId: string;
  sourceEventId: string;
  occurredAt: string;
  symbol: string;
  amount: string;
}

export interface PositionSnapshot extends SourceAccountState {
  id: string;
  userId: string;
  connectionId: string;
}
