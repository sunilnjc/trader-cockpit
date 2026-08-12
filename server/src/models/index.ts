import mongoose, { Schema } from "mongoose";

const decimal = Schema.Types.Decimal128;
const timestamps = { timestamps: true, versionKey: false } as const;

const profileSchema = new Schema({
  userId: { type: String, required: true }, email: String, timezone: { type: String, default: "UTC" }, reportingCurrency: { type: String, default: "USD" }
}, timestamps);
profileSchema.index({ userId: 1 }, { unique: true });

const connectionSchema = new Schema({
  id: { type: String, required: true, unique: true }, userId: { type: String, required: true },
  exchange: { type: String, enum: ["hyperliquid", "binance_csv", "binance_api"], required: true }, label: { type: String, required: true },
  identity: { walletAddress: String, accountReference: String }, credentialRef: String,
  status: { type: String, enum: ["active", "error", "deleted"], required: true },
  syncCursor: { fillsAfterMs: Number, fundingAfterMs: Number, latestSourceTimeMs: Number },
  coverage: { from: Date, to: Date, limitedBySource: { type: Boolean, default: false } },
  lastSyncAt: Date, lastSuccessfulSyncAt: Date,
  lastError: { code: String, message: String, at: Date }, deletedAt: Date
}, timestamps);
connectionSchema.index({ userId: 1, status: 1 });
connectionSchema.index(
  { userId: 1, exchange: 1, "identity.walletAddress": 1 },
  { unique: true, partialFilterExpression: { deletedAt: { $exists: false }, "identity.walletAddress": { $type: "string" } } }
);

const syncRunSchema = new Schema({
  id: { type: String, required: true, unique: true }, userId: { type: String, required: true }, connectionId: { type: String, required: true },
  idempotencyKey: String, status: { type: String, required: true }, stage: { type: String, required: true },
  progress: { completed: Number, total: Number }, window: { from: Date, to: Date },
  counts: { received: Number, inserted: Number, duplicates: Number, normalized: Number },
  warnings: [{ code: String, message: String, _id: false }], error: { code: String, message: String, retryable: Boolean },
  startedAt: Date, finishedAt: Date
}, timestamps);
syncRunSchema.index({ userId: 1, connectionId: 1, createdAt: -1 });
syncRunSchema.index({ connectionId: 1, idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } });

const rawEventSchema = new Schema({
  id: { type: String, required: true, unique: true }, userId: { type: String, required: true }, connectionId: { type: String, required: true },
  exchange: { type: String, required: true }, eventType: { type: String, required: true }, sourceEventId: { type: String, required: true },
  sourceTime: { type: Date, required: true }, fetchedAt: { type: Date, required: true }, payloadVersion: { type: Number, required: true },
  payload: { type: Schema.Types.Mixed, required: true }, normalizedAt: Date
}, { ...timestamps, updatedAt: false });
rawEventSchema.index({ connectionId: 1, eventType: 1, sourceEventId: 1 }, { unique: true });
rawEventSchema.index({ connectionId: 1, sourceTime: 1 });
rawEventSchema.index({ connectionId: 1, normalizedAt: 1 });

const ledgerEntrySchema = new Schema({
  id: { type: String, required: true, unique: true }, userId: { type: String, required: true }, connectionId: { type: String, required: true }, rawEventId: String,
  sourceEventId: { type: String, required: true }, entryKey: { type: String, required: true }, occurredAt: { type: Date, required: true },
  type: { type: String, required: true }, symbol: String, side: String, quantity: decimal, price: decimal, notional: decimal,
  amount: { type: decimal, required: true }, currency: { type: String, required: true }, tradeGroupKey: String,
  metadata: { feeType: String, orderId: String, transactionHash: String, isMaker: Boolean }
}, { ...timestamps, updatedAt: false });
ledgerEntrySchema.index({ connectionId: 1, entryKey: 1 }, { unique: true });
ledgerEntrySchema.index({ connectionId: 1, occurredAt: -1 });
ledgerEntrySchema.index({ connectionId: 1, type: 1, occurredAt: -1 });
ledgerEntrySchema.index({ connectionId: 1, symbol: 1, occurredAt: -1 });
ledgerEntrySchema.index({ connectionId: 1, tradeGroupKey: 1 });

const positionSchema = new Schema({
  id: { type: String, required: true, unique: true }, userId: { type: String, required: true }, connectionId: { type: String, required: true },
  capturedAt: { type: Date, required: true }, accountValue: { type: decimal, required: true }, marginUsed: decimal, withdrawable: decimal,
  positions: [{ symbol: String, side: String, size: decimal, entryPrice: decimal, markPrice: decimal, notional: decimal, leverage: decimal, liquidationPrice: decimal, unrealizedPnl: decimal, _id: false }],
  raw: Schema.Types.Mixed
}, { ...timestamps, updatedAt: false });
positionSchema.index({ connectionId: 1, capturedAt: -1 });

const analyticsSchema = new Schema({
  userId: String, connectionId: String, period: String, periodFrom: Date, periodTo: Date, sourceWatermark: Date,
  calculatorVersion: Number, metrics: Schema.Types.Mixed, series: Schema.Types.Mixed, breakdowns: Schema.Types.Mixed,
  dataQuality: Schema.Types.Mixed, calculatedAt: Date
}, { ...timestamps, updatedAt: false });
analyticsSchema.index({ connectionId: 1, period: 1, sourceWatermark: 1, calculatorVersion: 1 }, { unique: true });
analyticsSchema.index({ connectionId: 1, calculatedAt: -1 });

const insightSchema = new Schema({
  userId: String, connectionId: String, analyticsSnapshotId: String, ruleId: String, ruleVersion: Number,
  severity: String, title: String, explanation: String, evidence: Schema.Types.Mixed, filterQuery: String
}, { ...timestamps, updatedAt: false });
insightSchema.index({ analyticsSnapshotId: 1, ruleId: 1 }, { unique: true });

const tradeSchema = new Schema({
  id: { type: String, required: true, unique: true }, userId: { type: String, required: true }, connectionId: { type: String, required: true }, sourceEventId: String,
  symbol: String, side: String, openedAt: Date, closedAt: Date, quantity: decimal, notional: decimal,
  averageEntryPrice: decimal, averageExitPrice: decimal, grossRealizedPnl: decimal, fees: decimal, allocatedFunding: decimal,
  netResult: decimal, result: String, fillCount: Number, fills: Schema.Types.Mixed
}, timestamps);
tradeSchema.index({ connectionId: 1, closedAt: -1, id: -1 });

export const ProfileModel = mongoose.model("Profile", profileSchema, "profiles");
export const ConnectionModel = mongoose.model("ExchangeConnection", connectionSchema, "exchange_connections");
export const SyncRunModel = mongoose.model("SyncRun", syncRunSchema, "sync_runs");
export const RawEventModel = mongoose.model("RawExchangeEvent", rawEventSchema, "raw_exchange_events");
export const LedgerEntryModel = mongoose.model("LedgerEntry", ledgerEntrySchema, "ledger_entries");
export const PositionSnapshotModel = mongoose.model("PositionSnapshot", positionSchema, "position_snapshots");
export const AnalyticsSnapshotModel = mongoose.model("AnalyticsSnapshot", analyticsSchema, "analytics_snapshots");
export const InsightModel = mongoose.model("Insight", insightSchema, "insights");
export const TradeModel = mongoose.model("ClosedTrade", tradeSchema, "closed_trades");
