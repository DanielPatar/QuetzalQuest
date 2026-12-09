import "server-only";
import type { VerifiedUser } from "@/lib/auth/verified-user";
import type { Profile } from "@/lib/auth/session";
import { withSystem, withUser, type Db } from "@/lib/db/context";
import { ApiError, notFound } from "@/lib/http/errors";
import { env } from "@/lib/env";
import { generateJson } from "@/lib/ai/client";
import { ExerciseBatchSchema, GradeSchema } from "@/lib/ai/schemas/tasks";
import { EXERCISE_SYSTEM, GRADE_SYSTEM, TASK_PROMPT_VERSION } from "@/lib/ai/prompts/tasks.v1";
import { checkExercise, splitExercise } from "@/lib/ai/validate-exercise";
import { normalizeAnswer } from "@/lib/text/diff";
import { XP } from "@/lib/learning/xp";
import { consumeRateLimit, assertBudget, recordAiUsage } from "./limits";
import { recordActivity } from "./activities";
import { loadSkills } from "./skills";

const SESSION_SIZE = 10;
const TYPES_BY_SKILL_CATEGORY: Record<string, string[]> = {
  tense: ["fill_blank", "verb_conjugation", "multiple_choice", "error_identification", "contextual_grammar", "sentence_correction"],
  verb_form: ["verb_conjugation", "fill_blank", "multiple_choice", "sentence_correction"],
  word_order: ["word_arrangement", "sentence_correction", "multiple_choice"],
  default: ["fill_blank", "multiple_choice", "sentence_correction", "error_identification", "translation_challenge"],
};

type PlanEntry = { skill: string; reason: "recurring" | "weakest" | "chosen" | "level" | "retest" | "adjacent" };

/** Skill ranking for adaptive selection (DESIGN §8.6). User context reads only. */
async function rankSkills(db: Db, uid: string): Promise<{ recurring: string[]; weakest: string[] }> {
  const rec = await db.query<{ skill_slug: string }>(
    `select skill_slug from error_records where user_id=$1 and occurred_at > now() - interval '30 days' and kind <> 'naturalness'
     group by skill_slug having count(*) >= 3 and count(distinct coalesce(journal_id, source_id)) >= 2 order by count(*) desc limit 3`, [uid]);
  const weak = await db.query<{ skill_slug: string }>(
    `with j as (select skill_slug, count(*) errs from error_records where user_id=$1 and occurred_at > now() - interval '60 days' group by skill_slug),
          x as (select skill_slug, count(*) n, sum(case when is_correct then 0 else 1 end) wrong from exercise_attempts where user_id=$1 group by skill_slug)
     select coalesce(j.skill_slug, x.skill_slug) skill_slug from j full join x on x.skill_slug = j.skill_slug
     where coalesce(x.n,0) + coalesce(j.errs,0) >= 10 order by (coalesce(j.errs,0) + coalesce(x.wrong,0))::numeric / (coalesce(x.n,0) + coalesce(j.errs,0)) desc limit 3`, [uid]);
  return { recurring: rec.rows.map((r) => r.skill_slug), weakest: weak.rows.map((r) => r.skill_slug) };
}

async function cachedItems(db: Db, uid: string, skill: string, level: string, n: number, exclude: string[]) {
  return (await db.query<{ id: string }>(
    `select e.id from exercises e where e.skill_slug=$2 and e.level=$3 and (e.user_id is null or e.user_id=$1) and not (e.id = any($4::uuid[]))
       and not exists (select 1 from exercise_attempts a where a.user_id=$1 and a.exercise_id=e.id and a.is_correct and a.created_at > now() - interval '3 days')
     order by random() limit $5`, [uid, skill, level, exclude, n])).rows.map((r) => r.id);
}

