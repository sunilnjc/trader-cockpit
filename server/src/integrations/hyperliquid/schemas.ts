import { z } from "zod";

const decimalString = z.union([z.string(), z.number()]).transform(String);

export const clearinghouseStateSchema = z
  .object({
    marginSummary: z.object({
      accountValue: decimalString,
      totalMarginUsed: decimalString.optional()
    }).passthrough(),
    withdrawable: decimalString.optional(),
    assetPositions: z.array(
      z.object({
        position: z.object({
          coin: z.string(),
          szi: decimalString,
          entryPx: decimalString.nullish(),
          positionValue: decimalString.nullish(),
          unrealizedPnl: decimalString.nullish(),
          liquidationPx: decimalString.nullish(),
          leverage: z.object({ value: decimalString.optional() }).passthrough().optional()
        }).passthrough()
      }).passthrough()
    )
  })
  .passthrough();

export const fillsSchema = z.array(
  z.object({
    coin: z.string(),
    px: decimalString,
    sz: decimalString,
    side: z.string(),
    time: z.number(),
    dir: z.string(),
    closedPnl: decimalString,
    hash: z.string(),
    oid: z.union([z.string(), z.number()]).optional(),
    crossed: z.boolean().optional(),
    fee: decimalString,
    feeToken: z.string().optional(),
    tid: z.union([z.string(), z.number()]).optional()
  }).passthrough()
);

export const fundingSchema = z.array(
  z.object({
    time: z.number(),
    hash: z.string().optional(),
    delta: z.object({
      coin: z.string(),
      usdc: decimalString,
      fundingRate: decimalString.optional(),
      szi: decimalString.optional()
    }).passthrough()
  }).passthrough()
);
