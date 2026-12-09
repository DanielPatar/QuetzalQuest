import "server-only";
import type { VerifiedUser } from "@/lib/auth/verified-user";
import type { Profile } from "@/lib/auth/session";
import { withUser, type Db } from "@/lib/db/context";
import { computeStreak } from "@/lib/learning/streak";
import { levelFor } from "@/lib/learning/xp";
import { localDate, addDays, nextLocalMidnight } from "@/lib/learning/dates";
import { gate, GATES, type Gated } from "@/lib/learning/metrics";
import { nextStep, type NextStep } from "@/lib/learning/next-step";
import { features } from "@/config/features";

export type SkillStat = { slug: string; name_id: string; errors_30d: number; sources_30d: number; examples: Array<{ wrong: string | null; right: string | null }> };

async function grammarAccuracy(db: Db, fromDays: number, toDays: number): Promise<Gated> {
  const r = await db.query<{ total: number; clean: number }>(
    `select count(*)::int total, count(*) filter (where not exists (
        select 1 from evaluation_issues i where i.sentence_id = s.id and i.kind='grammar_error' and i.confidence <> 'low'))::int clean
     from evaluation_sentences s join journal_evaluations e on e.id = s.evaluation_id
     where e.counts_for_stats and e.created_at >= now() - make_interval(days => $1) and e.created_at < now() - make_interval(days => $2)`, [fromDays, toDays]);
  return gate(r.rows[0].clean, r.rows[0].total, GATES.grammarAccuracy);
}

async function topSkills(db: Db, limit: number): Promise<SkillStat[]> {
  const r = await db.query<{ slug: string; name_id: string; errors_30d: number; sources_30d: number }>(
    `select r.skill_slug slug, k.name_id, count(*)::int errors_30d, count(distinct coalesce(r.journal_id, r.source_id))::int sources_30d
     from error_records r join skills k on k.slug = r.skill_slug
     where r.occurred_at > now() - interval '30 days' and r.kind <> 'naturalness'
     group by r.skill_slug, k.name_id order by count(*) desc, r.skill_slug limit $1`, [limit]);
  const out: SkillStat[] = [];
  for (const s of r.rows) {
    const ex = await db.query<{ wrong: string | null; right: string | null }>(
      `select left(original_span,120) wrong, left(corrected_span,120) "right" from error_records
       where skill_slug=$1 and source_type='journal' and original_span is not null order by occurred_at desc limit 2`, [s.slug]);
    out.push({ ...s, examples: ex.rows });
  }
  return out;
}

