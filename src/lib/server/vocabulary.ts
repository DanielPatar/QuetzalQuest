import "server-only";
import type { VerifiedUser } from "@/lib/auth/verified-user";
import type { Profile } from "@/lib/auth/session";
import { withSystem, withUser } from "@/lib/db/context";
import { ApiError, notFound } from "@/lib/http/errors";
import { env } from "@/lib/env";
import { generateJson } from "@/lib/ai/client";
import { EnrichmentSchema } from "@/lib/ai/schemas/tasks";
import { ENRICH_SYSTEM } from "@/lib/ai/prompts/tasks.v1";
import { review, type Rating } from "@/lib/learning/srs";
import { XP } from "@/lib/learning/xp";
import { localDate, nextLocalMidnight } from "@/lib/learning/dates";
import { consumeRateLimit, assertBudget, recordAiUsage } from "./limits";
import { recordActivity } from "./activities";

export type VocabItem = {
  id: string; term: string; sense_key: string; part_of_speech: string | null; definition_en: string | null; translation_id: string | null;
  synonyms: string[]; antonyms: string[]; examples: Array<{ en: string }>; usage_note_id: string | null; ipa: string | null;
  context_sentence: string | null; source_type: string | null; tags: string[]; status: string; interval_days: number; due_at: string; reps: number; lapses: number;
  enrichment_failed?: boolean;
};
const COLS = "id, term, sense_key, part_of_speech, definition_en, translation_id, synonyms, antonyms, examples, usage_note_id, ipa, context_sentence, source_type, tags, status, interval_days, due_at, reps, lapses";
const IPA = /^[\/\[]?[a-zA-Zɑæɐɒʌəɚɛɜɝɪiʊuɔoʃʒθðŋɹɾʔˈˌːˑ.\s\-ʧʤeɡ]+[\/\]]?$/;

/** Save or merge (VOC-02) with AI enrichment (VOC-03). If enrichment fails the word is saved without it — nothing is invented. */
export async function saveWord(user: VerifiedUser, profile: Profile, p: { term: string; contextSentence?: string | null; translationId?: string | null; sourceType: "evaluation" | "manual" | "tutor"; sourceId?: string | null; tags?: string[] }) {
  const term = p.term.trim();
  const existing = await withSystem(user, async (db, uid) => {
    if (p.sourceId && p.sourceType === "evaluation") {
      const own = await db.query("select 1 from journals where id=$1 and user_id=$2", [p.sourceId, uid]);
      if (!own.rowCount) throw notFound();
    }
    const count = await db.query<{ n: number }>("select count(*)::int n from vocabulary_items where user_id=$1", [uid]);
    const ex = (await db.query<VocabItem>(`select ${COLS} from vocabulary_items where user_id=$1 and lower(term)=lower($2) and sense_key=''`, [uid, term])).rows[0];
    if (!ex && count.rows[0].n >= 5000) throw new ApiError("LIMIT_REACHED", 422);
    return ex ?? null;
  });
  if (existing) {
    // merge: keep content, add the new context sentence and tags if missing
    const merged = await withSystem(user, async (db, uid) => (await db.query<VocabItem>(
      `update vocabulary_items set context_sentence = coalesce(context_sentence, $3), tags = (select array(select distinct unnest(tags || $4::text[]) limit 10))
       where id=$1 and user_id=$2 returning ${COLS}`, [existing.id, uid, p.contextSentence ?? null, p.tags ?? []])).rows[0]);
    return { item: merged, merged: true };
  }
  let enrichment: import("zod").infer<typeof EnrichmentSchema> | null = null;
  if (profile.ai_consent_at) {
    try {
      await withSystem(user, async (db, uid) => { await consumeRateLimit(db, uid, "vocab_enrich", profile.timezone); await assertBudget(db); });
      const ai = await generateJson({ model: env().GEMINI_MODEL_LITE, system: ENRICH_SYSTEM, schema: EnrichmentSchema, timeoutMs: 20_000,
        input: { term, context_sentence: p.contextSentence ?? null }, check: (v) => (/<[a-z]/i.test(JSON.stringify(v)) ? "html" : null) });
      await withSystem(user, (db, uid) => recordAiUsage(db, uid, "vocab_enrich", ai.usage, ai.ok ? "ok" : ai.code));
      if (ai.ok) enrichment = ai.data;
    } catch (e) {
      if (!(e instanceof ApiError)) throw e; // rate-limited/budget: save without enrichment
    }
  }
  const ipa = enrichment && enrichment.ipa_confidence === "high" && enrichment.ipa && IPA.test(enrichment.ipa) ? enrichment.ipa : null;
  const item = await withSystem(user, async (db, uid) => (await db.query<VocabItem>(
    `insert into vocabulary_items (user_id, term, part_of_speech, definition_en, translation_id, synonyms, antonyms, examples, usage_note_id, ipa, context_sentence, source_type, source_id, tags)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
     on conflict (user_id, lower(term), sense_key) do update set context_sentence = coalesce(vocabulary_items.context_sentence, excluded.context_sentence)
     returning ${COLS}`,
    [uid, term, enrichment?.part_of_speech ?? null, enrichment?.definition_en ?? null,
      p.translationId ?? (enrichment ? enrichment.translation_id.join(", ") : null), enrichment?.synonyms ?? [], enrichment?.antonyms ?? [],
      JSON.stringify((enrichment?.examples ?? []).map((en) => ({ en }))), enrichment?.usage_note_id ?? null, ipa, p.contextSentence ?? null,
      p.sourceType, p.sourceId ?? null, p.tags ?? []])).rows[0]);
  return { item: { ...item, enrichment_failed: !enrichment }, merged: false };
}

