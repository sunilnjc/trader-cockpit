import type { Connection, FundingEntry, PositionSnapshot, RawEvent, SourceAccountState, SourceFill, SourceFunding, SyncRun, Trade } from "../domain/types";

export interface TradeFilter {
  from?: string;
  to?: string;
  symbol?: string;
  side?: "long" | "short";
  result?: "win" | "loss" | "breakeven";
}

export interface Repository {
  createConnection(input: Pick<Connection, "userId" | "label" | "walletAddress">): Promise<Connection>;
  listConnections(userId: string): Promise<Connection[]>;
  getConnection(userId: string, id: string): Promise<Connection | null>;
  updateConnection(userId: string, id: string, patch: Partial<Connection>): Promise<Connection | null>;
  deleteConnection(userId: string, id: string): Promise<boolean>;
  findConnectionByWallet(userId: string, walletAddress: string): Promise<Connection | null>;

  createSyncRun(run: SyncRun): Promise<SyncRun>;
  getSyncRun(userId: string, id: string): Promise<SyncRun | null>;
  getSyncByIdempotency(connectionId: string, key: string): Promise<SyncRun | null>;
  getActiveSync(connectionId: string): Promise<SyncRun | null>;
  updateSyncRun(id: string, patch: Partial<SyncRun>): Promise<SyncRun>;
  failStaleSyncRuns(before: string): Promise<void>;

  recordFill(userId: string, connectionId: string, fill: SourceFill): Promise<{ inserted: boolean; normalized: number }>;
  recordFunding(userId: string, connectionId: string, funding: SourceFunding): Promise<{ inserted: boolean; normalized: number }>;
  recordAccountState(userId: string, connectionId: string, state: SourceAccountState): Promise<void>;
  listTrades(userId: string, connectionId: string, filter?: TradeFilter): Promise<Trade[]>;
  getTrade(userId: string, id: string): Promise<Trade | null>;
  listFunding(userId: string, connectionId: string, from?: string, to?: string): Promise<FundingEntry[]>;
  getLatestPosition(userId: string, connectionId: string): Promise<PositionSnapshot | null>;
}