/** Generates shared items from skill + level only. This builder has no user-text parameter by design (§6.3.5). */
async function generateShared(user: VerifiedUser, skillSlug: string, skillName: string, category: string, level: string, n: number): Promise<number> {
  const types = TYPES_BY_SKILL_CATEGORY[category] ?? TYPES_BY_SKILL_CATEGORY.default;
  const model = env().GEMINI_MODEL_LITE;
  const ai = await generateJson({ model, system: EXERCISE_SYSTEM, schema: ExerciseBatchSchema, timeoutMs: 30_000,
    input: { skill: skillSlug, skill_name: skillName, level, count: n, types } });
  return withSystem(user, async (db, uid) => {
    await recordAiUsage(db, uid, "practice_generate", ai.usage, ai.ok ? "ok" : ai.code);
    if (!ai.ok) return 0;
    let stored = 0;
    for (const raw of ai.data.items) {
      const c = checkExercise(raw);
      if (!c.ok) continue;
      const { prompt, answerKey } = splitExercise(c.item);
      await db.query(
        `insert into exercises (user_id, skill_slug, type, level, origin, prompt, answer_key, model, prompt_version)
         values (null,$1,$2,$3,'generated',$4,$5,$6,$7)`, [skillSlug, c.item.type, level, JSON.stringify(prompt), JSON.stringify(answerKey), model, TASK_PROMPT_VERSION]);
      stored++;
    }
    return stored;
  });
}

export type SessionItem = { id: string; skill_slug: string; skill_name: string; type: string; prompt: Record<string, unknown> };

/** Builds a 10-item session (PRAC-02). Only the prompt DTO is returned; answer keys stay server-side. */
export async function createSession(user: VerifiedUser, profile: Profile, chosenSkill?: string) {
  if (!profile.ai_consent_at) throw new ApiError("AI_CONSENT_REQUIRED", 403);
  const level = profile.self_reported_level;
  const { plan, skills } = await withSystem(user, async (db, uid) => {
    const all = await loadSkills(db);
    if (chosenSkill && !all.slugs.has(chosenSkill)) throw new ApiError("BAD_REQUEST", 400, { details: "skill" });
    const ranked = await rankSkills(db, uid);
    const plan: PlanEntry[] = [];
    if (chosenSkill) plan.push({ skill: chosenSkill, reason: "chosen" });
    for (const s of ranked.recurring) if (!plan.some((p) => p.skill === s)) plan.push({ skill: s, reason: "recurring" });
    for (const s of ranked.weakest) if (!plan.some((p) => p.skill === s)) plan.push({ skill: s, reason: "weakest" });
    if (!plan.length) {
      const lv = ["A1", "A2", "B1", "B2", "C1", "C2"].indexOf(level);
      const pool = all.rows.filter((r) => ["A1", "A2", "B1", "B2", "C1", "C2"].indexOf(r.level_min) <= lv && r.category !== "naturalness" && r.category !== "context");
      const pick = pool.sort(() => Math.random() - 0.5).slice(0, 3);
      for (const p of pick) plan.push({ skill: p.slug, reason: "level" });
    }
    return { plan: plan.slice(0, 3), skills: all.rows };
  });
  const quota = [6, 2, 2];
  const items: Array<{ id: string; reason: PlanEntry["reason"]; skill: string }> = [];
  for (let i = 0; i < plan.length && items.length < SESSION_SIZE; i++) {
    const want = i === 0 && plan.length === 1 ? SESSION_SIZE : quota[i] ?? 2;
    let got = await withSystem(user, (db, uid) => cachedItems(db, uid, plan[i].skill, level, want, items.map((x) => x.id)));
    if (got.length < want) {
      await withSystem(user, async (db, uid) => { await consumeRateLimit(db, uid, "practice_generate", profile.timezone); await assertBudget(db); });
      const sk = skills.find((s) => s.slug === plan[i].skill)!;
      await generateShared(user, sk.slug, sk.name_en, sk.category, level, Math.min(8, want - got.length + 2));
      got = await withSystem(user, (db, uid) => cachedItems(db, uid, plan[i].skill, level, want, items.map((x) => x.id)));
    }
    for (const id of got) items.push({ id, reason: plan[i].reason, skill: plan[i].skill });
  }
  // re-test previously missed items (≥ 1 day ago)
  const retest = await withSystem(user, async (db, uid) => (await db.query<{ exercise_id: string; skill_slug: string }>(
    `select distinct on (a.exercise_id) a.exercise_id, a.skill_slug from exercise_attempts a where a.user_id=$1 and not a.is_correct and a.created_at < now() - interval '1 day'
       and not exists (select 1 from exercise_attempts b where b.user_id=$1 and b.exercise_id=a.exercise_id and b.is_correct) and not (a.exercise_id = any($2::uuid[])) limit 2`,
    [uid, items.map((x) => x.id)])).rows);
  for (const r of retest) if (items.length < SESSION_SIZE + 2) items.push({ id: r.exercise_id, reason: "retest", skill: r.skill_slug });
  if (items.length === 0) throw new ApiError("AI_FAILED", 502, { failure: "NO_ITEMS" });
  const session = await withSystem(user, async (db, uid) => (await db.query<{ id: string }>(
    "insert into practice_sessions (user_id, skill_plan, item_ids) values ($1,$2,$3) returning id",
    [uid, JSON.stringify(items.map((x) => ({ exercise_id: x.id, skill: x.skill, reason: x.reason }))), items.map((x) => x.id)])).rows[0]);
  return { sessionId: session.id };
}

