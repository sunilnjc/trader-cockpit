import Decimal from "decimal.js";
import type { Connection, FundingEntry, PositionSnapshot, RawEvent, SourceAccountState, SourceFill, SourceFunding, SyncRun, Trade } from "../domain/types";
import { id, stableId } from "../shared/ids";
import { AppError } from "../shared/errors";
import type { Repository, TradeFilter } from "./repository";

export class MemoryRepository implements Repository {
  private readonly connections = new Map<string, Connection>();
  private readonly syncRuns = new Map<string, SyncRun>();
  private readonly rawEvents = new Map<string, RawEvent>();
  private readonly trades = new Map<string, Trade>();
  private readonly funding = new Map<string, FundingEntry>();
  private readonly positions = new Map<string, PositionSnapshot>();

  async createConnection(input: Pick<Connection, "userId" | "label" | "walletAddress">): Promise<Connection> {
    const now = new Date().toISOString();
    const connection: Connection = {
      id: id("con"), userId: input.userId, exchange: "hyperliquid", label: input.label,
      walletAddress: input.walletAddress.toLowerCase(), status: "active",
      coverage: { from: null, to: null, limitedBySource: false }, syncCursor: {},
      lastSyncAt: null, lastSuccessfulSyncAt: null, lastError: null, deletedAt: null,
      createdAt: now, updatedAt: now
    };
    this.connections.set(connection.id, connection);
    return structuredClone(connection);
  }

  async listConnections(userId: string): Promise<Connection[]> {
    return [...this.connections.values()].filter((c) => c.userId === userId && c.status !== "deleted")
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((c) => structuredClone(c));
  }

  async getConnection(userId: string, id: string): Promise<Connection | null> {
    const value = this.connections.get(id);
    return value?.userId === userId && value.status !== "deleted" ? structuredClone(value) : null;
  }

  async updateConnection(userId: string, idValue: string, patch: Partial<Connection>): Promise<Connection | null> {
    const current = await this.getConnection(userId, idValue);
    if (!current) return null;
    const updated = { ...current, ...structuredClone(patch), id: current.id, userId: current.userId, updatedAt: new Date().toISOString() };
    this.connections.set(idValue, updated);
    return structuredClone(updated);
  }

  async deleteConnection(userId: string, idValue: string): Promise<boolean> {
    const connection = await this.getConnection(userId, idValue);
    if (!connection) return false;
    const now = new Date().toISOString();
    this.connections.set(idValue, { ...connection, status: "deleted", deletedAt: now, updatedAt: now });
    return true;
  }

  async findConnectionByWallet(userId: string, walletAddress: string): Promise<Connection | null> {
    return (await this.listConnections(userId)).find((c) => c.walletAddress === walletAddress.toLowerCase()) ?? null;
  }

  async createSyncRun(run: SyncRun): Promise<SyncRun> { this.syncRuns.set(run.id, structuredClone(run)); return structuredClone(run); }
  async getSyncRun(userId: string, idValue: string): Promise<SyncRun | null> {
    const run = this.syncRuns.get(idValue); return run?.userId === userId ? structuredClone(run) : null;
  }
  async getSyncByIdempotency(connectionId: string, key: string): Promise<SyncRun | null> {
    return structuredClone([...this.syncRuns.values()].find((r) => r.connectionId === connectionId && r.idempotencyKey === key) ?? null);
  }
  async getActiveSync(connectionId: string): Promise<SyncRun | null> {
    return structuredClone([...this.syncRuns.values()].find((r) => r.connectionId === connectionId && ["queued", "running"].includes(r.status)) ?? null);
  }
  async updateSyncRun(idValue: string, patch: Partial<SyncRun>): Promise<SyncRun> {
    const current = this.syncRuns.get(idValue);
    if (!current) throw new AppError(404, "SYNC_RUN_NOT_FOUND", "Synchronization run not found.");
    const updated = { ...current, ...structuredClone(patch), updatedAt: new Date().toISOString() };
    this.syncRuns.set(idValue, updated); return structuredClone(updated);
  }
  async failStaleSyncRuns(before: string): Promise<void> {
    for (const run of this.syncRuns.values()) {
      if (["queued", "running"].includes(run.status) && run.updatedAt < before) {
        await this.updateSyncRun(run.id, { status: "failed", stage: "done", finishedAt: new Date().toISOString(), error: { code: "WORKER_RESTARTED", message: "Worker restarted during synchronization.", retryable: true } });
      }
    }
  }

