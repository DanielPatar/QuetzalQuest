import "server-only";
import { createHmac } from "node:crypto";
import type { VerifiedUser } from "@/lib/auth/verified-user";
import { withSystem, withUser, withMaintenance, type Db } from "@/lib/db/context";
import { ApiError } from "@/lib/http/errors";
import { env } from "@/lib/env";
import { adminDeleteUser, adminUserExists } from "@/lib/supabase/admin";
import { log } from "@/lib/log";

export const SEED_CATEGORIES = ["Harian", "Pekerjaan", "Kuliah/Sekolah", "Perjalanan", "Perasaan", "Opini", "Lainnya"];

export async function completeOnboarding(user: VerifiedUser, p: { displayName: string | null; level: string; timezone: string; dailyWords: number; aiConsent: boolean }) {
  await withUser(user, async (db) => {
    await db.query(
      `insert into profiles (id, display_name, self_reported_level, timezone, goals, ai_consent_at, onboarded_at)
       values ($1,$2,$3,$4,$5, case when $6 then now() end, now())
       on conflict (id) do update set display_name=excluded.display_name, self_reported_level=excluded.self_reported_level, timezone=excluded.timezone,
         goals=excluded.goals, ai_consent_at=coalesce(profiles.ai_consent_at, excluded.ai_consent_at), onboarded_at=coalesce(profiles.onboarded_at, now())`,
      [user.id, p.displayName, p.level, p.timezone, JSON.stringify({ daily_words: p.dailyWords, weekly_journals: 3, daily_reviews: 20 }), p.aiConsent]);
    for (const name of SEED_CATEGORIES) {
      await db.query("insert into journal_categories (name) values ($1) on conflict do nothing", [name]);
    }
  });
  await withSystem(user, (db, uid) => db.query("update journal_categories set is_seed = true where user_id=$1 and name = any($2)", [uid, SEED_CATEGORIES]));
}

export async function updateProfile(user: VerifiedUser, p: { displayName?: string | null; level?: string; timezone?: string; goals?: object; preferences?: object; aiConsent?: boolean }) {
  await withUser(user, (db) => db.query(
    `update profiles set display_name = case when $2::boolean then $3 else display_name end,
       self_reported_level = coalesce($4, self_reported_level), timezone = coalesce($5, timezone),
       goals = coalesce($6::jsonb, goals), preferences = coalesce(preferences || $7::jsonb, preferences),
       ai_consent_at = case when $8::boolean is null then ai_consent_at when $8 then coalesce(ai_consent_at, now()) else null end
     where id = $1`,
    [user.id, p.displayName !== undefined, p.displayName ?? null, p.level ?? null, p.timezone ?? null, p.goals ? JSON.stringify(p.goals) : null,
      p.preferences ? JSON.stringify(p.preferences) : null, p.aiConsent ?? null]));
}

/** Full JSON export (ACC-05), user context so RLS guarantees only own rows. */
export async function exportAll(user: VerifiedUser) {
  return withUser(user, async (db) => {
    const q = async (sql: string) => (await db.query(sql)).rows;
    return {
      format: "quetzalquest-export", version: 1, exported_at: new Date().toISOString(),
      profile: (await q("select display_name, self_reported_level, timezone, goals, preferences, ai_consent_at, onboarded_at, created_at from profiles"))[0] ?? null,
      categories: await q("select id, name, is_seed, created_at from journal_categories"),
      journals: await q("select id, title, id_text, en_text, status, archived_at, is_pinned, category_id, difficulty, written_at, updated_at, legacy_feedback_text from journals order by written_at"),
      evaluations: await q("select id, journal_id, revision, status, failure_code, result, model, prompt_version, created_at from journal_evaluations order by created_at"),
      self_corrections: await q("select sentence_id, attempt_no, attempt_text, verdict, reason, created_at from self_correction_attempts"),
      vocabulary: await q("select term, part_of_speech, definition_en, translation_id, synonyms, antonyms, examples, usage_note_id, context_sentence, tags, status, interval_days, due_at from vocabulary_items"),
      vocabulary_reviews: await q("select item_id, rating, reviewed_at, mode from vocabulary_reviews"),
      practice_attempts: await q("select session_id, skill_slug, answer, is_correct, credit, created_at from exercise_attempts"),
      tutor: await q("select c.id, c.title, coalesce(json_agg(json_build_object('role', m.role, 'content', m.content, 'at', m.created_at) order by m.created_at) filter (where m.id is not null), '[]') messages from tutor_conversations c left join tutor_messages m on m.conversation_id=c.id group by c.id"),
      activities: await q("select activity_type, local_date, xp, qualifies_streak, created_at from learning_activities order by created_at"),
    };
  });
}

const hash = (id: string) => createHmac("sha256", env().LOG_HASH_SALT).update(id).digest("hex");