export async function dashboardSummary(user: VerifiedUser, profile: Profile) {
  const tz = profile.timezone;
  const today = localDate(new Date(), tz);
  return withUser(user, async (db) => {
    const xp = (await db.query<{ total: number; today: number }>(
      "select coalesce(sum(xp),0)::int total, coalesce(sum(xp) filter (where local_date=$1),0)::int today from learning_activities", [today])).rows[0];
    const days = (await db.query<{ d: string }>("select distinct to_char(local_date,'YYYY-MM-DD') d from learning_activities where qualifies_streak")).rows.map((r) => r.d);
    const streak = computeStreak(days, today);
    const todayActs = (await db.query<{ activity_type: string; n: number; secs: number }>(
      "select activity_type, count(*)::int n, coalesce(sum(active_seconds),0)::int secs from learning_activities where local_date=$1 group by activity_type", [today])).rows;
    const wordsToday = (await db.query<{ w: number }>(
      "select coalesce(sum((meta->>'en_words')::int),0)::int w from learning_activities where local_date=$1 and activity_type='journal_evaluated'", [today])).rows[0].w;
    const due = (await db.query<{ n: number }>("select count(*)::int n from vocabulary_items where due_at < $1", [nextLocalMidnight(new Date(), tz)])).rows[0].n;
    const vocab = (await db.query<{ saved: number; learned: number }>("select count(*)::int saved, count(*) filter (where status='learned')::int learned from vocabulary_items")).rows[0];
    const journals = (await db.query<{ total: number; evaluated: number }>("select count(*)::int total, count(*) filter (where status='evaluated')::int evaluated from journals")).rows[0];
    const accuracy = await grammarAccuracy(db, 30, 0);
    const top = await topSkills(db, 5);
    const recurring = top.filter((s) => s.errors_30d >= 3 && s.sources_30d >= 2);
    const practicedRecently = new Set((await db.query<{ s: string }>(
      `select distinct (p->>'skill') s from practice_sessions ps, jsonb_array_elements(ps.skill_plan) p where ps.started_at > now() - interval '48 hours'`)).rows.map((r) => r.s));
    const latest = (await db.query<{ journal_id: string; created_at: string; with_errors: number; attempts: number }>(
      `select e.journal_id, e.created_at,
         (select count(*)::int from evaluation_sentences s where s.evaluation_id=e.id and s.status in ('has_errors','meaning_mismatch')) with_errors,
         (select count(*)::int from self_correction_attempts a join evaluation_sentences s on s.id=a.sentence_id where s.evaluation_id=e.id) attempts
       from journal_evaluations e where e.status='succeeded' order by e.created_at desc limit 1`)).rows[0];
    const step: NextStep = nextStep({
      latestEvaluation: latest ? { journalId: latest.journal_id, ageDays: (Date.now() - new Date(latest.created_at).getTime()) / 86400_000, sentencesWithErrors: latest.with_errors, selfCorrectionAttempts: latest.attempts } : null,
      vocabularyDue: due,
      recurringSkillWithoutRecentPractice: (() => { const s = recurring.find((r) => !practicedRecently.has(r.slug)); return s ? { slug: s.slug, nameId: s.name_id } : null; })(),
      journalEvaluatedToday: todayActs.some((a) => a.activity_type === "journal_evaluated"),
      speakingEnabled: features.speaking,
      speakingToday: todayActs.some((a) => a.activity_type === "speaking_session_completed"),
    });
    const lvl = levelFor(xp.total);
    return {
      today, xp: { total: xp.total, today: xp.today, ...lvl }, streak, wordsToday, goals: profile.goals,
      activeMinutesToday: Math.round(todayActs.reduce((a, b) => a + b.secs, 0) / 60), vocabulary: { ...vocab, due },
      journals, accuracy, recurring, top, nextStep: step,
    };
  });
}

