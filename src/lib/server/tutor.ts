import "server-only";
import type { VerifiedUser } from "@/lib/auth/verified-user";
import type { Profile } from "@/lib/auth/session";
import { withSystem, withUser } from "@/lib/db/context";
import { ApiError, notFound } from "@/lib/http/errors";
import { env } from "@/lib/env";
import { generateJson } from "@/lib/ai/client";
import { TutorReplySchema } from "@/lib/ai/schemas/tasks";
import { TUTOR_SYSTEM } from "@/lib/ai/prompts/tasks.v1";
import { consumeRateLimit, assertBudget, recordAiUsage } from "./limits";
import { learnerContext } from "./insights";
import { loadSkills } from "./skills";

export type TutorAction = { type: "open_practice" | "open_vocabulary_review" | "open_journal" | "write_journal"; href: string; label: string };

export async function listConversations(user: VerifiedUser) {
  return (await withUser(user, (db) => db.query<{ id: string; title: string; updated_at: string }>("select id, title, updated_at from tutor_conversations order by updated_at desc limit 50"))).rows;
}

export async function getConversation(user: VerifiedUser, id: string) {
  return withUser(user, async (db) => {
    const c = (await db.query<{ id: string; title: string }>("select id, title from tutor_conversations where id=$1", [id])).rows[0];
    if (!c) throw notFound();
    const m = (await db.query<{ id: string; role: "user" | "tutor"; content: string; actions: TutorAction[]; created_at: string }>(
      "select id, role, content, actions, created_at from tutor_messages where conversation_id=$1 order by created_at", [id])).rows;
    return { ...c, messages: m };
  });
}

export async function deleteConversation(user: VerifiedUser, id: string) {
  const r = await withUser(user, (db) => db.query("delete from tutor_conversations where id=$1", [id]));
  if (!r.rowCount) throw notFound();
}

/** One tutor turn (TUT). Grounded in the Learner Context; actions are re-validated against the user's own data. */
export async function sendTutorMessage(user: VerifiedUser, profile: Profile, conversationId: string | null, text: string) {
  if (!profile.ai_consent_at) throw new ApiError("AI_CONSENT_REQUIRED", 403);
  const message = text.trim();
  if (!message || message.length > 2000) throw new ApiError("BAD_REQUEST", 400);
  const convId = conversationId ?? (await withUser(user, async (db) =>
    (await db.query<{ id: string }>("insert into tutor_conversations (title) values ($1) returning id", [message.slice(0, 60) || "Percakapan baru"])).rows[0].id));
  const history = await withSystem(user, async (db, uid) => {
    const own = await db.query("select 1 from tutor_conversations where id=$1 and user_id=$2", [convId, uid]);
    if (!own.rowCount) throw notFound();
    await consumeRateLimit(db, uid, "tutor", profile.timezone);
    await assertBudget(db);
    return (await db.query<{ role: string; content: string }>(
      "select role, content from (select role, content, created_at from tutor_messages where conversation_id=$1 and user_id=$2 order by created_at desc limit 12) t order by created_at", [convId, uid])).rows;
  });
  const ctx = await learnerContext(user, profile);
  const ai = await generateJson({ model: env().GEMINI_MODEL_EVAL, system: TUTOR_SYSTEM, schema: TutorReplySchema, timeoutMs: 30_000,
    input: { learner_context: ctx, history, message },
    check: (v) => (/<[a-z]/i.test(v.reply_id) ? "html" : null) });
  if (!ai.ok) {
    // Commit usage + the learner's own message first; never fabricate a reply (S-17 / TUT).
    await withSystem(user, async (db, uid) => {
      await recordAiUsage(db, uid, "tutor", ai.usage, ai.code);
      await db.query("insert into tutor_messages (user_id, conversation_id, role, content) values ($1,$2,'user',$3)", [uid, convId, message]);
      await db.query("update tutor_conversations set updated_at=now() where id=$1 and user_id=$2", [convId, uid]);
    });
    throw new ApiError(ai.code === "AI_UNAVAILABLE" ? "AI_UNAVAILABLE" : "AI_FAILED", 502, { failure: ai.code, conversation_id: convId });
  }
  return withSystem(user, async (db, uid) => {
    await recordAiUsage(db, uid, "tutor", ai.usage, "ok");
    await db.query("insert into tutor_messages (user_id, conversation_id, role, content) values ($1,$2,'user',$3)", [uid, convId, message]);
    const skills = await loadSkills(db);
    const actions: TutorAction[] = [];
    for (const a of ai.data.actions) {
      if (a.type === "open_practice" && a.skill && skills.slugs.has(a.skill)) actions.push({ type: a.type, href: `/practice?skill=${encodeURIComponent(a.skill)}`, label: a.label_id || "Latihan" });
      else if (a.type === "open_vocabulary_review") actions.push({ type: a.type, href: "/vocabulary/review", label: a.label_id || "Ulang kosakata" });
      else if (a.type === "write_journal") actions.push({ type: a.type, href: "/journal/new", label: a.label_id || "Tulis jurnal" });
      else if (a.type === "open_journal" && a.journal_id) {
        const own = await db.query("select 1 from journals where id::text=$1 and user_id=$2", [a.journal_id, uid]); // S-17: drop foreign IDs
        if (own.rowCount) actions.push({ type: a.type, href: `/journal/${a.journal_id}`, label: a.label_id || "Buka jurnal" });
      }
    }
    const m = await db.query<{ id: string; created_at: string }>(
      "insert into tutor_messages (user_id, conversation_id, role, content, actions, grounding) values ($1,$2,'tutor',$3,$4,$5) returning id, created_at",
      [uid, convId, ai.data.reply_id, JSON.stringify(actions), JSON.stringify({ used: ai.data.used_context_fields, context: ctx })]);
    await db.query("update tutor_conversations set updated_at=now() where id=$1 and user_id=$2", [convId, uid]);
    return { conversationId: convId, reply: { id: m.rows[0].id, role: "tutor" as const, content: ai.data.reply_id, actions, created_at: m.rows[0].created_at } };
  });
}
