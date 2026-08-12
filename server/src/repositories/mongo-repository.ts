import mongoose from "mongoose";
import Decimal from "decimal.js";
import type { Connection, FundingEntry, PositionSnapshot, SourceAccountState, SourceFill, SourceFunding, SyncRun, Trade } from "../domain/types";
import { AnalyticsSnapshotModel, ConnectionModel, InsightModel, LedgerEntryModel, PositionSnapshotModel, ProfileModel, RawEventModel, SyncRunModel, TradeModel } from "../models";
import { id, stableId } from "../shared/ids";
import { AppError } from "../shared/errors";
import type { Repository, TradeFilter } from "./repository";

type Plain = Record<string, any>;
const d128 = (value: string) => mongoose.Types.Decimal128.fromString(value);
const decimalText = (value: unknown): string => value == null ? "0" : typeof value === "string" ? value : (value as { toString(): string }).toString();
const iso = (value: unknown): string | null => value ? new Date(value as string | number | Date).toISOString() : null;

export async function connectMongo(uri: string): Promise<void> {
  await mongoose.connect(uri, { maxPoolSize: 10, serverSelectionTimeoutMS: 10000 });
  await Promise.all([ProfileModel.init(), ConnectionModel.init(), SyncRunModel.init(), RawEventModel.init(), LedgerEntryModel.init(), PositionSnapshotModel.init(), AnalyticsSnapshotModel.init(), InsightModel.init(), TradeModel.init()]);
}

export class MongoRepository implements Repository {
  async createConnection(input: Pick<Connection, "userId" | "label" | "walletAddress">): Promise<Connection> {
    const doc = await ConnectionModel.create({ id: id("con"), userId: input.userId, exchange: "hyperliquid", label: input.label,
      identity: { walletAddress: input.walletAddress.toLowerCase() }, status: "active", syncCursor: {}, coverage: { limitedBySource: false } });
    return connectionFrom(doc.toObject());
  }
  async listConnections(userId: string): Promise<Connection[]> { return (await ConnectionModel.find({ userId, status: { $ne: "deleted" } }).sort({ createdAt: -1 }).lean()).map(connectionFrom); }
  async getConnection(userId: string, idValue: string): Promise<Connection | null> { const doc = await ConnectionModel.findOne({ id: idValue, userId, status: { $ne: "deleted" } }).lean(); return doc ? connectionFrom(doc) : null; }
  async updateConnection(userId: string, idValue: string, patch: Partial<Connection>): Promise<Connection | null> {
    const update: Plain = {};
    for (const key of ["label", "status", "coverage", "syncCursor", "lastSyncAt", "lastSuccessfulSyncAt", "lastError", "deletedAt"] as const) if (patch[key] !== undefined) update[key] = patch[key];
    const doc = await ConnectionModel.findOneAndUpdate({ id: idValue, userId, status: { $ne: "deleted" } }, { $set: update }, { new: true }).lean();
    return doc ? connectionFrom(doc) : null;
  }
  async deleteConnection(userId: string, idValue: string): Promise<boolean> { const result = await ConnectionModel.updateOne({ id: idValue, userId, status: { $ne: "deleted" } }, { $set: { status: "deleted", deletedAt: new Date() } }); return result.modifiedCount === 1; }
  async findConnectionByWallet(userId: string, walletAddress: string): Promise<Connection | null> { const doc = await ConnectionModel.findOne({ userId, status: { $ne: "deleted" }, "identity.walletAddress": walletAddress.toLowerCase() }).lean(); return doc ? connectionFrom(doc) : null; }