export async function progressDetail(user: VerifiedUser, profile: Profile) {
  return withUser(user, async (db) => {
    const acc30 = await grammarAccuracy(db, 30, 0);
    const accPrev = await grammarAccuracy(db, 60, 30);
    const tense = (await db.query<{ slug: string; name_id: string; uses: number; errors: number }>(
      `with uses as (select unnest(s.tenses_used) slug from evaluation_sentences s join journal_evaluations e on e.id=s.evaluation_id where e.counts_for_stats),
            errs as (select i.skill_slug slug from evaluation_issues i join evaluation_sentences s on s.id=i.sentence_id join journal_evaluations e on e.id=s.evaluation_id
                     where e.counts_for_stats and i.kind='grammar_error' and i.confidence<>'low' and i.skill_slug like 'tense.%')
       select k.slug, k.name_id, (select count(*)::int from uses u where u.slug=k.slug) uses, (select count(*)::int from errs x where x.slug=k.slug) errors
       from skills k where k.category='tense' order by k.slug`)).rows
      .filter((t) => t.uses > 0 || t.errors > 0)
      .map((t) => ({ ...t, accuracy: gate(Math.max(0, t.uses - t.errors), t.uses, GATES.tenseAccuracy) }));
    const skillRates = (await db.query<{ slug: string; name_id: string; opportunities: number; errors: number }>(
      `with je as (select skill_slug, count(*) errs from error_records where source_type='journal' group by skill_slug),
            jo as (select count(*) n from evaluation_sentences s join journal_evaluations e on e.id=s.evaluation_id where e.counts_for_stats),
            ex as (select skill_slug, count(*) n, count(*) filter (where not is_correct) wrong from exercise_attempts group by skill_slug)
       select k.slug, k.name_id,
         ((case when k.category='tense' then (select count(*) from evaluation_sentences s join journal_evaluations e on e.id=s.evaluation_id, unnest(s.tenses_used) t where e.counts_for_stats and t=k.slug)
               when je.errs is null then 0 else (select n from jo) end) + coalesce(ex.n,0))::int opportunities,
         (coalesce(je.errs,0) + coalesce(ex.wrong,0))::int errors
       from skills k left join je on je.skill_slug=k.slug left join ex on ex.skill_slug=k.slug
       where je.errs is not null or ex.n is not null`)).rows
      .filter((s) => s.opportunities >= GATES.skillErrorRate)
      .map((s) => ({ ...s, rate: Math.min(1, s.errors / s.opportunities) }))
      .sort((a, b) => b.rate - a.rate || b.opportunities - a.opportunities);
    const monthly = (await db.query<{ month: string; journals: number; xp: number; reviews: number; exercises: number }>(
      `select to_char(date_trunc('month', local_date),'YYYY-MM') as month,
         count(*) filter (where activity_type='journal_evaluated')::int journals, sum(xp)::int xp,
         count(*) filter (where activity_type='vocab_review')::int reviews, count(*) filter (where activity_type='exercise_answered')::int exercises
       from learning_activities group by 1 order by 1 desc limit 24`)).rows;
    const vocabulary = (await db.query<{ saved: number; learned: number; word_choice_per_100: string | null }>(
      `select (select count(*)::int from vocabulary_items) saved, (select count(*)::int from vocabulary_items where status='learned') learned,
        (select case when sum(j.en_word_count) >= 100 then round(100.0 * (select count(*) from error_records r where r.kind='word_choice' and r.occurred_at > now() - interval '30 days') / sum(j.en_word_count), 2)::text end
         from journals j where j.status='evaluated' and j.updated_at > now() - interval '30 days') word_choice_per_100`)).rows[0];
    const cefr = (await db.query<{ cefr_estimate: string; n: number }>(
      "select cefr_estimate, count(*)::int n from journal_evaluations where cefr_estimate is not null and counts_for_stats group by cefr_estimate order by n desc")).rows;
    return { selfLevel: profile.self_reported_level, accuracy: { current: acc30, previous: accPrev }, tense, skillRates, top: await topSkills(db, 5), monthly, vocabulary, cefr };
  });
}

/** Learner Context for the tutor (DESIGN §8.5). ≤ 2 KB, facts only, no journal text beyond 2 short spans per skill. */
export async function learnerContext(user: VerifiedUser, profile: Profile) {
  const s = await dashboardSummary(user, profile);
  const exAcc = await withUser(user, async (db) => (await db.query<{ skill: string; value: string; n: number }>(
    "select skill_slug skill, avg(credit)::text value, count(*)::int n from exercise_attempts group by skill_slug having count(*) >= 5 order by count(*) desc limit 5")).rows);
  const ctx = {
    level_self: profile.self_reported_level,
    metrics: { grammar_accuracy_30d: s.accuracy.value === null ? null : { value: Math.round(s.accuracy.value * 100) / 100, n: s.accuracy.n } },
    recurring: s.recurring.slice(0, 3).map((r) => ({ skill: r.slug, name_id: r.name_id, errors_30d: r.errors_30d, examples: r.examples.slice(0, 2) })),
    frequent_errors: s.top.map((t) => ({ skill: t.slug, errors_30d: t.errors_30d })),
    exercise_accuracy: exAcc.map((e) => ({ skill: e.skill, value: Math.round(Number(e.value) * 100) / 100, n: e.n })),
    vocabulary: s.vocabulary, goals: profile.goals, streak_days: s.streak.current, journals_total: s.journals.total,
    data_note: "Only these facts are known. Anything else is unknown.",
  };
  let json = JSON.stringify(ctx);
  while (json.length > 2048 && ctx.recurring.some((r) => r.examples.length)) {
    for (const r of ctx.recurring) r.examples.pop();
    json = JSON.stringify(ctx);
  }
  return ctx;
}

export function isoWeekDates(today: string): string[] { return Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)); }
