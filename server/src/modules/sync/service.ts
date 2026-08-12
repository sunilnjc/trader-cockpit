import type { AppEnv } from "../../config/env";
import type { SyncRun } from "../../domain/types";
import type { ExchangeAdapter } from "../../integrations/exchange-adapter";
import type { Repository } from "../../repositories/repository";
import { AppError, notFound } from "../../shared/errors";
import { id } from "../../shared/ids";

export class SyncService {
  private readonly queue: string[] = [];
  private running = false;
  private idleWaiters: Array<() => void> = [];

  constructor(private readonly repository: Repository, private readonly adapter: ExchangeAdapter, private readonly env: AppEnv) {}

  async reconcileStale(): Promise<void> { await this.repository.failStaleSyncRuns(new Date(Date.now() - 10 * 60_000).toISOString()); }

  async start(userId: string, connectionId: string, mode: "incremental" | "full", idempotencyKey?: string): Promise<SyncRun> {
    const connection = await this.repository.getConnection(userId, connectionId);
    if (!connection) throw notFound("connection");
    if (idempotencyKey) {
      const existing = await this.repository.getSyncByIdempotency(connectionId, idempotencyKey);
      if (existing) return existing;
    }
    const active = await this.repository.getActiveSync(connectionId);
    if (active) throw new AppError(409, "SYNC_IN_PROGRESS", "A synchronization is already in progress.", false, { syncRunId: active.id });
    const to = Date.now();
    const earliest = to - this.env.SYNC_MAX_HISTORY_DAYS * 86400000;
    const cursor = mode === "incremental" ? connection.syncCursor.latestSourceTimeMs : undefined;
    const from = Math.max(earliest, cursor ? cursor - 5 * 60_000 : earliest);
    const now = new Date().toISOString();
    const run: SyncRun = {
      id: id("syn"), userId, connectionId, ...(idempotencyKey ? { idempotencyKey } : {}), status: "queued", stage: "queued",
      progress: { completed: 0, total: 5 }, counts: { received: 0, inserted: 0, duplicates: 0, normalized: 0 }, warnings: [], error: null,
      window: { from: new Date(from).toISOString(), to: new Date(to).toISOString() }, startedAt: null, finishedAt: null, createdAt: now, updatedAt: now
    };
    await this.repository.createSyncRun(run);
    this.queuedRuns.set(run.id, run);
    this.queue.push(run.id);
    void this.drain();
    return run;
  }

  async get(userId: string, syncRunId: string): Promise<SyncRun> { const run = await this.repository.getSyncRun(userId, syncRunId); if (!run) throw notFound("sync"); return run; }

  async waitForIdle(): Promise<void> {
    if (!this.running && this.queue.length === 0) return;
    await new Promise<void>((resolve) => this.idleWaiters.push(resolve));
  }

  private async drain(): Promise<void> {
    if (this.running) return;
    this.running = true;
    while (this.queue.length > 0) {
      const syncRunId = this.queue.shift()!;
      try { await this.execute(syncRunId); } catch { /* execute persists a safe terminal state */ }
    }
    this.running = false;
    for (const resolve of this.idleWaiters.splice(0)) resolve();
  }

