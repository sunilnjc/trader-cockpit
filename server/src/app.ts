import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import helmet from "helmet";
import pino from "pino";
import pinoHttp from "pino-http";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import type { AppEnv } from "./config/env";
import type { Repository } from "./repositories/repository";
import type { ExchangeAdapter } from "./integrations/exchange-adapter";
import type { TokenVerifier } from "./middleware/auth";
import { requireAuth } from "./middleware/auth";
import { requestId } from "./middleware/request-id";
import { AppError, errorHandler, notFound } from "./shared/errors";
import { ConnectionsService } from "./modules/connections/service";
import { SyncService } from "./modules/sync/service";
import { AnalyticsService } from "./modules/analytics/service";
import { decodeCursor, encodeCursor } from "./shared/ids";
import type { Connection, SyncRun, Trade } from "./domain/types";

const wallet = z.string().regex(/^0x[a-fA-F0-9]{40}$/, "must be a 42-character EVM address");
const idValue = z.string().min(4).max(128);
const emptyObject = z.object({}).strict();

export interface AppDependencies {
  env: AppEnv;
  repository: Repository;
  exchange: ExchangeAdapter;
  tokenVerifier: TokenVerifier;
}

export function createApp(deps: AppDependencies) {
  const app = express();
  const logger = pino({ level: deps.env.LOG_LEVEL, redact: ["req.headers.authorization", "headers.authorization"] });
  const connections = new ConnectionsService(deps.repository, deps.exchange);
  const sync = new SyncService(deps.repository, deps.exchange, deps.env);
  const analytics = new AnalyticsService(deps.repository);
  const limited = (limit: number) => rateLimit({ windowMs: 60_000, limit, standardHeaders: "draft-7", legacyHeaders: false, handler: (_req, _res, next) => next(new AppError(429, "RATE_LIMITED", "Too many requests. Please retry later.", true)) });
  const previewLimiter = limited(30);
  const syncLimiter = limited(10);
  const readLimiter = limited(120);

  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({ origin: deps.env.WEB_ORIGIN, credentials: false, methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"], allowedHeaders: ["authorization", "content-type", "idempotency-key", "x-request-id"] }));
  app.use(express.json({ limit: "100kb" }));
  app.use(requestId);
  app.use(pinoHttp({ logger, genReqId: (_req, res) => res.locals.requestId }));
  app.use(rateLimit({ windowMs: 60_000, limit: 180, standardHeaders: "draft-7", legacyHeaders: false, handler: (_req, _res, next) => next(new AppError(429, "RATE_LIMITED", "Too many requests. Please retry later.", true)) }));

  const api = express.Router();
  api.get("/health", (_req, res) => success(res, { status: "ok", version: "0.1.0", time: new Date().toISOString(), mode: deps.env.MONGODB_URI ? "mongo" : "memory" }));
  api.use(requireAuth(deps.tokenVerifier));

  api.post("/connections/hyperliquid/preview", previewLimiter, asyncRoute(async (req, res) => {
    const body = z.object({ walletAddress: wallet }).strict().parse(req.body);
    success(res, await connections.preview(body.walletAddress));
  }));
  api.post("/connections/hyperliquid", asyncRoute(async (req, res) => {
    const body = z.object({ walletAddress: wallet, label: z.string().trim().min(1).max(60).optional() }).strict().parse(req.body);
    success(res, connectionDto(await connections.create(req.auth!.userId, body.walletAddress, body.label)), 201);
  }));
  api.get("/connections", asyncRoute(async (req, res) => { emptyObject.parse(req.query); success(res, (await connections.list(req.auth!.userId)).map(connectionDto)); }));
  api.get("/connections/:connectionId", asyncRoute(async (req, res) => { const connectionId = idValue.parse(req.params.connectionId); success(res, connectionDto(await connections.get(req.auth!.userId, connectionId))); }));
  api.patch("/connections/:connectionId", asyncRoute(async (req, res) => {
    const connectionId = idValue.parse(req.params.connectionId); const body = z.object({ label: z.string().trim().min(1).max(60) }).strict().parse(req.body);
    success(res, connectionDto(await connections.rename(req.auth!.userId, connectionId, body.label)));
  }));
  api.delete("/connections/:connectionId", asyncRoute(async (req, res) => { await connections.remove(req.auth!.userId, idValue.parse(req.params.connectionId)); res.status(204).send(); }));
  api.post("/connections/:connectionId/sync", syncLimiter, asyncRoute(async (req, res) => {
    const connectionId = idValue.parse(req.params.connectionId); const body = z.object({ mode: z.enum(["incremental", "full"]).default("incremental") }).strict().parse(req.body ?? {});
    const key = z.string().min(8).max(128).optional().parse(req.header("idempotency-key"));
    success(res, syncDto(await sync.start(req.auth!.userId, connectionId, body.mode, key)), 202);
  }));
  api.get("/sync-runs/:syncRunId", asyncRoute(async (req, res) => { success(res, syncDto(await sync.get(req.auth!.userId, idValue.parse(req.params.syncRunId)))); }));
  api.get("/dashboard/summary", readLimiter, asyncRoute(async (req, res) => {
    const query = z.object({ connectionId: idValue, period: z.enum(["7d", "30d", "90d", "all"]).default("30d") }).strict().parse(req.query);
    success(res, await analytics.dashboard(req.auth!.userId, query.connectionId, query.period));
  }));
  api.get("/trades", readLimiter, asyncRoute(async (req, res) => {
    const query = z.object({ connectionId: idValue, from: z.string().datetime().optional(), to: z.string().datetime().optional(), symbol: z.string().min(1).max(30).optional(), side: z.enum(["long", "short"]).optional(), result: z.enum(["win", "loss", "breakeven"]).optional(), timeBucket: z.enum(["0-4", "4-8", "8-12", "12-16", "16-20", "20-24"]).optional(), limit: z.coerce.number().int().min(1).max(100).default(50), cursor: z.string().max(1000).optional() }).strict().parse(req.query);
    if (!await deps.repository.getConnection(req.auth!.userId, query.connectionId)) throw notFound("connection");
    let trades = await deps.repository.listTrades(req.auth!.userId, query.connectionId, query);
    if (query.timeBucket) { const [fromHour, toHour] = query.timeBucket.split("-").map(Number); trades = trades.filter((t) => { const h = new Date(t.closedAt).getUTCHours(); return h >= fromHour && h < toHour; }); }
    if (query.cursor) { const cursor = decodeCursor(query.cursor); if (!cursor.closedAt || !cursor.id) throw new AppError(400, "VALIDATION_FAILED", "Cursor is invalid."); trades = trades.filter((t) => t.closedAt < cursor.closedAt || (t.closedAt === cursor.closedAt && t.id < cursor.id)); }
    const page = trades.slice(0, query.limit); const hasMore = trades.length > query.limit; const last = page.at(-1);
    res.json({ data: page.map(tradeListDto), meta: { requestId: res.locals.requestId, hasMore, ...(hasMore && last ? { nextCursor: encodeCursor({ closedAt: last.closedAt, id: last.id }) } : {}) } });
  }));
  api.get("/trades/:tradeId", asyncRoute(async (req, res) => {
    const trade = await deps.repository.getTrade(req.auth!.userId, idValue.parse(req.params.tradeId)); if (!trade) throw notFound("trade");
    success(res, { ...tradeListDto(trade), fills: trade.fills, ledgerComponents: [{ type: "realized_pnl", amount: trade.grossRealizedPnl, occurredAt: trade.closedAt, sourceEventId: trade.sourceEventId }, { type: "fee", amount: trade.fees, occurredAt: trade.closedAt, sourceEventId: trade.sourceEventId }] });
  }));

  app.use("/api/v1", api);
  app.use((_req, _res, next) => next(new AppError(404, "CONNECTION_NOT_FOUND", "Route not found.")));
  app.use(errorHandler);
  return { app, services: { connections, sync, analytics } };
}

function asyncRoute(handler: (req: Request, res: Response) => Promise<void>) { return (req: Request, res: Response, next: NextFunction) => { void handler(req, res).catch(next); }; }
function success(res: Response, data: unknown, status = 200): void { res.status(status).json({ data, meta: { requestId: res.locals.requestId } }); }
function connectionDto(connection: Connection) { const { userId: _userId, syncCursor: _syncCursor, deletedAt: _deletedAt, ...dto } = connection; return dto; }
function syncDto(run: SyncRun) { const { userId: _userId, idempotencyKey: _key, window: _window, updatedAt: _updatedAt, ...dto } = run; return dto; }
function tradeListDto(trade: Trade) { const { userId: _userId, sourceEventId: _source, fills: _fills, ...dto } = trade; return dto; }
