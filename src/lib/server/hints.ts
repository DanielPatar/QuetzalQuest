import "server-only";
import type { VerifiedUser } from "@/lib/auth/verified-user";
import type { Profile } from "@/lib/auth/session";
import { withSystem } from "@/lib/db/context";
import { ApiError, notFound } from "@/lib/http/errors";
import { env } from "@/lib/env";
import { generateJson } from "@/lib/ai/client";
import { HintSchema } from "@/lib/ai/schemas/tasks";
import { HINT_SYSTEM } from "@/lib/ai/prompts/tasks.v1";
import { consumeRateLimit, assertBudget, recordAiUsage } from "./limits";

export const MAX_HINTS_PER_JOURNAL = 10;

/** Rejects anything that looks like a sentence instead of a word/short phrase (JRN-14c). */
export function checkHintOptions(v: { options: Array<{ en: string }> }): string | null {
  for (const o of v.options) {
    if (o.en.trim().split(/\s+/).length > 6) return "option longer than 6 words";
    if ((o.en.match(/[.!?]/g) ?? []).length > 1) return "option looks like a sentence";
    if (/<[a-z]/i.test(o.en)) return "html";
  }
  return null;
}

export async function requestHint(user: VerifiedUser, profile: Profile, journalId: string, phrase: string, context: string | null) {
  if (!profile.ai_consent_at) throw new ApiError("AI_CONSENT_REQUIRED", 403);
  await withSystem(user, async (db, uid) => {
    const own = await db.query("select 1 from journals where id=$1 and user_id=$2", [journalId, uid]);
    if (!own.rowCount) throw notFound();
    const n = await db.query<{ n: number }>("select count(*)::int n from journal_hints where journal_id=$1 and user_id=$2", [journalId, uid]);
    if (n.rows[0].n >= MAX_HINTS_PER_JOURNAL) throw new ApiError("LIMIT_REACHED", 422);
    await consumeRateLimit(db, uid, "hints", profile.timezone);
    await assertBudget(db);
  });
  const model = env().GEMINI_MODEL_LITE;
  const ai = await generateJson({ model, system: HINT_SYSTEM, schema: HintSchema, timeoutMs: 20_000, input: { phrase_id: phrase, context_id: context?.slice(0, 400) ?? null }, check: checkHintOptions });
  if (!ai.ok) {
    await withSystem(user, (db, uid) => recordAiUsage(db, uid, "hints", ai.usage, ai.code));
    throw new ApiError(ai.code === "AI_UNAVAILABLE" ? "AI_UNAVAILABLE" : "AI_FAILED", 502, { failure: ai.code });
  }
  return withSystem(user, async (db, uid) => {
    await recordAiUsage(db, uid, "hints", ai.usage, "ok");
    const own = await db.query("select 1 from journals where id=$1 and user_id=$2", [journalId, uid]);
    if (!own.rowCount) throw notFound();
    await db.query("insert into journal_hints (user_id, journal_id, phrase, result, model) values ($1,$2,$3,$4,$5)", [uid, journalId, phrase, JSON.stringify(ai.data), model]);
    const used = (await db.query<{ n: number }>("select count(*)::int n from journal_hints where journal_id=$1 and user_id=$2", [journalId, uid])).rows[0].n;
    return { options: ai.data.options, used, remaining: Math.max(0, MAX_HINTS_PER_JOURNAL - used) };
  });
}