/** Step 1 (DESIGN §9.7): lock the account and record the request in one transaction. */
export async function requestDeletion(user: VerifiedUser & { lastSignInAt: string | null }, confirmation: string) {
  if (confirmation !== "HAPUS") throw new ApiError("BAD_REQUEST", 400, { details: "confirmation" });
  if (!user.lastSignInAt || Date.now() - new Date(user.lastSignInAt).getTime() > 10 * 60_000) throw new ApiError("REAUTH_REQUIRED", 403);
  return withSystem(user, async (db, uid) => {
    await db.query("update profiles set deletion_requested_at = coalesce(deletion_requested_at, now()) where id=$1", [uid]);
    const open = await db.query<{ id: string }>("select id from account_deletion_requests where user_id=$1 and status not in ('completed') limit 1", [uid]);
    if (open.rows[0]) return open.rows[0].id;
    return (await db.query<{ id: string }>("insert into account_deletion_requests (user_id, status) values ($1,'requested') returning id", [uid])).rows[0].id;
  });
}

/** Counts remaining rows for a user in every table with a user_id column (catalog-driven, D-01). */
async function residualRows(db: Db, userId: string): Promise<number> {
  const tables = (await db.query<{ t: string }>(
    "select table_name t from information_schema.columns where table_schema='public' and column_name='user_id' and table_name <> 'account_deletion_requests'")).rows;
  let total = 0;
  for (const { t } of tables) {
    if (!/^[a-z_]+$/.test(t)) continue;
    total += (await db.query<{ n: number }>(`select count(*)::int n from public.${t} where user_id = $1`, [userId])).rows[0].n;
  }
  total += (await db.query<{ n: number }>("select count(*)::int n from public.profiles where id = $1", [userId])).rows[0].n;
  return total;
}

/** Steps 3–4: delete the auth user (cascade), verify, then hash the id. Safe to re-run (cron). */
export async function processDeletion(requestId: string, opts: { inlineRetries?: number; sleep?: (ms: number) => Promise<void> } = {}) {
  const sleep = opts.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const req = await withMaintenance(async (db) => (await db.query<{ id: string; user_id: string; status: string; attempts: number }>(
    "update account_deletion_requests set status = case when status='completed' then status else 'deleting' end, attempts = attempts + 1 where id=$1 returning id, user_id, status, attempts", [requestId])).rows[0]);
  if (!req || req.status === "completed") return "completed";
  let outcome: "deleted" | "absent" | "error" = "error";
  const delays = [1000, 3000, 9000].slice(0, opts.inlineRetries ?? 3);
  for (let i = 0; i <= delays.length; i++) {
    outcome = await adminDeleteUser(req.user_id);
    if (outcome !== "error") break;
    if (i < delays.length) await sleep(delays[i]);
  }
  if (outcome === "error") {
    await withMaintenance((db) => db.query(
      `update account_deletion_requests set status = case when attempts >= 7 then 'failed_permanent' else 'failed' end, last_error_code='AUTH_DELETE_FAILED',
         next_attempt_at = now() + make_interval(mins => least(1440, 5 * power(2, attempts)::int)) where id=$1`, [requestId]));
    log("error", "account_deletion_failed", { request: requestId });
    return "failed";
  }
  return withMaintenance(async (db) => {
    await db.query("update account_deletion_requests set status='verifying' where id=$1", [requestId]);
    let residual = await residualRows(db, req.user_id);
    if (residual > 0) {
      await db.query("delete from public.profiles where id=$1", [req.user_id]); // cascades every user table
      residual = await residualRows(db, req.user_id);
      log("error", "account_deletion_residual_rows", { request: requestId });
    }
    const exists = await adminUserExists(req.user_id);
    if (residual > 0 || exists !== false) {
      await db.query("update account_deletion_requests set status='failed', last_error_code=$2, next_attempt_at=now() + interval '1 hour' where id=$1",
        [requestId, residual > 0 ? "RESIDUAL_ROWS" : "AUTH_USER_PRESENT"]);
      return "failed";
    }
    await db.query("update account_deletion_requests set status='completed', completed_at=now(), user_id=$2, last_error_code=null where id=$1", [requestId, hash(req.user_id)]);
    return "completed";
  });
}

export async function deletionStatus(user: VerifiedUser) {
  return withSystem(user, async (db, uid) => (await db.query<{ id: string; status: string; requested_at: string }>(
    "select id, status, requested_at from account_deletion_requests where user_id=$1 order by requested_at desc limit 1", [uid])).rows[0] ?? null);
}

/** Cron reconciliation: pending/failed requests whose retry time has come. */
export async function reconcileDeletions(limit = 20) {
  const ids = await withMaintenance(async (db) => (await db.query<{ id: string }>(
    "select id from account_deletion_requests where status in ('requested','deleting','verifying','failed') and next_attempt_at <= now() order by requested_at limit $1", [limit])).rows);
  const results: Record<string, number> = {};
  for (const { id } of ids) {
    const r = await processDeletion(id, { inlineRetries: 0 });
    results[r] = (results[r] ?? 0) + 1;
  }
  return { processed: ids.length, results };
}
