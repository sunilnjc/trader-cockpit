import { createHash, randomUUID } from "node:crypto";

export function id(prefix: string): string {
  return `${prefix}_${randomUUID().replaceAll("-", "")}`;
}

export function stableId(prefix: string, ...parts: Array<string | number>): string {
  return `${prefix}_${createHash("sha256").update(parts.join("|")).digest("hex").slice(0, 32)}`;
}

export function encodeCursor(value: Record<string, string>): string {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}

export function decodeCursor(value: string): Record<string, string> {
  try {
    const result = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    if (!result || typeof result !== "object" || Array.isArray(result)) throw new Error("invalid");
    return result as Record<string, string>;
  } catch {
    throw new (require("./errors").AppError)(400, "VALIDATION_FAILED", "Cursor is invalid.");
  }
}