export async function getSession(user: VerifiedUser, sessionId: string) {
  return withSystem(user, async (db, uid) => {
    const s = (await db.query<{ id: string; item_ids: string[]; completed_at: string | null; answered: number; score: string | null; skill_plan: Array<{ exercise_id: string; skill: string; reason: string }> }>(
      "select id, item_ids, completed_at, answered, score, skill_plan from practice_sessions where id=$1 and user_id=$2", [sessionId, uid])).rows[0];
    if (!s) throw notFound();
    const ex = (await db.query<{ id: string; skill_slug: string; type: string; prompt: Record<string, unknown>; skill_name: string }>(
      `select e.id, e.skill_slug, e.type, e.prompt, k.name_id skill_name from exercises e join skills k on k.slug=e.skill_slug
       where e.id = any($1::uuid[]) and (e.user_id is null or e.user_id=$2)`, [s.item_ids, uid])).rows;
    const attempts = (await db.query<{ exercise_id: string; answer: unknown; is_correct: boolean; credit: string; feedback: Record<string, unknown> }>(
      "select exercise_id, answer, is_correct, credit, feedback from exercise_attempts where session_id=$1 and user_id=$2", [sessionId, uid])).rows;
    const items: SessionItem[] = s.item_ids.map((id) => ex.find((e) => e.id === id)).filter(Boolean).map((e) => ({ id: e!.id, skill_slug: e!.skill_slug, skill_name: e!.skill_name, type: e!.type, prompt: e!.prompt }));
    return { id: s.id, completed_at: s.completed_at, answered: s.answered, score: s.score === null ? null : Number(s.score), plan: s.skill_plan, items,
      attempts: attempts.map((a) => ({ ...a, credit: Number(a.credit) })) };
  });
}

function deterministicGrade(type: string, key: Record<string, unknown>, answer: unknown): number | null {
  const acc = (key.accepted as string[] | undefined)?.map(normalizeAnswer) ?? [];
  switch (type) {
    case "multiple_choice": return answer === key.answer_index ? 1 : 0;
    case "error_identification": return answer === key.error_token_index ? 1 : 0;
    case "fill_blank": case "verb_conjugation": case "word_arrangement":
      return typeof answer === "string" && acc.includes(normalizeAnswer(answer)) ? 1 : 0;
    case "contextual_grammar": {
      const blanks = key.blanks as Array<{ answer: string; accepted: string[] }>;
      if (!Array.isArray(answer) || answer.length !== blanks.length) return 0;
      const ok = blanks.filter((b, i) => [b.answer, ...b.accepted].map(normalizeAnswer).includes(normalizeAnswer(String(answer[i] ?? "")))).length;
      return ok === blanks.length ? 1 : ok > 0 ? 0.5 : 0;
    }
    case "sentence_correction": case "translation_challenge":
      return typeof answer === "string" && acc.includes(normalizeAnswer(answer)) ? 1 : null; // null → AI grading
  }
  return 0;
}

