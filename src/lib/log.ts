import "server-only";
import { createHmac } from "node:crypto";

/** Structured logs without content (DESIGN §9.6). Never pass journal text, prompts, transcripts or secrets. */
export function log(level: "info" | "warn" | "error", msg: string, fields: Record<string, string | number | boolean | null> = {}) {
  const line = JSON.stringify({ ts: new Date().toISOString(), level, msg, ...fields });
  if (level === "error") console.error(line); else console.log(line);
}

export function userHash(userId: string): string {
  const salt = process.env.LOG_HASH_SALT ?? "";
  return createHmac("sha256", salt).update(userId).digest("hex").slice(0, 16);
}