  async recordFill(userId: string, connectionId: string, fill: SourceFill): Promise<{ inserted: boolean; normalized: number }> {
    const rawKey = `${connectionId}:fill:${fill.sourceEventId}`;
    if (this.rawEvents.has(rawKey)) return { inserted: false, normalized: 0 };
    const now = new Date().toISOString();
    this.rawEvents.set(rawKey, { id: id("raw"), userId, connectionId, exchange: "hyperliquid", eventType: "fill", sourceEventId: fill.sourceEventId, sourceTime: fill.sourceTime, fetchedAt: now, payloadVersion: 1, payload: fill.raw, normalizedAt: now });
    if (new Decimal(fill.closedPnl).isZero()) return { inserted: true, normalized: 2 };
    const result = new Decimal(fill.closedPnl).plus(fill.fee);
    const trade: Trade = {
      id: stableId("trd", connectionId, fill.sourceEventId), userId, connectionId, sourceEventId: fill.sourceEventId,
      symbol: fill.symbol, side: fill.side, openedAt: fill.sourceTime, closedAt: fill.sourceTime,
      quantity: fill.quantity, notional: fill.notional, averageEntryPrice: fill.price, averageExitPrice: fill.price,
      grossRealizedPnl: fill.closedPnl, fees: fill.fee, allocatedFunding: null, netResult: result.toString(),
      result: result.abs().lte("0.00000001") ? "breakeven" : result.isPositive() ? "win" : "loss", fillCount: 1,
      fills: [{ sourceEventId: fill.sourceEventId, occurredAt: fill.sourceTime, direction: fill.direction, quantity: fill.quantity, price: fill.price, notional: fill.notional, fee: fill.fee, isMaker: fill.isMaker }]
    };
    this.trades.set(trade.id, trade);
    return { inserted: true, normalized: 2 };
  }

  async recordFunding(userId: string, connectionId: string, source: SourceFunding): Promise<{ inserted: boolean; normalized: number }> {
    const key = `${connectionId}:funding:${source.sourceEventId}`;
    if (this.rawEvents.has(key)) return { inserted: false, normalized: 0 };
    const now = new Date().toISOString();
    this.rawEvents.set(key, { id: id("raw"), userId, connectionId, exchange: "hyperliquid", eventType: "funding", sourceEventId: source.sourceEventId, sourceTime: source.sourceTime, fetchedAt: now, payloadVersion: 1, payload: source.raw, normalizedAt: now });
    const entry: FundingEntry = { id: stableId("fund", connectionId, source.sourceEventId), userId, connectionId, sourceEventId: source.sourceEventId, occurredAt: source.sourceTime, symbol: source.symbol, amount: source.amount };
    this.funding.set(entry.id, entry);
    return { inserted: true, normalized: 1 };
  }

  async recordAccountState(userId: string, connectionId: string, state: SourceAccountState): Promise<void> {
    const sourceEventId = stableId("hlstate", connectionId, state.capturedAt.slice(0, 16), state.accountValue);
    const key = `${connectionId}:account_state:${sourceEventId}`;
    if (!this.rawEvents.has(key)) {
      const now = new Date().toISOString();
      this.rawEvents.set(key, { id: id("raw"), userId, connectionId, exchange: "hyperliquid", eventType: "account_state", sourceEventId, sourceTime: state.capturedAt, fetchedAt: now, payloadVersion: 1, payload: state.raw, normalizedAt: now });
    }
    this.positions.set(connectionId, { ...structuredClone(state), id: id("pos"), userId, connectionId });
  }

  async listTrades(userId: string, connectionId: string, filter: TradeFilter = {}): Promise<Trade[]> {
    return [...this.trades.values()].filter((trade) => trade.userId === userId && trade.connectionId === connectionId)
      .filter((trade) => !filter.from || trade.closedAt >= filter.from)
      .filter((trade) => !filter.to || trade.closedAt <= filter.to)
      .filter((trade) => !filter.symbol || trade.symbol === filter.symbol)
      .filter((trade) => !filter.side || trade.side === filter.side)
      .filter((trade) => !filter.result || trade.result === filter.result)
      .sort((a, b) => b.closedAt.localeCompare(a.closedAt) || b.id.localeCompare(a.id)).map((trade) => structuredClone(trade));
  }
  async getTrade(userId: string, idValue: string): Promise<Trade | null> { const trade = this.trades.get(idValue); return trade?.userId === userId ? structuredClone(trade) : null; }
  async listFunding(userId: string, connectionId: string, from?: string, to?: string): Promise<FundingEntry[]> {
    return [...this.funding.values()].filter((f) => f.userId === userId && f.connectionId === connectionId && (!from || f.occurredAt >= from) && (!to || f.occurredAt <= to)).map((f) => structuredClone(f));
  }
  async getLatestPosition(userId: string, connectionId: string): Promise<PositionSnapshot | null> { const value = this.positions.get(connectionId); return value?.userId === userId ? structuredClone(value) : null; }
}
