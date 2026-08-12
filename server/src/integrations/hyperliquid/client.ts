import Decimal from "decimal.js";
import { z } from "zod";
import type { AppEnv } from "../../config/env";
import type { SourceAccountState, SourceFill, SourceFunding } from "../../domain/types";
import { AppError } from "../../shared/errors";
import { stableId } from "../../shared/ids";
import type { ConnectionPreview, ExchangeAdapter, HistoryWindow, SourcePage } from "../exchange-adapter";
import { clearinghouseStateSchema, fillsSchema, fundingSchema } from "./schemas";

const MAX_PAGE = 2000;

export class HyperliquidClient implements ExchangeAdapter {
  constructor(
    private readonly options: Pick<AppEnv, "HYPERLIQUID_INFO_URL" | "SYNC_REQUEST_TIMEOUT_MS">,
    private readonly fetcher: typeof fetch = fetch
  ) {}

  async preview(walletAddress: string): Promise<ConnectionPreview> {
    const [state, fills] = await Promise.all([
      this.fetchAccountState(walletAddress),
      this.fetchFills({ walletAddress, fromMs: Date.now() - 90 * 86400000, toMs: Date.now() })
    ]);
    return {
      walletAddress: walletAddress.toLowerCase(),
      accountValue: state.accountValue,
      openPositionCount: state.positions.length,
      mostRecentActivityAt: fills.items[0]?.sourceTime ?? null
    };
  }

  async fetchAccountState(walletAddress: string): Promise<SourceAccountState> {
    const raw = await this.request({ type: "clearinghouseState", user: walletAddress });
    const result = this.parse(clearinghouseStateSchema, raw);
    const positions = result.assetPositions
      .filter(({ position }) => !new Decimal(position.szi).isZero())
      .map(({ position }) => ({
        symbol: position.coin,
        side: new Decimal(position.szi).isNegative() ? "short" as const : "long" as const,
        size: new Decimal(position.szi).abs().toString(),
        entryPrice: position.entryPx == null ? null : String(position.entryPx),
        markPrice: null,
        notional: position.positionValue == null ? null : String(position.positionValue),
        leverage: position.leverage?.value == null ? null : String(position.leverage.value),
        liquidationPrice: position.liquidationPx == null ? null : String(position.liquidationPx),
        unrealizedPnl: position.unrealizedPnl == null ? null : String(position.unrealizedPnl)
      }));
    return {
      exchange: "hyperliquid",
      capturedAt: new Date().toISOString(),
      accountValue: String(result.marginSummary.accountValue),
      marginUsed: result.marginSummary.totalMarginUsed == null ? null : String(result.marginSummary.totalMarginUsed),
      withdrawable: result.withdrawable == null ? null : String(result.withdrawable),
      positions,
      raw: raw as Record<string, unknown>
    };
  }

  async fetchFills(input: HistoryWindow): Promise<SourcePage<SourceFill>> {
    const raw = await this.request({
      type: "userFillsByTime",
      user: input.walletAddress,
      startTime: input.fromMs,
      endTime: input.toMs,
      aggregateByTime: false
    });
    const result = this.parse(fillsSchema, raw);
    return {
      coverageLimited: result.length >= MAX_PAGE,
      items: result.map((fill) => {
        const quantity = new Decimal(fill.sz);
        const price = new Decimal(fill.px);
        const native = fill.tid ?? `${fill.hash}:${fill.oid ?? ""}:${fill.time}`;
        return {
          exchange: "hyperliquid",
          sourceEventId: stableId("hlf", input.walletAddress.toLowerCase(), native, fill.coin, fill.dir),
          sourceTime: new Date(fill.time).toISOString(),
          symbol: fill.coin,
          direction: fill.dir,
          side: inferSide(fill.dir, fill.side),
          quantity: quantity.abs().toString(),
          price: price.toString(),
          notional: quantity.abs().mul(price).toString(),
          closedPnl: new Decimal(fill.closedPnl).toString(),
          fee: new Decimal(fill.fee).abs().negated().toString(),
          feeCurrency: fill.feeToken ?? "USDC",
          isMaker: fill.crossed === undefined ? null : !fill.crossed,
          nativeOrderId: fill.oid === undefined ? null : String(fill.oid),
          raw: fill
        };
      })
    };
  }

  async fetchFunding(input: HistoryWindow): Promise<SourcePage<SourceFunding>> {
    const raw = await this.request({
      type: "userFunding",
      user: input.walletAddress,
      startTime: input.fromMs,
      endTime: input.toMs
    });
    const result = this.parse(fundingSchema, raw);
    return {
      coverageLimited: false,
      items: result.map((funding) => ({
        exchange: "hyperliquid",
        sourceEventId: stableId("hlfund", input.walletAddress.toLowerCase(), funding.hash ?? "", funding.time, funding.delta.coin, funding.delta.usdc, funding.delta.szi ?? "", funding.delta.fundingRate ?? ""),
        sourceTime: new Date(funding.time).toISOString(),
        symbol: funding.delta.coin,
        amount: new Decimal(funding.delta.usdc).toString(),
        rate: funding.delta.fundingRate == null ? null : String(funding.delta.fundingRate),
        notional: funding.delta.szi == null ? null : String(funding.delta.szi),
        currency: "USDC",
        raw: funding
      }))
    };
  }

  private parse<T>(schema: z.ZodType<T>, value: unknown): T {
    const result = schema.safeParse(value);
    if (!result.success) {
      throw new AppError(502, "UPSTREAM_INVALID_RESPONSE", "Hyperliquid returned an unexpected response.", true);
    }
    return result.data;
  }

  private async request(body: Record<string, unknown>): Promise<unknown> {
    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.options.SYNC_REQUEST_TIMEOUT_MS);
      try {
        const response = await this.fetcher(this.options.HYPERLIQUID_INFO_URL, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
          signal: controller.signal
        });
        if (response.ok) return await response.json();
        if (response.status === 429) {
          lastError = new AppError(503, "UPSTREAM_RATE_LIMITED", "Hyperliquid is temporarily rate limiting requests.", true);
        } else if (response.status >= 500 || response.status === 408) {
          lastError = new AppError(503, "UPSTREAM_UNAVAILABLE", "Hyperliquid is temporarily unavailable.", true);
        } else {
          throw new AppError(422, "EXCHANGE_IDENTITY_INVALID", "The wallet could not be queried on Hyperliquid.");
        }
      } catch (error) {
        if (error instanceof AppError && !error.retryable) throw error;
        lastError = error instanceof AppError
          ? error
          : new AppError(503, "UPSTREAM_UNAVAILABLE", "Hyperliquid could not be reached.", true);
      } finally {
        clearTimeout(timeout);
      }
      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, [500, 1500][attempt] + Math.random() * 100));
    }
    throw lastError;
  }
}

function inferSide(direction: string, side: string): "long" | "short" {
  const value = direction.toLowerCase();
  if (value.includes("long")) return "long";
  if (value.includes("short")) return "short";
  return side.toUpperCase() === "B" ? "long" : "short";
}
