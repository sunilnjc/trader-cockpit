/**
 * Reference-only contract types for the Trader Risk Cockpit MVP.
 *
 * Money, prices, quantities, ratios, and percentages are decimal strings.
 * Generate/runtime-validate these contracts from OpenAPI or mirror them with Zod;
 * TypeScript types alone do not validate untrusted input.
 */

export type Id = string;
export type IsoDateTime = string;
export type DecimalString = string;
export type WalletAddress = string;

export interface ResponseMeta {
  requestId: string;
}

export interface CollectionMeta extends ResponseMeta {
  nextCursor?: string;
  hasMore: boolean;
}

export interface ApiResponse<T> {
  data: T;
  meta: ResponseMeta;
}

export interface CollectionResponse<T> {
  data: T[];
  meta: CollectionMeta;
}

export interface ApiErrorResponse {
  error: {
    code:
      | "VALIDATION_FAILED"
      | "AUTH_REQUIRED"
      | "FORBIDDEN"
      | "CONNECTION_NOT_FOUND"
      | "SYNC_RUN_NOT_FOUND"
      | "TRADE_NOT_FOUND"
      | "CONNECTION_EXISTS"
      | "SYNC_IN_PROGRESS"
      | "EXCHANGE_IDENTITY_INVALID"
      | "RATE_LIMITED"
      | "UPSTREAM_INVALID_RESPONSE"
      | "UPSTREAM_UNAVAILABLE"
      | "UPSTREAM_RATE_LIMITED"
      | "INTERNAL_ERROR";
    message: string;
    retryable: boolean;
    details?: Record<string, unknown>;
    requestId: string;
  };
}

export type ExchangeName = "hyperliquid" | "binance_csv" | "binance_api";
export type ConnectionStatus = "active" | "error";
export type AnalysisPeriod = "7d" | "30d" | "90d" | "all";
export type TradeSide = "long" | "short";
export type TradeResult = "win" | "loss" | "breakeven";

export interface PreviewHyperliquidConnectionRequest {
  walletAddress: WalletAddress;
}

export interface HyperliquidConnectionPreviewDto {
  walletAddress: WalletAddress;
  accountValue: DecimalString;
  openPositionCount: number;
  mostRecentActivityAt: IsoDateTime | null;
}

export interface CreateHyperliquidConnectionRequest {
  walletAddress: WalletAddress;
  label?: string;
}

export interface UpdateConnectionRequest {
  label: string;
}

export interface ConnectionCoverageDto {
  from: IsoDateTime | null;
  to: IsoDateTime | null;
  limitedBySource: boolean;
}