  async createSyncRun(run: SyncRun): Promise<SyncRun> { const doc = await SyncRunModel.create(syncToDb(run)); return syncFrom(doc.toObject()); }
  async getSyncRun(userId: string, idValue: string): Promise<SyncRun | null> { const doc = await SyncRunModel.findOne({ id: idValue, userId }).lean(); return doc ? syncFrom(doc) : null; }
  async getSyncByIdempotency(connectionId: string, key: string): Promise<SyncRun | null> { const doc = await SyncRunModel.findOne({ connectionId, idempotencyKey: key }).lean(); return doc ? syncFrom(doc) : null; }
  async getActiveSync(connectionId: string): Promise<SyncRun | null> { const doc = await SyncRunModel.findOne({ connectionId, status: { $in: ["queued", "running"] } }).sort({ createdAt: -1 }).lean(); return doc ? syncFrom(doc) : null; }
  async updateSyncRun(idValue: string, patch: Partial<SyncRun>): Promise<SyncRun> { const doc = await SyncRunModel.findOneAndUpdate({ id: idValue }, { $set: syncPatchToDb(patch) }, { new: true }).lean(); if (!doc) throw new AppError(404, "SYNC_RUN_NOT_FOUND", "Synchronization run not found."); return syncFrom(doc); }
  async failStaleSyncRuns(before: string): Promise<void> { await SyncRunModel.updateMany({ status: { $in: ["queued", "running"] }, updatedAt: { $lt: new Date(before) } }, { $set: { status: "failed", stage: "done", finishedAt: new Date(), error: { code: "WORKER_RESTARTED", message: "Worker restarted during synchronization.", retryable: true } } }); }

  async recordFill(userId: string, connectionId: string, fill: SourceFill): Promise<{ inserted: boolean; normalized: number }> {
    const rawId = id("raw");
    const raw = await RawEventModel.updateOne(
      { connectionId, eventType: "fill", sourceEventId: fill.sourceEventId },
      { $setOnInsert: { id: rawId, userId, connectionId, exchange: "hyperliquid", eventType: "fill", sourceEventId: fill.sourceEventId, sourceTime: new Date(fill.sourceTime), fetchedAt: new Date(), payloadVersion: 1, payload: fill.raw, normalizedAt: new Date() } },
      { upsert: true }
    );
    if (raw.upsertedCount === 0) return { inserted: false, normalized: 0 };
    const common = { userId, connectionId, rawEventId: rawId, sourceEventId: fill.sourceEventId, occurredAt: new Date(fill.sourceTime), symbol: fill.symbol, side: fill.side, currency: fill.feeCurrency, tradeGroupKey: fill.sourceEventId };
    await Promise.all([
      LedgerEntryModel.updateOne({ connectionId, entryKey: `${fill.sourceEventId}:pnl` }, { $setOnInsert: { id: id("led"), ...common, entryKey: `${fill.sourceEventId}:pnl`, type: "realized_pnl", amount: d128(fill.closedPnl), metadata: { orderId: fill.nativeOrderId, isMaker: fill.isMaker } } }, { upsert: true }),
      LedgerEntryModel.updateOne({ connectionId, entryKey: `${fill.sourceEventId}:fee` }, { $setOnInsert: { id: id("led"), ...common, entryKey: `${fill.sourceEventId}:fee`, type: "fee", amount: d128(fill.fee), quantity: d128(fill.quantity), price: d128(fill.price), notional: d128(fill.notional), metadata: { orderId: fill.nativeOrderId, isMaker: fill.isMaker } } }, { upsert: true })
    ]);
    if (!new Decimal(fill.closedPnl).isZero()) {
      const result = new Decimal(fill.closedPnl).plus(fill.fee);
      await TradeModel.updateOne({ id: stableId("trd", connectionId, fill.sourceEventId) }, { $setOnInsert: {
        id: stableId("trd", connectionId, fill.sourceEventId), userId, connectionId, sourceEventId: fill.sourceEventId,
        symbol: fill.symbol, side: fill.side, openedAt: new Date(fill.sourceTime), closedAt: new Date(fill.sourceTime), quantity: d128(fill.quantity), notional: d128(fill.notional),
        averageEntryPrice: d128(fill.price), averageExitPrice: d128(fill.price), grossRealizedPnl: d128(fill.closedPnl), fees: d128(fill.fee), netResult: d128(result.toString()),
        result: result.abs().lte("0.00000001") ? "breakeven" : result.isPositive() ? "win" : "loss", fillCount: 1,
        fills: [{ sourceEventId: fill.sourceEventId, occurredAt: fill.sourceTime, direction: fill.direction, quantity: fill.quantity, price: fill.price, notional: fill.notional, fee: fill.fee, isMaker: fill.isMaker }]
      } }, { upsert: true });
    }
    return { inserted: true, normalized: 2 };
  }

