import type { NextFunction, Request, Response } from "express";
import type { AppEnv } from "../config/env";
import { AppError } from "../shared/errors";

export interface TokenVerifier {
  verify(token: string): Promise<{ userId: string; email?: string }>;
}

export class DevelopmentTokenVerifier implements TokenVerifier {
  constructor(private readonly defaultUserId: string) {}

  async verify(token: string): Promise<{ userId: string }> {
    // `Bearer demo` uses the configured user. `Bearer dev:<uid>` makes auth
    // isolation easy to exercise locally without Firebase credentials.
    return { userId: token.startsWith("dev:") ? token.slice(4) : this.defaultUserId };
  }
}

export class FirebaseTokenVerifier implements TokenVerifier {
  private constructor(private readonly auth: import("firebase-admin/auth").Auth) {}

  static async create(projectId: string): Promise<FirebaseTokenVerifier> {
    const { applicationDefault, getApps, initializeApp } = await import("firebase-admin/app");
    const { getAuth } = await import("firebase-admin/auth");
    const app = getApps()[0] ?? initializeApp({ credential: applicationDefault(), projectId });
    return new FirebaseTokenVerifier(getAuth(app));
  }

  async verify(token: string): Promise<{ userId: string; email?: string }> {
    const decoded = await this.auth.verifyIdToken(token, true);
    return { userId: decoded.uid, ...(decoded.email ? { email: decoded.email } : {}) };
  }
}

export async function createTokenVerifier(env: AppEnv): Promise<TokenVerifier> {
  return env.DEV_AUTH_BYPASS
    ? new DevelopmentTokenVerifier(env.DEV_USER_ID)
    : FirebaseTokenVerifier.create(env.FIREBASE_PROJECT_ID!);
}

export function requireAuth(verifier: TokenVerifier) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const authorization = req.header("authorization");
      if (!authorization?.startsWith("Bearer ")) {
        throw new AppError(401, "AUTH_REQUIRED", "A valid bearer token is required.");
      }
      const token = authorization.slice(7).trim();
      if (!token) throw new AppError(401, "AUTH_REQUIRED", "A valid bearer token is required.");
      try {
        req.auth = await verifier.verify(token);
      } catch {
        throw new AppError(401, "AUTH_REQUIRED", "The bearer token is invalid or expired.");
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}