/** Answer one item (PRAC-04). Exact matches skip AI; free answers are AI-graded; AI failure is reported, never guessed. */
export async function answerItem(user: VerifiedUser, profile: Profile, sessionId: string, exerciseId: string, answer: unknown, timeMs: number | null) {
  const ctx = await withSystem(user, async (db, uid) => {
    const s = (await db.query<{ item_ids: string[]; completed_at: string | null }>("select item_ids, completed_at from practice_sessions where id=$1 and user_id=$2", [sessionId, uid])).rows[0];
    if (!s || !s.item_ids.includes(exerciseId)) throw notFound();
    if (s.completed_at) throw new ApiError("BAD_REQUEST", 400, { details: "completed" });
    const done = await db.query("select 1 from exercise_attempts where session_id=$1 and exercise_id=$2 and user_id=$3", [sessionId, exerciseId, uid]);
    if (done.rowCount) throw new ApiError("CONFLICT", 409);
    const e = (await db.query<{ type: string; skill_slug: string; prompt: Record<string, unknown>; answer_key: Record<string, unknown> }>(
      "select type, skill_slug, prompt, answer_key from exercises where id=$1 and (user_id is null or user_id=$2)", [exerciseId, uid])).rows[0];
    if (!e) throw notFound();
    return e;
  });
  if (typeof answer === "string" && answer.length > 600) throw new ApiError("BAD_REQUEST", 400);
  let credit = deterministicGrade(ctx.type, ctx.answer_key, answer);
  let reason: string | null = null;
  let corrected: string | null = null;
  if (credit === null) {
    await withSystem(user, async (db, uid) => { await consumeRateLimit(db, uid, "practice_grade_ai", profile.timezone); await assertBudget(db); });
    const ai = await generateJson({ model: env().GEMINI_MODEL_EVAL, system: GRADE_SYSTEM, schema: GradeSchema, timeoutMs: 20_000,
      input: { exercise: ctx.prompt, accepted_answers: ctx.answer_key.accepted, learner_answer: answer } });
    await withSystem(user, (db, uid) => recordAiUsage(db, uid, "practice_grade_ai", ai.usage, ai.ok ? "ok" : ai.code));
    if (!ai.ok) throw new ApiError(ai.code === "AI_UNAVAILABLE" ? "AI_UNAVAILABLE" : "AI_FAILED", 502, { failure: ai.code });
    credit = ai.data.credit; reason = ai.data.reason_id; corrected = ai.data.corrected;
  }
  const isCorrect = credit === 1;
  const feedback = { ...ctx.answer_key, ai_reason_id: reason, ai_corrected: corrected };
  return withSystem(user, async (db, uid) => {
    const a = await db.query<{ id: string }>(
      `insert into exercise_attempts (user_id, session_id, exercise_id, skill_slug, answer, is_correct, credit, feedback, time_ms)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9) on conflict (session_id, exercise_id) do nothing returning id`,
      [uid, sessionId, exerciseId, ctx.skill_slug, JSON.stringify(answer ?? null), isCorrect, credit, JSON.stringify(feedback), timeMs]);
    if (!a.rows[0]) throw new ApiError("CONFLICT", 409);
    await db.query("update practice_sessions set answered = answered + 1 where id=$1 and user_id=$2", [sessionId, uid]);
    if (!isCorrect) {
      await db.query(`insert into error_records (user_id, source_type, source_id, skill_slug, kind, confidence) values ($1,'exercise',$2,$3,'grammar_error','high')`,
        [uid, a.rows[0].id, ctx.skill_slug]);
    }
    await recordActivity(db, uid, profile.timezone, { type: "exercise_answered", sourceKey: `attempt:${a.rows[0].id}`, sourceId: a.rows[0].id, xp: XP.exercise_answered, qualifiesStreak: false,
      activeSeconds: timeMs ? Math.min(600, timeMs / 1000) : 0 });
    return { is_correct: isCorrect, credit, feedback };
  });
}

export async function completeSession(user: VerifiedUser, profile: Profile, sessionId: string) {
  return withSystem(user, async (db, uid) => {
    const s = (await db.query<{ answered: number; completed_at: string | null }>("select answered, completed_at from practice_sessions where id=$1 and user_id=$2 for update", [sessionId, uid])).rows[0];
    if (!s) throw notFound();
    if (s.completed_at) return { alreadyCompleted: true };
    if (s.answered < XP.practice_session_min_answered) throw new ApiError("BAD_REQUEST", 400, { details: "min_5_answers" });
    const sc = (await db.query<{ score: string }>("select coalesce(avg(credit),0)::text score from exercise_attempts where session_id=$1 and user_id=$2", [sessionId, uid])).rows[0];
    const score = Number(sc.score);
    await db.query("update practice_sessions set completed_at=now(), score=$3 where id=$1 and user_id=$2", [sessionId, uid, score.toFixed(3)]);
    const act = await recordActivity(db, uid, profile.timezone, { type: "practice_session_completed", sourceKey: `psession:${sessionId}`, sourceId: sessionId,
      xp: XP.practice_session_completed(score), qualifiesStreak: true });
    return { alreadyCompleted: false, score, xp: act.xp };
  });
}

export async function listSessions(user: VerifiedUser) {
  return (await withUser(user, (db) => db.query<{ id: string; started_at: string; completed_at: string | null; answered: number; score: string | null }>(
    "select id, started_at, completed_at, answered, score from practice_sessions order by started_at desc limit 20"))).rows;
}
