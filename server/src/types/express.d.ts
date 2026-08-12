import type { Logger } from "pino";

declare global {
  namespace Express {
    interface Request {
      log?: Logger;
      auth?: { userId: string; email?: string };
    }
  }
}

export {};
