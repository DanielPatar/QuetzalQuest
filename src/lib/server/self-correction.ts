import "server-only";
import type { VerifiedUser } from "@/lib/auth/verified-user";
import type { Profile } from "@/lib/auth/session";
import { withSystem, type Db } from "@/lib/db/context";
import { ApiError, notFound } from "@/lib/http/errors";
import { env } from "@/lib/env";
import { generateJson } from "@/lib/ai/client";
import { SelfCheckSchema } from "@/lib/ai/schemas/tasks";
import { SELF_CHECK_SYSTEM } from "@/lib/ai/prompts/tasks.v1";
import { normalizeAnswer } from "@/lib/text/diff";
import { XP } from "@/lib/learning/xp";
import { consumeRateLimit, assertBudget, recordAiUsage } from "./limits";
import { recordActivity } from "./activities";

type Ctx = { sentence_id: string; journal_id: string; original: string; corrected: string; status: string; id_segment: string | null; eval_status: string; attempts: number; fixed: boolean; revealed: boolean };

async function load(db: Db, uid: string, sentenceId: string): Promise<Ctx> {
  const r = await db.query<Ctx>(
    `select s.id sentence_id, e.journal_id, s.original, s.corrected, s.status, s.id_segment, e.status eval_status,
        (select count(*)::int from self_correction_attempts a where a.sentence_id=s.id and a.user_id=$2) attempts,
        exists (select 1 from self_correction_attempts a where a.sentence_id=s.id and a.user_id=$2 and a.verdict='fixed') fixed,
        exists (select 1 from sentence_reveals r where r.sentence_id=s.id and r.user_id=$2) revealed
     from evaluation_sentences s join journal_evaluations e on e.id=s.evaluation_id and e.user_id=$2
     where s.id=$1 and s.user_id=$2`, [sentenceId, uid]);
  if (!r.rows[0]) throw notFound();
  return r.rows[0];
}

/** One self-correction attempt (EVAL-11). Max 3, locked once fixed. Effort XP regardless of verdict. */
export async function submitAttempt(user: VerifiedUser, profile: Profile, sentenceId: string, attemptText: string) {
  if (!profile.ai_consent_at) throw new ApiError("AI_CONSENT_REQUIRED", 403);
  const text = attemptText.trim();
  if (!text || text.length > 600) throw new ApiError("BAD_REQUEST", 400);
  const ctx = await withSystem(user, async (db, uid) => {
    const c = await load(db, uid, sentenceId);
    if (c.eval_status !== "succeeded" || c.status === "correct") throw new ApiError("BAD_REQUEST", 400, { details: "not_correctable" });
    if (c.attempts >= 3 || c.fixed) throw new ApiError("LIMIT_REACHED", 422);
    return c;
  });
  let verdict: "fixed" | "partially_fixed" | "not_fixed";
  let reason: string;
  if (normalizeAnswer(text) === normalizeAnswer(ctx.corrected)) {
    verdict = "fixed"; reason = "Perbaikanmu sudah sesuai dengan koreksi.";
  } else if (normalizeAnswer(text) === normalizeAnswer(ctx.original)) {
    verdict = "not_fixed"; reason = "Kalimatnya masih sama dengan versi awal.";
  } else {
    const issues = await withSystem(user, async (db, uid) => (await db.query(
      "select kind, category, original_span, explanation from evaluation_issues where sentence_id=$1 and user_id=$2 and kind <> 'naturalness'", [sentenceId, uid])).rows);
    await withSystem(user, async (db, uid) => { await consumeRateLimit(db, uid, "selfcheck", profile.timezone); await assertBudget(db); });
    const ai = await generateJson({
      model: env().GEMINI_MODEL_LITE, system: SELF_CHECK_SYSTEM, schema: SelfCheckSchema, timeoutMs: 20_000,
      input: { original: ctx.original, indonesian: ctx.id_segment, issues, attempt: text },
      check: (v) => (v.reason_id.length > 0 && !/<[a-z]/i.test(v.reason_id) ? null : "reason"),
    });
    await withSystem(user, (db, uid) => recordAiUsage(db, uid, "selfcheck", ai.usage, ai.ok ? "ok" : ai.code));
    if (!ai.ok) throw new ApiError(ai.code === "AI_UNAVAILABLE" ? "AI_UNAVAILABLE" : "AI_FAILED", 502, { failure: ai.code });
    verdict = ai.data.verdict; reason = ai.data.reason_id;
  }
  return withSystem(user, async (db, uid) => {
    const c = await load(db, uid, sentenceId); // re-check under the write transaction
    if (c.attempts >= 3 || c.fixed) throw new ApiError("LIMIT_REACHED", 422);
    const a = await db.query<{ id: string; attempt_no: number }>(
      `insert into self_correction_attempts (user_id, sentence_id, attempt_no, attempt_text, verdict, reason, revealed_before)
       values ($1,$2,$3,$4,$5,$6,$7) returning id, attempt_no`, [uid, sentenceId, c.attempts + 1, text, verdict, reason, c.revealed]);
    const prior = await db.query<{ n: number }>(
      "select count(*)::int n from learning_activities where user_id=$1 and activity_type='self_correction_attempt' and meta->>'journal_id'=$2", [uid, c.journal_id]);
    const xp = prior.rows[0].n < XP.self_correction_cap_per_journal / XP.self_correction_attempt ? XP.self_correction_attempt : 0;
    await recordActivity(db, uid, profile.timezone, { type: "self_correction_attempt", sourceKey: `scattempt:${a.rows[0].id}`, sourceId: a.rows[0].id, xp, qualifiesStreak: false, meta: { journal_id: c.journal_id, verdict } });
    const locked = verdict === "fixed" || a.rows[0].attempt_no >= 3;
    return { attempt_no: a.rows[0].attempt_no, verdict, reason, locked };
  });
}

export async function revealSentence(user: VerifiedUser, sentenceId: string) {
  await withSystem(user, async (db, uid) => {
    await load(db, uid, sentenceId);
    await db.query("insert into sentence_reveals (user_id, sentence_id) values ($1,$2) on conflict do nothing", [uid, sentenceId]);
  });
}
