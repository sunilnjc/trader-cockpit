import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { loadEnv } from "../src/config/env";
import { DevelopmentTokenVerifier } from "../src/middleware/auth";
import { MemoryRepository } from "../src/repositories/memory-repository";
import { FixtureAdapter } from "./fixtures";

const wallet = "0x1111111111111111111111111111111111111111";

function setup(failFunding = false) {
  const env = loadEnv({ NODE_ENV: "test", DEV_AUTH_BYPASS: "true", DEV_USER_ID: "demo-user", LOG_LEVEL: "silent", PORT: "4000", WEB_ORIGIN: "http://localhost:3000", SYNC_MAX_HISTORY_DAYS: "90", HYPERLIQUID_LIVE_SYNC: "true" });
  const repository = new MemoryRepository();
  return createApp({ env, repository, exchange: new FixtureAdapter(failFunding), tokenVerifier: new DevelopmentTokenVerifier("demo-user") });
}

const auth = { Authorization: "Bearer demo" };

describe("Trader Cockpit API", () => {
  it("serves public health and protects application routes", async () => {
    const { app } = setup();
    expect((await request(app).get("/api/v1/health")).status).toBe(200);
    const response = await request(app).get("/api/v1/connections");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("AUTH_REQUIRED");
  });

  it("rejects invalid wallets and unknown mutation fields", async () => {
    const { app } = setup();
    const invalid = await request(app).post("/api/v1/connections/hyperliquid").set(auth).send({ walletAddress: "0x123" });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe("VALIDATION_FAILED");
    const unknown = await request(app).post("/api/v1/connections/hyperliquid").set(auth).send({ walletAddress: wallet, tradePermission: true });
    expect(unknown.status).toBe(400);
  });

  it("enforces ownership and prevents duplicate active connections", async () => {
    const { app } = setup();
    const created = await request(app).post("/api/v1/connections/hyperliquid").set(auth).send({ walletAddress: wallet });
    expect(created.status).toBe(201);
    expect((await request(app).post("/api/v1/connections/hyperliquid").set(auth).send({ walletAddress: wallet })).status).toBe(409);
    const otherUser = await request(app).get(`/api/v1/connections/${created.body.data.id}`).set({ Authorization: "Bearer dev:user-b" });
    expect(otherUser.status).toBe(404);
  });

  it("synchronizes idempotently and calculates the golden dashboard", async () => {
    const { app, services } = setup();
    const created = await request(app).post("/api/v1/connections/hyperliquid").set(auth).send({ walletAddress: wallet });
    const connectionId = created.body.data.id;
    const first = await request(app).post(`/api/v1/connections/${connectionId}/sync`).set(auth).set("Idempotency-Key", "golden-sync-001").send({ mode: "full" });
    expect(first.status).toBe(202);
    await services.sync.waitForIdle();
    const repeat = await request(app).post(`/api/v1/connections/${connectionId}/sync`).set(auth).set("Idempotency-Key", "golden-sync-001").send({ mode: "full" });
    expect(repeat.body.data.id).toBe(first.body.data.id);
    const run = await request(app).get(`/api/v1/sync-runs/${first.body.data.id}`).set(auth);
    expect(run.body.data.status).toBe("succeeded");
    expect(run.body.data.counts.inserted).toBe(4);
    const dashboard = await request(app).get("/api/v1/dashboard/summary").set(auth).query({ connectionId, period: "30d" });
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.data.metrics.grossRealizedPnl.value).toBe("60");
    expect(dashboard.body.data.metrics.fees.value).toBe("-8");
    expect(dashboard.body.data.metrics.funding.value).toBe("1.5");
    expect(dashboard.body.data.metrics.netRealizedPnl.value).toBe("53.5");
    expect(dashboard.body.data.metrics.winRatePercent.value).toBe("50");
    expect(dashboard.body.data.metrics.profitFactor).toBe("2.5");
  });

  it("returns partial when funding fails after fills", async () => {
    const { app, services } = setup(true);
    const created = await request(app).post("/api/v1/connections/hyperliquid").set(auth).send({ walletAddress: wallet });
    const started = await request(app).post(`/api/v1/connections/${created.body.data.id}/sync`).set(auth).send({});
    await services.sync.waitForIdle();
    const run = await request(app).get(`/api/v1/sync-runs/${started.body.data.id}`).set(auth);
    expect(run.body.data.status).toBe("partial");
    expect(run.body.data.warnings[0].code).toBe("FUNDING_INCOMPLETE");
  });

  it("paginates trades with opaque cursors and rejects limit overflow", async () => {
    const { app, services } = setup();
    const created = await request(app).post("/api/v1/connections/hyperliquid").set(auth).send({ walletAddress: wallet });
    await request(app).post(`/api/v1/connections/${created.body.data.id}/sync`).set(auth).send({}); await services.sync.waitForIdle();
    const page = await request(app).get("/api/v1/trades").set(auth).query({ connectionId: created.body.data.id, limit: 1 });
    expect(page.body.meta.hasMore).toBe(true); expect(page.body.meta.nextCursor).toBeTypeOf("string");
    const overflow = await request(app).get("/api/v1/trades").set(auth).query({ connectionId: created.body.data.id, limit: 101 });
    expect(overflow.status).toBe(400);
  });
});