export interface ConnectionDto {
  id: Id;
  exchange: ExchangeName;
  label: string;
  walletAddress: WalletAddress | null;
  status: ConnectionStatus;
  coverage: ConnectionCoverageDto;
  lastSyncAt: IsoDateTime | null;
  lastSuccessfulSyncAt: IsoDateTime | null;
  lastError: {
    code: string;
    message: string;
    at: IsoDateTime;
  } | null;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export interface StartSyncRequest {
  mode?: "incremental" | "full";
}

export type SyncStatus = "queued" | "running" | "succeeded" | "partial" | "failed";
export type SyncStage =
  | "queued"
  | "fills"
  | "funding"
  | "positions"
  | "normalize"
  | "reconcile"
  | "done";

export interface SyncWarningDto {
  code: string;
  message: string;
}

export interface SyncRunDto {
  id: Id;
  connectionId: Id;
  status: SyncStatus;
  stage: SyncStage;
  progress: {
    completed: number;
    total: number;
  };
  counts: {
    received: number;
    inserted: number;
    duplicates: number;
    normalized: number;
  };
  warnings: SyncWarningDto[];
  error: {
    code: string;
    message: string;
    retryable: boolean;
  } | null;
  startedAt: IsoDateTime | null;
  finishedAt: IsoDateTime | null;
  createdAt: IsoDateTime;
}

export interface DashboardSummaryQuery {
  connectionId: Id;
  period?: AnalysisPeriod;
}

export interface MetricValueDto {
  value: DecimalString | null;
  previousValue: DecimalString | null;
  changePercent: DecimalString | null;
}

export interface DashboardMetricsDto {
  grossRealizedPnl: MetricValueDto;
  netRealizedPnl: MetricValueDto;
  fees: MetricValueDto;
  funding: MetricValueDto;
  rebates: MetricValueDto;
  winRatePercent: MetricValueDto;
  closedTradeCount: number;
  winningTradeCount: number;
  losingTradeCount: number;
  averageWin: DecimalString | null;
  averageLoss: DecimalString | null;
  profitFactor: DecimalString | null;
  maxDrawdownAmount: DecimalString | null;
  maxDrawdownPercent: DecimalString | null;
}

export interface PerformancePointDto {
  at: IsoDateTime;
  dailyNetRealizedPnl: DecimalString;
  cumulativeNetRealizedPnl: DecimalString;
  accountEquity: DecimalString | null;
  eventCount: number;
  complete: boolean;
}

export interface CostBreakdownDto {
  fees: DecimalString;
  fundingPaid: DecimalString;
  fundingReceived: DecimalString;
  rebates: DecimalString;
  netCost: DecimalString;
  percentOfPositiveGrossPnl: DecimalString | null;
}

export interface PerformanceBreakdownRowDto {
  key: string;
  label: string;
  closedTradeCount: number;
  netRealizedPnl: DecimalString;
  winRatePercent: DecimalString | null;
  fees: DecimalString;
}

export interface InsightDto {
  id: Id;
  ruleId: string;
  severity: "watch" | "important" | "positive";
  title: string;
  explanation: string;
  evidence: {
    sampleSize: number;
    values: Record<string, DecimalString>;
  };
  filterQuery: string | null;
}

export interface DataQualityDto {
  status: "complete" | "partial" | "stale" | "syncing";
  coverageFrom: IsoDateTime | null;
  coverageTo: IsoDateTime | null;
  limitedBySource: boolean;
  lastSuccessfulSyncAt: IsoDateTime | null;
  warnings: Array<{
    code: string;
    message: string;
    affectedMetrics: string[];
  }>;
}

export interface DashboardSummaryDto {
  connectionId: Id;
  period: {
    key: AnalysisPeriod;
    from: IsoDateTime;
    to: IsoDateTime;
    timezone: string;
  };
  metrics: DashboardMetricsDto;
  performanceSeries: PerformancePointDto[];
  costs: CostBreakdownDto;
  breakdowns: {
    bySymbol: PerformanceBreakdownRowDto[];
    byTimeBucket: PerformanceBreakdownRowDto[];
    byDayOfWeek: PerformanceBreakdownRowDto[];
  };
  insights: InsightDto[];
  dataQuality: DataQualityDto;
  calculatedAt: IsoDateTime;
  calculatorVersion: number;
}

export interface TradesQuery {
  connectionId: Id;
  from?: IsoDateTime;
  to?: IsoDateTime;
  symbol?: string;
  side?: TradeSide;
  result?: TradeResult;
  timeBucket?: "0-4" | "4-8" | "8-12" | "12-16" | "16-20" | "20-24";
  limit?: number;
  cursor?: string;
}

export interface TradeListItemDto {
  id: Id;
  connectionId: Id;
  symbol: string;
  side: TradeSide;
  openedAt: IsoDateTime;
  closedAt: IsoDateTime;
  quantity: DecimalString;
  notional: DecimalString;
  averageEntryPrice: DecimalString;
  averageExitPrice: DecimalString;
  grossRealizedPnl: DecimalString;
  fees: DecimalString;
  allocatedFunding: DecimalString | null;
  netResult: DecimalString;
  result: TradeResult;
  fillCount: number;
}

export interface TradeDetailDto extends TradeListItemDto {
  fills: Array<{
    sourceEventId: string;
    occurredAt: IsoDateTime;
    direction: string;
    quantity: DecimalString;
    price: DecimalString;
    notional: DecimalString;
    fee: DecimalString;
    isMaker: boolean | null;
  }>;
  ledgerComponents: Array<{
    type: "realized_pnl" | "fee" | "funding" | "rebate";
    amount: DecimalString;
    occurredAt: IsoDateTime;
    sourceEventId: string;
  }>;
}

// Internal normalized contracts

export interface SourceFill {
  exchange: "hyperliquid" | "binance";
  sourceEventId: string;
  sourceTime: IsoDateTime;
  symbol: string;
  direction: string;
  quantity: DecimalString;
  price: DecimalString;
  notional: DecimalString;
  closedPnl: DecimalString;
  fee: DecimalString;
  feeCurrency: string;
  isMaker: boolean | null;
  nativeOrderId: string | null;
  raw: Record<string, unknown>;
}

export interface SourceFunding {
  exchange: "hyperliquid" | "binance";
  sourceEventId: string;
  sourceTime: IsoDateTime;
  symbol: string;
  amount: DecimalString;
  rate: DecimalString | null;
  notional: DecimalString | null;
  currency: string;
  raw: Record<string, unknown>;
}

export interface SourceAccountState {
  exchange: "hyperliquid" | "binance";
  capturedAt: IsoDateTime;
  accountValue: DecimalString;
  marginUsed: DecimalString | null;
  withdrawable: DecimalString | null;
  positions: Array<{
    symbol: string;
    side: TradeSide;
    size: DecimalString;
    entryPrice: DecimalString | null;
    markPrice: DecimalString | null;
    notional: DecimalString | null;
    leverage: DecimalString | null;
    liquidationPrice: DecimalString | null;
    unrealizedPnl: DecimalString | null;
  }>;
  raw: Record<string, unknown>;
}

