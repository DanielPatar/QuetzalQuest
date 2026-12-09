import "server-only";
import type { Db } from "@/lib/db/context";
import { env } from "@/lib/env";
import { localDate, nextLocalMidnight } from "@/lib/learning/dates";
import { ApiError } from "@/lib/http/errors";

export type Bucket = "evaluate" | "hints" | "selfcheck" | "vocab_enrich" | "practice_generate" | "practice_grade_ai" | "tutor" | "speaking_turn" | "import";
const DEFAULTS: Record<Bucket, { perMinute: number; perDay: number }> = {
  evaluate: { perMinute: 6, perDay: 30 },
  hints: { perMinute: 20, perDay: 60 },
  selfcheck: { perMinute: 20, perDay: 150 },
  vocab_enrich: { perMinute: 20, perDay: 100 },
  practice_generate: { perMinute: 5, perDay: 20 },
  practice_grade_ai: { perMinute: 30, perDay: 200 },
  tutor: { perMinute: 10, perDay: 100 },
  speaking_turn: { perMinute: 20, perDay: 120 },
  import: { perMinute: 10, perDay: 1000 },
};

export function limitsFor(bucket: Bucket): { perMinute: number; perDay: number } {
  const raw = env().RATE_LIMITS;
  if (raw) {
    try {
      const o = JSON.parse(raw)[bucket];
      if (o && Number.isInteger(o.perMinute) && Number.isInteger(o.perDay)) return o;
    } catch { /* invalid override ignored; defaults apply */ }
  }
  return DEFAULTS[bucket];
}

/**
 * Atomic per-user limits (DESIGN §9.4). Minute windows are fixed 60 s windows; day windows reset at
 * the learner's local midnight. Throws 429 with retry_at. System context, user_id always bound.
 */
export async function consumeRateLimit(db: Db, userId: string, bucket: Bucket, timeZone: string, now = new Date()) {
  const l = limitsFor(bucket);
  const minuteStart = new Date(Math.floor(now.getTime() / 60_000) * 60_000);
  const dayKey = new Date(`${localDate(now, timeZone)}T00:00:00Z`);
  const take = async (key: string, start: Date, limit: number) => {
    const r = await db.query(
      `insert into rate_limit_counters (user_id, bucket, window_start, count) values ($1, $2, $3, 1)
       on conflict (user_id, bucket, window_start) do update set count = rate_limit_counters.count + 1
       where rate_limit_counters.count < $4 and rate_limit_counters.user_id = $1
       returning count`, [userId, key, start, limit]);
    return (r.rowCount ?? 0) > 0;
  };
  if (!(await take(`${bucket}:m`, minuteStart, l.perMinute)))
    throw new ApiError("RATE_LIMITED", 429, { retry_at: new Date(minuteStart.getTime() + 60_000).toISOString(), window: "minute" });
  if (!(await take(`${bucket}:d`, dayKey, l.perDay)))
    throw new ApiError("RATE_LIMITED", 429, { retry_at: nextLocalMidnight(now, timeZone).toISOString(), window: "day" });
}

/** Global AI budget in UTC days (DESIGN §9.4). Aggregate-only query: returns no user data. */
export async function assertBudget(db: Db) {
  const r = await db.query<{ spent: string }>(
    "select coalesce(sum(est_cost_usd), 0)::text as spent from ai_usage where created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc' /* aggregate-only */");
  if (Number(r.rows[0].spent) >= env().AI_DAILY_BUDGET_USD) throw new ApiError("BUDGET", 429);
}

export async function recordAiUsage(db: Db, userId: string, route: string, u: { model: string; inputTokens: number; outputTokens: number; thinkingTokens: number | null; latencyMs: number; costUsd: number }, outcome: string) {
  await db.query(
    `insert into ai_usage (user_id, route, model, input_tokens, output_tokens, thinking_tokens, latency_ms, outcome, est_cost_usd)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [userId, route, u.model, u.inputTokens, u.outputTokens, u.thinkingTokens, u.latencyMs, outcome, u.costUsd.toFixed(6)]);
}
