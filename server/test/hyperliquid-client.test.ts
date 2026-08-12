import { describe, expect, it, vi } from "vitest";
import { HyperliquidClient } from "../src/integrations/hyperliquid/client";

const config = { HYPERLIQUID_INFO_URL: "https://example.test/info", SYNC_REQUEST_TIMEOUT_MS: 1000 };

describe("Hyperliquid client", () => {
  it("normalizes decimal values and fee signs", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify([{ coin: "BTC", px: "100", sz: "2", side: "A", time: 1000, dir: "Close Long", closedPnl: "10", hash: "0xabc", fee: "0.25", tid: 1 }]), { status: 200 }));
    const page = await new HyperliquidClient(config, fetcher as typeof fetch).fetchFills({ walletAddress: "0x1111111111111111111111111111111111111111", fromMs: 0, toMs: 2000 });
    expect(page.items[0]).toMatchObject({ notional: "200", closedPnl: "10", fee: "-0.25", side: "long" });
  });

  it("rejects missing financial fields rather than defaulting to zero", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify([{ coin: "BTC", px: "100" }]), { status: 200 }));
    await expect(new HyperliquidClient(config, fetcher as typeof fetch).fetchFills({ walletAddress: "0x1111111111111111111111111111111111111111", fromMs: 0, toMs: 2000 })).rejects.toMatchObject({ code: "UPSTREAM_INVALID_RESPONSE" });
  });
});
