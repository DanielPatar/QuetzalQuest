import "server-only";
import type { VerifiedUser } from "@/lib/auth/verified-user";
import { withSystem, withUser, type Db } from "@/lib/db/context";
import { ApiError, notFound } from "@/lib/http/errors";
import { env } from "@/lib/env";
import { generateJson } from "@/lib/ai/client";
import { EvaluationResultSchema, EVAL_SCHEMA_VERSION } from "@/lib/ai/schemas/evaluation";
import { postValidateEvaluation, type ValidatedEvaluation } from "@/lib/ai/validate-evaluation";
import { evaluateSystemInstruction, EVALUATE_PROMPT_VERSION } from "@/lib/ai/prompts/evaluate.v1";
import { segmentSentences } from "@/lib/text/segment";
import { countWords } from "@/lib/text/words";
import { XP } from "@/lib/learning/xp";
import { assertBudget, consumeRateLimit, recordAiUsage } from "./limits";
import { recordActivity } from "./activities";
import { loadSkills } from "./skills";
import { snapshotJournal } from "./journals";
import type { Profile } from "@/lib/auth/session";
import type { Evaluation } from "@/components/evaluation/evaluation-view";

export const EVAL_TIMEOUT_MS = 45_000;
const LEASE_SECONDS = 90;

type EvalRow = { id: string; journal_id: string; status: "pending" | "succeeded" | "failed"; failure_code: string | null; revision: number; content_version: number };

async function finalizeExpired(db: Db, userId: string, journalId: string) {
  await db.query(
    `update journal_evaluations set status='failed', failure_code='TIMEOUT', completed_at=now()
     where user_id=$1 and journal_id=$2 and status='pending' and lease_expires_at < now()`, [userId, journalId]);
}

/**
 * Starts an evaluation (DESIGN §7.10). Idempotent on request_id; one pending per journal; rate limit and
 * budget are checked before any AI call. Returns { evaluationId, existing } — existing=true means no AI call.
 */
export async function startEvaluation(user: VerifiedUser, profile: Profile, journalId: string, requestId: string) {
  if (!profile.ai_consent_at) throw new ApiError("AI_CONSENT_REQUIRED", 403);
  const e = env();
  return withSystem(user, async (db, uid) => {
    await db.query("select pg_advisory_xact_lock(hashtextextended($1, 7))", [journalId]);
    const j = (await db.query<{ id_text: string; en_text: string; content_version: number }>(
      "select id_text, en_text, content_version from journals where id=$1 and user_id=$2", [journalId, uid])).rows[0];
    if (!j) throw notFound();
    await finalizeExpired(db, uid, journalId);
    const same = (await db.query<EvalRow>("select * from journal_evaluations where journal_id=$1 and user_id=$2 and request_id=$3", [journalId, uid, requestId])).rows[0];
    if (same) return { evaluationId: same.id, existing: true, segments: [] as string[], idText: "", level: profile.self_reported_level, enWords: 0 };
    const pending = (await db.query<EvalRow>("select id from journal_evaluations where journal_id=$1 and user_id=$2 and status='pending'", [journalId, uid])).rows[0];
    if (pending) throw new ApiError("EVALUATION_IN_PROGRESS", 409, { evaluation_id: pending.id });
    if (!j.id_text.trim() || !j.en_text.trim()) throw new ApiError("BAD_REQUEST", 400, { details: "both_texts_required" });
    const segments = segmentSentences(j.en_text);
    if (segments.length > 60) throw new ApiError("PAYLOAD_TOO_LARGE", 413, { details: "max_60_sentences" });
    await consumeRateLimit(db, uid, "evaluate", profile.timezone);
    await assertBudget(db);
    await snapshotJournal(db, uid, journalId, "pre_evaluation");
    const rev = (await db.query<{ r: number }>("select coalesce(max(revision),0)+1 r from journal_evaluations where journal_id=$1 and user_id=$2", [journalId, uid])).rows[0].r;
    const ins = await db.query<{ id: string }>(
      `insert into journal_evaluations (user_id, journal_id, request_id, revision, content_version, status, lease_expires_at, schema_version, prompt_version, model)
       values ($1,$2,$3,$4,$5,'pending', now() + make_interval(secs => $6), $7, $8, $9) returning id`,
      [uid, journalId, requestId, rev, j.content_version, LEASE_SECONDS, EVAL_SCHEMA_VERSION, EVALUATE_PROMPT_VERSION, e.GEMINI_MODEL_EVAL]);
    return { evaluationId: ins.rows[0].id, existing: false, segments, idText: j.id_text, level: profile.self_reported_level, enWords: countWords(j.en_text) };
  });
}