  private async execute(syncRunId: string): Promise<void> {
    // The queue retains the owned run envelope, avoiding an unscoped repository
    // lookup that could accidentally bypass user isolation.
    const queued = this.queuedRuns.get(syncRunId) ?? null;
    if (!queued) return;
    const connection = await this.repository.getConnection(queued.userId, queued.connectionId);
    if (!connection) {
      this.queuedRuns.delete(syncRunId);
      await this.repository.updateSyncRun(syncRunId, { status: "failed", stage: "done", finishedAt: new Date().toISOString(), error: { code: "CONNECTION_NOT_FOUND", message: "Connection was removed before synchronization started.", retryable: false } });
      return;
    }
    let current = await this.repository.updateSyncRun(syncRunId, { status: "running", stage: "fills", startedAt: new Date().toISOString() });
    let partial = false;
    try {
      const fromMs = Date.parse(current.window.from);
      const toMs = Date.parse(current.window.to);
      const fills = await this.fetchWindowed((from, to) => this.adapter.fetchFills({ walletAddress: connection.walletAddress, fromMs: from, toMs: to }), fromMs, toMs);
      for (const fill of fills.items) current = await this.addResult(current, await this.repository.recordFill(queued.userId, queued.connectionId, fill));
      if (fills.coverageLimited) current.warnings.push({ code: "HISTORY_LIMITED", message: "Fill history may be limited by the exchange response window." });
      current = await this.repository.updateSyncRun(syncRunId, { stage: "funding", progress: { completed: 1, total: 5 }, counts: current.counts, warnings: current.warnings });
      try {
        const funding = await this.fetchWindowed((from, to) => this.adapter.fetchFunding({ walletAddress: connection.walletAddress, fromMs: from, toMs: to }), fromMs, toMs);
        for (const item of funding.items) current = await this.addResult(current, await this.repository.recordFunding(queued.userId, queued.connectionId, item));
      } catch {
        partial = true;
        current.warnings.push({ code: "FUNDING_INCOMPLETE", message: "Funding could not be synchronized; net P&L may be incomplete." });
      }
      current = await this.repository.updateSyncRun(syncRunId, { stage: "positions", progress: { completed: 2, total: 5 }, counts: current.counts, warnings: current.warnings });
      const state = await this.adapter.fetchAccountState(connection.walletAddress);
      await this.repository.recordAccountState(queued.userId, queued.connectionId, state);
      current = await this.repository.updateSyncRun(syncRunId, { stage: "normalize", progress: { completed: 3, total: 5 }, counts: current.counts });
      current = await this.repository.updateSyncRun(syncRunId, { stage: "reconcile", progress: { completed: 4, total: 5 } });
      const finishedAt = new Date().toISOString();
      const coverageFrom = !connection.coverage.from || current.window.from < connection.coverage.from ? current.window.from : connection.coverage.from;
      await this.repository.updateConnection(queued.userId, queued.connectionId, { status: "active", coverage: { from: coverageFrom, to: current.window.to, limitedBySource: current.warnings.some((w) => w.code === "HISTORY_LIMITED") }, syncCursor: { fillsAfterMs: toMs, fundingAfterMs: toMs, latestSourceTimeMs: toMs }, lastSyncAt: finishedAt, ...(partial ? {} : { lastSuccessfulSyncAt: finishedAt }), lastError: null });
      await this.repository.updateSyncRun(syncRunId, { status: partial ? "partial" : "succeeded", stage: "done", progress: { completed: 5, total: 5 }, counts: current.counts, warnings: current.warnings, finishedAt });
      this.queuedRuns.delete(syncRunId);
    } catch (error) {
      const appError = error instanceof AppError ? error : new AppError(500, "INTERNAL_ERROR", "Synchronization failed.");
      const finishedAt = new Date().toISOString();
      await this.repository.updateConnection(queued.userId, queued.connectionId, { lastSyncAt: finishedAt, status: "error", lastError: { code: appError.code, message: appError.message, at: finishedAt } });
      await this.repository.updateSyncRun(syncRunId, { status: "failed", stage: "done", finishedAt, error: { code: appError.code, message: appError.message, retryable: appError.retryable } });
      this.queuedRuns.delete(syncRunId);
      throw error;
    }
  }

  private readonly queuedRuns = new Map<string, SyncRun>();
  private async addResult(current: SyncRun, result: { inserted: boolean; normalized: number }): Promise<SyncRun> {
    const counts = { ...current.counts, received: current.counts.received + 1, inserted: current.counts.inserted + Number(result.inserted), duplicates: current.counts.duplicates + Number(!result.inserted), normalized: current.counts.normalized + result.normalized };
    return { ...current, counts };
  }

  private async fetchWindowed<T>(fetchPage: (from: number, to: number) => Promise<{ items: T[]; coverageLimited: boolean }>, fromMs: number, toMs: number): Promise<{ items: T[]; coverageLimited: boolean }> {
    const items: T[] = []; let coverageLimited = false; const chunk = 7 * 86400000;
    for (let from = fromMs; from <= toMs; from += chunk) {
      const page = await fetchPage(from, Math.min(toMs, from + chunk - 1));
      items.push(...page.items); coverageLimited ||= page.coverageLimited;
    }
    return { items, coverageLimited };
  }
}