  async recordFunding(userId: string, connectionId: string, funding: SourceFunding): Promise<{ inserted: boolean; normalized: number }> {
    const rawId = id("raw");
    const raw = await RawEventModel.updateOne({ connectionId, eventType: "funding", sourceEventId: funding.sourceEventId }, { $setOnInsert: { id: rawId, userId, connectionId, exchange: "hyperliquid", eventType: "funding", sourceEventId: funding.sourceEventId, sourceTime: new Date(funding.sourceTime), fetchedAt: new Date(), payloadVersion: 1, payload: funding.raw, normalizedAt: new Date() } }, { upsert: true });
    if (raw.upsertedCount === 0) return { inserted: false, normalized: 0 };
    await LedgerEntryModel.updateOne({ connectionId, entryKey: `${funding.sourceEventId}:funding` }, { $setOnInsert: { id: id("led"), userId, connectionId, rawEventId: rawId, sourceEventId: funding.sourceEventId, entryKey: `${funding.sourceEventId}:funding`, occurredAt: new Date(funding.sourceTime), type: "funding", symbol: funding.symbol, amount: d128(funding.amount), currency: funding.currency, metadata: {} } }, { upsert: true });
    return { inserted: true, normalized: 1 };
  }

  async recordAccountState(userId: string, connectionId: string, state: SourceAccountState): Promise<void> {
    const sourceEventId = stableId("hlstate", connectionId, state.capturedAt.slice(0, 16), state.accountValue);
    await RawEventModel.updateOne(
      { connectionId, eventType: "account_state", sourceEventId },
      { $setOnInsert: { id: id("raw"), userId, connectionId, exchange: "hyperliquid", eventType: "account_state", sourceEventId, sourceTime: new Date(state.capturedAt), fetchedAt: new Date(), payloadVersion: 1, payload: state.raw, normalizedAt: new Date() } },
      { upsert: true }
    );
    await PositionSnapshotModel.create({ id: id("pos"), userId, connectionId, capturedAt: new Date(state.capturedAt), accountValue: d128(state.accountValue), marginUsed: state.marginUsed ? d128(state.marginUsed) : undefined, withdrawable: state.withdrawable ? d128(state.withdrawable) : undefined, positions: state.positions.map((p) => ({ ...p, size: d128(p.size), entryPrice: p.entryPrice ? d128(p.entryPrice) : undefined, notional: p.notional ? d128(p.notional) : undefined, leverage: p.leverage ? d128(p.leverage) : undefined, liquidationPrice: p.liquidationPrice ? d128(p.liquidationPrice) : undefined, unrealizedPnl: p.unrealizedPnl ? d128(p.unrealizedPnl) : undefined })), raw: state.raw });
  }

  async listTrades(userId: string, connectionId: string, filter: TradeFilter = {}): Promise<Trade[]> { const query: Plain = { userId, connectionId }; if (filter.from || filter.to) query.closedAt = { ...(filter.from ? { $gte: new Date(filter.from) } : {}), ...(filter.to ? { $lte: new Date(filter.to) } : {}) }; if (filter.symbol) query.symbol = filter.symbol; if (filter.side) query.side = filter.side; if (filter.result) query.result = filter.result; return (await TradeModel.find(query).sort({ closedAt: -1, id: -1 }).lean()).map(tradeFrom); }
  async getTrade(userId: string, idValue: string): Promise<Trade | null> { const doc = await TradeModel.findOne({ id: idValue, userId }).lean(); return doc ? tradeFrom(doc) : null; }
  async listFunding(userId: string, connectionId: string, from?: string, to?: string): Promise<FundingEntry[]> { const query: Plain = { userId, connectionId, type: "funding" }; if (from || to) query.occurredAt = { ...(from ? { $gte: new Date(from) } : {}), ...(to ? { $lte: new Date(to) } : {}) }; return (await LedgerEntryModel.find(query).lean()).map((doc: Plain) => ({ id: doc.id, userId: doc.userId, connectionId: doc.connectionId, sourceEventId: doc.sourceEventId, occurredAt: iso(doc.occurredAt)!, symbol: doc.symbol, amount: decimalText(doc.amount) })); }
  async getLatestPosition(userId: string, connectionId: string): Promise<PositionSnapshot | null> { const doc = await PositionSnapshotModel.findOne({ userId, connectionId }).sort({ capturedAt: -1 }).lean(); if (!doc) return null; const value = doc as Plain; return { id: value.id, userId, connectionId, exchange: "hyperliquid", capturedAt: iso(value.capturedAt)!, accountValue: decimalText(value.accountValue), marginUsed: value.marginUsed ? decimalText(value.marginUsed) : null, withdrawable: value.withdrawable ? decimalText(value.withdrawable) : null, positions: (value.positions ?? []).map((p: Plain) => ({ symbol: p.symbol, side: p.side, size: decimalText(p.size), entryPrice: p.entryPrice ? decimalText(p.entryPrice) : null, markPrice: p.markPrice ? decimalText(p.markPrice) : null, notional: p.notional ? decimalText(p.notional) : null, leverage: p.leverage ? decimalText(p.leverage) : null, liquidationPrice: p.liquidationPrice ? decimalText(p.liquidationPrice) : null, unrealizedPnl: p.unrealizedPnl ? decimalText(p.unrealizedPnl) : null })), raw: (value.raw ?? {}) as Record<string, unknown> }; }
}