/** Runs the AI call for a pending evaluation and stores the outcome. Never fabricates results. */
export async function runEvaluation(user: VerifiedUser, profile: Profile, start: { evaluationId: string; segments: string[]; idText: string; level: string; enWords: number }) {
  const e = env();
  const skills = await withSystem(user, (db) => loadSkills(db));
  const ai = await generateJson({
    model: e.GEMINI_MODEL_EVAL,
    system: evaluateSystemInstruction([...skills.slugs]),
    input: { indonesian: start.idText, english_sentences: start.segments.map((text, idx) => ({ idx, text })), level: start.level },
    schema: EvaluationResultSchema,
    timeoutMs: EVAL_TIMEOUT_MS,
    check: (v) => { const pv = postValidateEvaluation(v, start.segments, skills.slugs, start.enWords); return pv.ok ? null : pv.reason; },
  });
  let validated: ValidatedEvaluation | null = null;
  if (ai.ok) {
    const pv = postValidateEvaluation(ai.data, start.segments, skills.slugs, start.enWords);
    if (pv.ok) validated = pv.value;
  }
  await withSystem(user, async (db, uid) => {
    await recordAiUsage(db, uid, "evaluate", ai.usage, ai.ok ? "ok" : ai.code);
    if (!validated) {
      await db.query(
        `update journal_evaluations set status='failed', failure_code=$3, completed_at=now() where id=$1 and user_id=$2 and status='pending'`,
        [start.evaluationId, uid, ai.ok ? "INVALID_OUTPUT" : ai.code]);
      return;
    }
    await storeResult(db, uid, profile.timezone, start.evaluationId, validated);
  });
}