/** Content-only edit (DESIGN §6.2): SRS fields can't be changed through this path. */
export async function editWord(user: VerifiedUser, id: string, p: { definitionEn?: string | null; translationId?: string | null; usageNoteId?: string | null; tags?: string[]; partOfSpeech?: string | null }) {
  const r = await withSystem(user, (db, uid) => db.query(
    `update vocabulary_items set definition_en = case when $3::boolean then $4 else definition_en end,
       translation_id = case when $5::boolean then $6 else translation_id end,
       usage_note_id = case when $7::boolean then $8 else usage_note_id end,
       tags = coalesce($9::text[], tags),
       part_of_speech = case when $10::boolean then $11 else part_of_speech end
     where id=$1 and user_id=$2 returning id`,
    [id, uid, p.definitionEn !== undefined, p.definitionEn ?? null, p.translationId !== undefined, p.translationId ?? null,
      p.usageNoteId !== undefined, p.usageNoteId ?? null, p.tags ?? null, p.partOfSpeech !== undefined, p.partOfSpeech ?? null]));
  if (!r.rowCount) throw notFound();
}

export async function deleteWord(user: VerifiedUser, id: string) {
  const r = await withSystem(user, (db, uid) => db.query("delete from vocabulary_items where id=$1 and user_id=$2", [id, uid]));
  if (!r.rowCount) throw notFound();
}

export async function listWords(user: VerifiedUser, f: { q?: string; status?: string }) {
  return (await withUser(user, (db) => db.query<VocabItem>(
    `select ${COLS} from vocabulary_items where ($1::text is null or term ilike '%' || $1 || '%' or translation_id ilike '%' || $1 || '%')
       and ($2::text is null or status = $2) order by created_at desc limit 500`, [f.q?.replace(/[%_\\]/g, (m) => "\\" + m) ?? null, f.status ?? null]))).rows;
}

export async function dueWords(user: VerifiedUser, profile: Profile, limit = 50) {
  const endOfToday = nextLocalMidnight(new Date(), profile.timezone);
  return (await withUser(user, (db) => db.query<VocabItem>(`select ${COLS} from vocabulary_items where due_at < $1 order by due_at limit $2`, [endOfToday, limit]))).rows;
}

/** Rate a card (VOC-08). Idempotent on request_id. Logs the review, schedules server-side, awards XP. */
export async function reviewWord(user: VerifiedUser, profile: Profile, itemId: string, rating: Rating, requestId: string, mode: "flashcard" | "quiz") {
  return withSystem(user, async (db, uid) => {
    const dup = await db.query("select 1 from vocabulary_reviews where user_id=$1 and request_id=$2", [uid, requestId]);
    if (dup.rowCount) return { duplicate: true };
    const it = (await db.query<{ ease: string; interval_days: number; reps: number; lapses: number }>(
      "select ease, interval_days, reps, lapses from vocabulary_items where id=$1 and user_id=$2 for update", [itemId, uid])).rows[0];
    if (!it) throw notFound();
    const next = review({ ease: Number(it.ease), interval: it.interval_days, reps: it.reps, lapses: it.lapses }, rating);
    const today = localDate(new Date(), profile.timezone);
    // due = start of the local day + interval
    let due = new Date();
    for (let i = 0; i < next.interval; i++) due = nextLocalMidnight(due, profile.timezone);
    if (next.interval === 0) due = new Date();
    await db.query(
      `update vocabulary_items set ease=$3, interval_days=$4, reps=$5, lapses=$6, status=$7, last_rating=$8, due_at=$9 where id=$1 and user_id=$2`,
      [itemId, uid, next.ease, next.interval, next.reps, next.lapses, next.status, rating, due]);
    const rv = await db.query<{ id: string }>(
      `insert into vocabulary_reviews (user_id, item_id, request_id, rating, prev_interval, new_interval, prev_ease, new_ease, mode)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`, [uid, itemId, requestId, rating, it.interval_days, next.interval, it.ease, next.ease, mode]);
    const todayCount = (await db.query<{ n: number }>("select count(*)::int n from learning_activities where user_id=$1 and activity_type='vocab_review' and local_date=$2", [uid, today])).rows[0].n;
    await recordActivity(db, uid, profile.timezone, { type: "vocab_review", sourceKey: `vreview:${rv.rows[0].id}`, sourceId: itemId, xp: todayCount < XP.vocab_review_cap_per_day ? XP.vocab_review : 0, qualifiesStreak: false });
    // session completion: ≥ 10 reviews today, or ≥ 5 new words saved today and each reviewed once (DESIGN §8.3)
    const stats = (await db.query<{ reviews: number; new_saved: number; new_reviewed: number }>(
      `select (select count(*)::int from learning_activities where user_id=$1 and activity_type='vocab_review' and local_date=$2) reviews,
              (select count(*)::int from vocabulary_items v where v.user_id=$1 and (v.created_at at time zone $3)::date = $2::date) new_saved,
              (select count(*)::int from vocabulary_items v where v.user_id=$1 and (v.created_at at time zone $3)::date = $2::date and v.reps + v.lapses > 0) new_reviewed`,
      [uid, today, profile.timezone])).rows[0];
    let sessionCompleted = false;
    if (stats.reviews >= 10 || (stats.new_saved >= 5 && stats.new_reviewed >= stats.new_saved)) {
      const s = await recordActivity(db, uid, profile.timezone, { type: "vocab_session_completed", sourceKey: `vsession:${today}`, xp: XP.vocab_session_completed, qualifiesStreak: true, meta: stats });
      sessionCompleted = s.inserted;
    }
    return { duplicate: false, next: { interval: next.interval, status: next.status, due_at: due.toISOString() }, sessionCompleted };
  });
}
