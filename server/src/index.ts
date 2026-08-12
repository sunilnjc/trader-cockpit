import { loadEnv } from "./config/env";
import { createApp } from "./app";
import { createTokenVerifier } from "./middleware/auth";
import { HyperliquidClient } from "./integrations/hyperliquid/client";
import { MemoryRepository } from "./repositories/memory-repository";
import { connectMongo, MongoRepository } from "./repositories/mongo-repository";

async function main(): Promise<void> {
  const env = loadEnv();
  const repository = env.MONGODB_URI ? new MongoRepository() : new MemoryRepository();
  if (env.MONGODB_URI) await connectMongo(env.MONGODB_URI);
  const tokenVerifier = await createTokenVerifier(env);
  const exchange = new HyperliquidClient(env);
  const { app, services } = createApp({ env, repository, tokenVerifier, exchange });
  await services.sync.reconcileStale();
  app.listen(env.PORT, () => {
    process.stdout.write(`Trader Risk Cockpit API listening on http://localhost:${env.PORT}/api/v1 (${env.MONGODB_URI ? "mongo" : "memory"} mode)\n`);
  });
}

void main().catch((error) => {
  process.stderr.write(`Startup failed: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