/** Writes a validated result in one transaction, only while the row is still pending (late results are dropped). */
export async function storeResult(db: Db, uid: string, timeZone: string, evaluationId: string, v: ValidatedEvaluation) {
  const upd = await db.query<{ journal_id: string }>(
    `update journal_evaluations set status='succeeded', result=$3, meaning_preserved=$4, cefr_estimate=$5, cefr_confidence=$6, completed_at=now(), lease_expires_at=null
     where id=$1 and user_id=$2 and status='pending' returning journal_id`,
    [evaluationId, uid, JSON.stringify(v), v.meaning.preserved, v.cefr_estimate?.level ?? null, v.cefr_estimate?.confidence ?? null]);
  const journalId = upd.rows[0]?.journal_id;
  if (!journalId) return { stored: false };
  const issueIds: Array<{ id: string; issue: ValidatedEvaluation["sentences"][number]["issues"][number] }> = [];
  for (const s of v.sentences) {
    const sid = (await db.query<{ id: string }>(
      `insert into evaluation_sentences (user_id, evaluation_id, idx, original, corrected, natural_alternative, status, id_segment, tenses_used, learning_point)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [uid, evaluationId, s.idx, s.original, s.corrected, s.natural_alternative, s.status, s.id_segment, s.tenses_used, s.learning_point_id])).rows[0].id;
    for (const is of s.issues) {
      const iid = (await db.query<{ id: string }>(
        `insert into evaluation_issues (user_id, sentence_id, kind, category, skill_slug, original_span, span_start, span_end, corrected_span, explanation,
           rule_name, rule_pattern, verb_detail, example_en, confidence, ambiguity_note)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) returning id`,
        [uid, sid, is.kind, is.category, is.skill_slug, is.original_span, is.span_start, is.span_end, is.corrected_span, is.explanation_id,
          is.rule?.name ?? null, is.rule?.pattern ?? null, is.verb_detail ? JSON.stringify(is.verb_detail) : null, is.example_en, is.confidence, is.ambiguity_note_id])).rows[0].id;
      issueIds.push({ id: iid, issue: is });
    }
  }
  await db.query("update journals set status='evaluated' where id=$1 and user_id=$2", [journalId, uid]);
  // first successful evaluation of this journal counts for stats, XP and streak (EVAL-13, GAM-02)
  const counts = await db.query(
    `update journal_evaluations set counts_for_stats = true where id=$1 and user_id=$2
       and not exists (select 1 from journal_evaluations where journal_id=$3 and user_id=$2 and counts_for_stats) returning id`,
    [evaluationId, uid, journalId]);
  if (counts.rowCount) {
    for (const { id, issue } of issueIds) {
      if (issue.confidence === "low" || issue.kind === "naturalness") continue;
      await db.query(
        `insert into error_records (user_id, source_type, source_id, journal_id, skill_slug, kind, confidence, original_span, corrected_span)
         values ($1,'journal',$2,$3,$4,$5,$6,$7,$8)`,
        [uid, id, journalId, issue.skill_slug, issue.kind, issue.confidence, issue.original_span, issue.corrected_span]);
    }
    const words = (await db.query<{ n: number }>("select en_word_count n from journals where id=$1 and user_id=$2", [journalId, uid])).rows[0].n;
    await recordActivity(db, uid, timeZone, {
      type: "journal_evaluated", sourceKey: `journal:${journalId}`, sourceId: journalId, xp: XP.journal_evaluated(words), qualifiesStreak: true,
      meta: { en_words: words, sentences: v.sentences.length },
    });
  }
  return { stored: true };
}

export type EvaluationView = Evaluation;

/** Read model for the UI, user context (RLS). Lazily finalises an expired lease first. */
export async function getEvaluation(user: VerifiedUser, evaluationId: string): Promise<EvaluationView> {
  const jid = await withSystem(user, async (db, uid) => {
    const r = await db.query<{ journal_id: string }>("select journal_id from journal_evaluations where id=$1 and user_id=$2", [evaluationId, uid]);
    if (!r.rows[0]) throw notFound();
    await finalizeExpired(db, uid, r.rows[0].journal_id);
    return r.rows[0].journal_id;
  });
  return withUser(user, async (db) => {
    const ev = (await db.query(`select e.*, j.content_version journal_content_version,
        (select count(*)::int from journal_hints h where h.journal_id = e.journal_id) hints_used
      from journal_evaluations e join journals j on j.id = e.journal_id where e.id=$1 and e.journal_id=$2`, [evaluationId, jid])).rows[0];
    if (!ev) throw notFound();
    const sentences = (await db.query(`select s.id, s.idx, s.original, s.corrected, s.natural_alternative, s.status, s.id_segment, s.tenses_used, s.learning_point,
        exists (select 1 from sentence_reveals r where r.sentence_id = s.id) revealed
      from evaluation_sentences s where s.evaluation_id=$1 order by s.idx`, [evaluationId])).rows;
    const issues = (await db.query(`select i.*, k.name_id skill_name from evaluation_issues i join evaluation_sentences s on s.id=i.sentence_id
      join skills k on k.slug = i.skill_slug where s.evaluation_id=$1 order by i.span_start nulls last`, [evaluationId])).rows;
    const attempts = (await db.query(`select a.sentence_id, a.attempt_no, a.attempt_text, a.verdict, a.reason, a.created_at from self_correction_attempts a
      join evaluation_sentences s on s.id=a.sentence_id where s.evaluation_id=$1 order by a.attempt_no`, [evaluationId])).rows;
    const result = ev.result as ValidatedEvaluation | null;
    return {
      id: ev.id, journal_id: ev.journal_id, status: ev.status, failure_code: ev.failure_code, revision: ev.revision, content_version: ev.content_version,
      journal_content_version: ev.journal_content_version, counts_for_stats: ev.counts_for_stats, created_at: ev.created_at, model: ev.model, prompt_version: ev.prompt_version,
      meaning: result?.meaning ?? null, learning_points: result?.learning_points_id ?? [], vocabulary_suggestions: result?.vocabulary_suggestions ?? [],
      cefr: result?.cefr_estimate ?? null, hints_used: ev.hints_used,
      sentences: sentences.map((s) => ({
        ...s,
        issues: issues.filter((i) => i.sentence_id === s.id).map((i) => { const o = { ...i }; delete o.sentence_id; delete o.user_id; return o; }),
        attempts: attempts.filter((a) => a.sentence_id === s.id).map((a) => { const o = { ...a }; delete o.sentence_id; return o; }),
      })),
    } as EvaluationView;
  });
}

export async function listEvaluations(user: VerifiedUser, journalId: string) {
  return (await withUser(user, (db) => db.query<{ id: string; revision: number; status: string; failure_code: string | null; created_at: string; content_version: number; counts_for_stats: boolean }>(
    "select id, revision, status, failure_code, created_at, content_version, counts_for_stats from journal_evaluations where journal_id=$1 order by revision desc", [journalId]))).rows;
}
