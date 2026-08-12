import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";

export type ErrorCode =
  | "VALIDATION_FAILED"
  | "AUTH_REQUIRED"
  | "FORBIDDEN"
  | "CONNECTION_NOT_FOUND"
  | "SYNC_RUN_NOT_FOUND"
  | "TRADE_NOT_FOUND"
  | "CONNECTION_EXISTS"
  | "SYNC_IN_PROGRESS"
  | "EXCHANGE_IDENTITY_INVALID"
  | "RATE_LIMITED"
  | "UPSTREAM_INVALID_RESPONSE"
  | "UPSTREAM_UNAVAILABLE"
  | "UPSTREAM_RATE_LIMITED"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ErrorCode,
    message: string,
    public readonly retryable = false,
    public readonly details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function notFound(resource: "connection" | "sync" | "trade"): AppError {
  const map = {
    connection: ["CONNECTION_NOT_FOUND", "Connection not found."],
    sync: ["SYNC_RUN_NOT_FOUND", "Synchronization run not found."],
    trade: ["TRADE_NOT_FOUND", "Trade not found."]
  } as const;
  return new AppError(404, map[resource][0], map[resource][1]);
}

export function errorHandler(error: unknown, req: Request, res: Response, _next: NextFunction): void {
  let appError: AppError;
  if (error instanceof AppError) {
    appError = error;
  } else if (error instanceof ZodError) {
    appError = new AppError(400, "VALIDATION_FAILED", "Request validation failed.", false, {
      issues: error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message }))
    });
  } else if (error instanceof SyntaxError && "body" in error) {
    appError = new AppError(400, "VALIDATION_FAILED", "Request body is not valid JSON.");
  } else {
    req.log?.error({ err: error }, "unhandled request error");
    appError = new AppError(500, "INTERNAL_ERROR", "An unexpected error occurred.");
  }

  res.status(appError.status).json({
    error: {
      code: appError.code,
      message: appError.message,
      retryable: appError.retryable,
      ...(appError.details ? { details: appError.details } : {}),
      requestId: res.locals.requestId
    }
  });
}