function connectionFrom(doc: Plain): Connection { return { id: doc.id, userId: doc.userId, exchange: "hyperliquid", label: doc.label, walletAddress: doc.identity.walletAddress, status: doc.status, coverage: { from: iso(doc.coverage?.from), to: iso(doc.coverage?.to), limitedBySource: Boolean(doc.coverage?.limitedBySource) }, syncCursor: doc.syncCursor ?? {}, lastSyncAt: iso(doc.lastSyncAt), lastSuccessfulSyncAt: iso(doc.lastSuccessfulSyncAt), lastError: doc.lastError?.code ? { code: doc.lastError.code, message: doc.lastError.message, at: iso(doc.lastError.at)! } : null, deletedAt: iso(doc.deletedAt), createdAt: iso(doc.createdAt)!, updatedAt: iso(doc.updatedAt)! }; }
function syncToDb(run: SyncRun): Plain { return { ...run, window: { from: new Date(run.window.from), to: new Date(run.window.to) }, startedAt: run.startedAt ? new Date(run.startedAt) : undefined, finishedAt: run.finishedAt ? new Date(run.finishedAt) : undefined, createdAt: new Date(run.createdAt), updatedAt: new Date(run.updatedAt) }; }
function syncPatchToDb(patch: Partial<SyncRun>): Plain { const result: Plain = { ...patch }; for (const key of ["startedAt", "finishedAt", "createdAt", "updatedAt"] as const) if (patch[key]) result[key] = new Date(patch[key]!); if (patch.window) result.window = { from: new Date(patch.window.from), to: new Date(patch.window.to) }; return result; }
function syncFrom(doc: Plain): SyncRun { return { id: doc.id, userId: doc.userId, connectionId: doc.connectionId, ...(doc.idempotencyKey ? { idempotencyKey: doc.idempotencyKey } : {}), status: doc.status, stage: doc.stage, progress: doc.progress, counts: doc.counts, warnings: (doc.warnings ?? []).map((w: Plain) => ({ code: w.code, message: w.message })), error: doc.error?.code ? { code: doc.error.code, message: doc.error.message, retryable: doc.error.retryable } : null, window: { from: iso(doc.window.from)!, to: iso(doc.window.to)! }, startedAt: iso(doc.startedAt), finishedAt: iso(doc.finishedAt), createdAt: iso(doc.createdAt)!, updatedAt: iso(doc.updatedAt)! }; }
function tradeFrom(doc: Plain): Trade { return { id: doc.id, userId: doc.userId, connectionId: doc.connectionId, sourceEventId: doc.sourceEventId, symbol: doc.symbol, side: doc.side, openedAt: iso(doc.openedAt)!, closedAt: iso(doc.closedAt)!, quantity: decimalText(doc.quantity), notional: decimalText(doc.notional), averageEntryPrice: decimalText(doc.averageEntryPrice), averageExitPrice: decimalText(doc.averageExitPrice), grossRealizedPnl: decimalText(doc.grossRealizedPnl), fees: decimalText(doc.fees), allocatedFunding: doc.allocatedFunding ? decimalText(doc.allocatedFunding) : null, netResult: decimalText(doc.netResult), result: doc.result, fillCount: doc.fillCount, fills: doc.fills ?? [] }; }
