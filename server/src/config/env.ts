import "dotenv/config";
import { z } from "zod";

const booleanString = z
  .enum(["true", "false"])
  .transform((value) => value === "true");

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    WEB_ORIGIN: z.string().url().default("http://localhost:3000"),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
    DEV_AUTH_BYPASS: booleanString.default("true"),
    DEV_USER_ID: z.string().min(1).default("demo-user"),
    MONGODB_URI: z.string().optional().transform((value) => value || undefined),
    FIREBASE_PROJECT_ID: z.string().optional().transform((value) => value || undefined),
    HYPERLIQUID_INFO_URL: z.string().url().default("https://api.hyperliquid.xyz/info"),
    SYNC_MAX_HISTORY_DAYS: z.coerce.number().int().min(1).max(365).default(90),
    SYNC_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(500).max(60000).default(10000),
    SYNC_QUEUE_CONCURRENCY: z.coerce.number().int().min(1).max(4).default(1),
    HYPERLIQUID_LIVE_SYNC: booleanString.default("true")
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === "production" && env.DEV_AUTH_BYPASS) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["DEV_AUTH_BYPASS"], message: "must be false in production" });
    }
    if (env.NODE_ENV === "production" && !env.MONGODB_URI) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["MONGODB_URI"], message: "is required in production" });
    }
    if (env.NODE_ENV === "production" && !env.FIREBASE_PROJECT_ID) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["FIREBASE_PROJECT_ID"], message: "is required in production" });
    }
  });

export type AppEnv = z.infer<typeof schema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const result = schema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
    throw new Error(`Invalid environment: ${details}`);
  }
  return result.data;
}
