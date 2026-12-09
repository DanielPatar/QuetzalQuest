import "server-only";
import type { Db } from "@/lib/db/context";
import { capXp } from "@/lib/learning/xp";
import { localDate } from "@/lib/learning/dates";

export type ActivityType = "journal_evaluated" | "self_correction_attempt" | "exercise_answered" | "practice_session_completed"
  | "vocab_review" | "vocab_session_completed" | "speaking_session_completed" | "listening_session_completed" | "mission_bonus" | "achievement_bonus";

/**
 * Append to the learning ledger (DESIGN §8.3). Idempotent on (user, type, source_key). Applies the
 * daily XP cap. local_date uses the learner's timezone at write time. System context only.
 */
export async function recordActivity(db: Db, userId: string, timeZone: string, a: {
  type: ActivityType; sourceKey: string; sourceId?: string | null; xp: number; qualifiesStreak: boolean; activeSeconds?: number; meta?: Record<string, unknown>; now?: Date;
}): Promise<{ inserted: boolean; xp: number }> {
  const day = localDate(a.now ?? new Date(), timeZone);
  // serialise concurrent awards for this user so the daily cap can't be exceeded
  await db.query("select pg_advisory_xact_lock(hashtextextended($1, 42))", [userId]);
  const today = await db.query<{ xp: number }>("select coalesce(sum(xp),0)::int xp from learning_activities where user_id=$1 and local_date=$2", [userId, day]);
  const xp = capXp(a.xp, today.rows[0].xp);
  const r = await db.query(
    `insert into learning_activities (user_id, activity_type, source_key, source_id, local_date, qualifies_streak, xp, active_seconds, meta)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9) on conflict (user_id, activity_type, source_key) do nothing returning id`,
    [userId, a.type, a.sourceKey, a.sourceId ?? null, day, a.qualifiesStreak, xp, Math.min(14400, Math.max(0, Math.round(a.activeSeconds ?? 0))), a.meta ?? {}]);
  return { inserted: (r.rowCount ?? 0) > 0, xp: (r.rowCount ?? 0) > 0 ? xp : 0 };
}
