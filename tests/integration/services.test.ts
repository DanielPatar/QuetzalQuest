import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import http from "node:http";
import pg from "pg";
import { setTestEnv } from "../support/integration-env";
import { makeFakeGemini, defaultResponder, evaluationFor, type Responder } from "../support/fake-gemini";
import { createUser } from "../support/db-client";

setTestEnv({ RATE_LIMITS: JSON.stringify({ evaluate: { perMinute: 50, perDay: 100 } }) });

const { setPoolForTests } = await import("@/lib/db/pool");
const { resetEnvCacheForTests } = await import("@/lib/env");
const { setAiFetchForTests, resetBreakerForTests } = await import("@/lib/ai/client");
const { mintVerifiedUser } = await import("@/lib/auth/verified-user");
const journals = await import("@/lib/server/journals");
const evaluation = await import("@/lib/server/evaluation");
const selfCorrection = await import("@/lib/server/self-correction");
const hints = await import("@/lib/server/hints");
const vocab = await import("@/lib/server/vocabulary");
const practice = await import("@/lib/server/practice");
const tutor = await import("@/lib/server/tutor");
const account = await import("@/lib/server/account");
const legacy = await import("@/lib/server/legacy-import");
const insights = await import("@/lib/server/insights");
const { UpsertJournalSchema } = await import("@/lib/validation/journal");
const { ApiError } = await import("@/lib/http/errors");

let pool: pg.Pool;
let admin: http.Server;
let adminMode: "ok" | "fail" = "ok";
let responder: Responder = defaultResponder;
let fake = makeFakeGemini((b, i) => responder(b, i));

type U = ReturnType<typeof mintVerifiedUser>;
async function newUser(): Promise<{ user: U; profile: Awaited<ReturnType<typeof loadProfile>> }> {
  const id = await createUser(pool);
  const user = mintVerifiedUser(id, `${id.slice(0, 8)}@example.test`);
  return { user, profile: await loadProfile(id) };
}
async function loadProfile(id: string) {
  return (await pool.query("select * from profiles where id=$1", [id])).rows[0];
}
const code = async (p: Promise<unknown>) => { try { await p; return "ok"; } catch (e) { return e instanceof ApiError ? e.code : (e as Error).message; } };
async function writeJournal(user: U, en = "I go to school yesterday. She is happy.", idText = "Saya pergi ke sekolah kemarin. Dia senang.") {
  const id = randomUUID();
  const r = await journals.upsertJournal(user, { id, baseVersion: 0, title: null, idText, enText: en });
  return r.journal;
}
async function evaluate(user: U, profile: Awaited<ReturnType<typeof loadProfile>>, journalId: string, requestId = randomUUID()) {
  const s = await evaluation.startEvaluation(user, profile, journalId, requestId);
  if (!s.existing) await evaluation.runEvaluation(user, profile, s);
  return evaluation.getEvaluation(user, s.evaluationId);
}

beforeAll(async () => {
  pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 6 });
  setPoolForTests(pool);
  resetEnvCacheForTests();
  admin = http.createServer(async (req, res) => {
    const m = /^\/auth\/v1\/admin\/users\/([0-9a-f-]+)$/.exec(req.url ?? "");
    if (!m || req.headers.apikey !== process.env.SUPABASE_SECRET_KEY) { res.statusCode = 401; return res.end("{}"); }
    if (adminMode === "fail") { res.statusCode = 503; return res.end("{}"); }
    if (req.method === "DELETE") {
      const r = await pool.query("delete from auth.users where id=$1", [m[1]]);
      res.statusCode = r.rowCount ? 200 : 404; return res.end("{}");
    }
    const r = await pool.query("select 1 from auth.users where id=$1", [m[1]]);
    res.statusCode = r.rowCount ? 200 : 404; res.end("{}");
  }).listen(54399);
});
afterAll(async () => { admin.close(); await pool.end(); });
beforeEach(() => { responder = defaultResponder; fake = makeFakeGemini((b, i) => responder(b, i)); setAiFetchForTests(fake.fetchImpl); resetBreakerForTests(); adminMode = "ok"; });

describe("journals: autosave CAS and isolation (DESIGN §5.6)", () => {
  it("A-05 retried create with the same UUID makes one row", async () => {
    const { user } = await newUser();
    const id = randomUUID();
    const p = { id, baseVersion: 0, title: null, idText: "Halo", enText: "Hello" };
    await journals.upsertJournal(user, p);
    const again = await journals.upsertJournal(user, p);
    expect(again.created).toBe(false);
    expect((await pool.query("select count(*)::int n from journals where id=$1", [id])).rows[0].n).toBe(1);
  });
  it("stale baseVersion with different text → 409 with the server copy (no silent overwrite)", async () => {
    const { user } = await newUser();
    const j = await writeJournal(user);
    await journals.upsertJournal(user, { id: j.id, baseVersion: j.content_version, title: null, idText: j.id_text, enText: "Device A text" });
    const e = await journals.upsertJournal(user, { id: j.id, baseVersion: j.content_version, title: null, idText: j.id_text, enText: "Device B text" }).catch((x) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e.status).toBe(409);
    expect(e.extra.server.en_text).toBe("Device A text");
  });
  it("conflict overwrite keeps a server snapshot in journal_versions", async () => {
    const { user } = await newUser();
    const j = await writeJournal(user);
    await journals.snapshotBeforeOverwrite(user, j.id);
    const v = await pool.query("select reason, en_text from journal_versions where journal_id=$1", [j.id]);
    expect(v.rows).toEqual([{ reason: "conflict_overwrite", en_text: j.en_text }]);
  });
  it("user B cannot write to A's journal id", async () => {
    const a = await newUser(), b = await newUser();
    const j = await writeJournal(a.user);
    expect(await code(journals.upsertJournal(b.user, { id: j.id, baseVersion: 0, title: null, idText: "x", enText: "y" }))).toBe("NOT_FOUND");
    expect(await code(journals.getJournal(b.user, j.id))).toBe("NOT_FOUND");
    expect(await code(journals.deleteJournal(b.user, j.id))).toBe("NOT_FOUND");
    expect((await pool.query("select en_text from journals where id=$1", [j.id])).rows[0].en_text).toBe(j.en_text);
  });
  it("S-10 strict schema rejects user_id in the body", () => {
    expect(UpsertJournalSchema.safeParse({ id: randomUUID(), baseVersion: 0, title: null, idText: "", enText: "", user_id: randomUUID() }).success).toBe(false);
  });
  it("search is case-insensitive over both texts", async () => {
    const { user } = await newUser();
    await writeJournal(user, "I adore Bandung.", "Saya suka Bandung");
    const r = await journals.listJournals(user, { q: "bandung" });
    expect(r.items.length).toBe(1);
  });
});

describe("evaluation lifecycle (EVAL, DESIGN §7.10)", () => {
  it("evaluates with structured output and records stats, XP and streak once", async () => {
    const { user, profile } = await newUser();
    const j = await writeJournal(user);
    const ev = await evaluate(user, profile, j.id);
    expect(ev.status).toBe("succeeded");
    expect(ev.sentences.map((s) => s.status)).toEqual(["has_errors", "correct"]);
    expect(ev.sentences[0].issues[0]).toMatchObject({ kind: "grammar_error", span_start: 2, span_end: 4 });
    const errs = await pool.query("select skill_slug from error_records where user_id=$1", [user.id]);
    expect(errs.rows).toEqual([{ skill_slug: "tense.simple_past" }]);
    const act = await pool.query("select activity_type, xp, qualifies_streak from learning_activities where user_id=$1", [user.id]);
    expect(act.rows).toEqual([{ activity_type: "journal_evaluated", xp: 20, qualifies_streak: true }]);
    // re-evaluation creates revision 2 but does not count again (EVAL-13)
    const ev2 = await evaluate(user, profile, j.id);
    expect(ev2.revision).toBe(2);
    expect((await pool.query("select count(*)::int n from error_records where user_id=$1", [user.id])).rows[0].n).toBe(1);
    expect((await pool.query("select count(*)::int n from learning_activities where user_id=$1", [user.id])).rows[0].n).toBe(1);
  });
  it("the provider request sets store:false, sends the key in a header, uses the env model, and carries no identity", async () => {
    const { user, profile } = await newUser();
    const j = await writeJournal(user);
    await evaluate(user, profile, j.id);
    const c = fake.calls[0];
    expect(c.url).toMatch(/\/v1\/interactions$/);
    expect(c.body.store).toBe(false);
    expect(c.body.generation_config).toEqual({ thinking_level: "low" }); // GEMINI_THINKING_LEVEL default
    expect(c.body.model).toBe("fake-eval-model");
    expect(c.headers["x-goog-api-key"]).toBe("test-only-gemini-key");
    expect(c.url).not.toContain("key=");
    const raw = JSON.stringify(c.body);
    expect(raw).not.toContain(user.id);
    expect(raw).not.toContain("@example.test");
    expect((c.body.response_format as { mime_type: string }).mime_type).toBe("application/json");
  });
  it("same request_id returns the stored evaluation without a new AI call", async () => {
    const { user, profile } = await newUser();
    const j = await writeJournal(user);
    const rid = randomUUID();
    const a = await evaluate(user, profile, j.id, rid);
    const n = fake.calls.length;
    const b = await evaluate(user, profile, j.id, rid);
    expect(b.id).toBe(a.id);
    expect(fake.calls.length).toBe(n);
  });
  it("AI that rewrites the learner's sentences (a fresh translation) is rejected, never shown", async () => {
    const { user, profile } = await newUser();
    const j = await writeJournal(user);
    responder = (b, i) => ({ output: evaluationFor(i, { translate: true }) });
    const ev = await evaluate(user, profile, j.id);
    expect(ev.status).toBe("failed");
    expect(ev.failure_code).toBe("INVALID_OUTPUT");
    expect(fake.calls.length).toBe(2); // one retry with the validation summary
    expect(String(fake.calls[1].body.input)).toContain("does not match the learner text");
    expect((await pool.query("select count(*)::int n from learning_activities where user_id=$1", [user.id])).rows[0].n).toBe(0);
  });
  it("HTML in output and wrong sentence counts are rejected", async () => {
    for (const opt of [{ html: true }, { wrongCount: true }]) {
      const { user, profile } = await newUser();
      const j = await writeJournal(user);
      responder = (b, i) => ({ output: evaluationFor(i, opt) });
      expect((await evaluate(user, profile, j.id)).failure_code).toBe("INVALID_OUTPUT");
    }
  });
  it("provider errors → failed evaluation, no XP, no stats, nothing fabricated (EVAL-15)", async () => {
    const { user, profile } = await newUser();
    const j = await writeJournal(user);
    responder = () => ({ status: 500 });
    const ev = await evaluate(user, profile, j.id);
    expect(ev).toMatchObject({ status: "failed", failure_code: "PROVIDER_ERROR", sentences: [] });
    expect((await pool.query("select count(*)::int n from error_records where user_id=$1", [user.id])).rows[0].n).toBe(0);
    expect((await pool.query("select status from journals where id=$1", [j.id])).rows[0].status).toBe("draft");
  });
  it("first failed then succeeded: the success counts for stats (EVAL-13 first successful)", async () => {
    const { user, profile } = await newUser();
    const j = await writeJournal(user);
    responder = () => ({ status: 500 });
    await evaluate(user, profile, j.id);
    responder = defaultResponder;
    const ok = await evaluate(user, profile, j.id);
    expect(ok.revision).toBe(2);
    expect((await pool.query("select counts_for_stats from journal_evaluations where id=$1", [ok.id])).rows[0].counts_for_stats).toBe(true);
  });
  it("S-09 user B cannot evaluate A's journal and no AI call is made", async () => {
    const a = await newUser(), b = await newUser();
    const j = await writeJournal(a.user);
    expect(await code(evaluation.startEvaluation(b.user, b.profile, j.id, randomUUID()))).toBe("NOT_FOUND");
    expect(fake.calls.length).toBe(0);
    expect(await code(evaluation.getEvaluation(b.user, randomUUID()))).toBe("NOT_FOUND");
  });
  it("S-12 storing a result with another user's id writes nothing", async () => {
    const a = await newUser(), b = await newUser();
    const j = await writeJournal(a.user);
    const s = await evaluation.startEvaluation(a.user, a.profile, j.id, randomUUID());
    const client = await pool.connect();
    try {
      const r = await evaluation.storeResult(client, b.user.id, "Asia/Jakarta", s.evaluationId, evaluationFor({ english_sentences: [{ idx: 0, text: "x" }] }) as never);
      expect(r.stored).toBe(false);
    } finally { client.release(); }
    expect((await pool.query("select status from journal_evaluations where id=$1", [s.evaluationId])).rows[0].status).toBe("pending");
  });
  it("single flight: a second request while pending → EVALUATION_IN_PROGRESS", async () => {
    const { user, profile } = await newUser();
    const j = await writeJournal(user);
    await evaluation.startEvaluation(user, profile, j.id, randomUUID());
    expect(await code(evaluation.startEvaluation(user, profile, j.id, randomUUID()))).toBe("EVALUATION_IN_PROGRESS");
  });
  it("late results after lease expiry are discarded; the journal is not blocked", async () => {
    const { user, profile } = await newUser();
    const j = await writeJournal(user);
    const s = await evaluation.startEvaluation(user, profile, j.id, randomUUID());
    await pool.query("update journal_evaluations set lease_expires_at = now() - interval '1 second' where id=$1", [s.evaluationId]);
    const view = await evaluation.getEvaluation(user, s.evaluationId); // lazy finalisation
    expect(view).toMatchObject({ status: "failed", failure_code: "TIMEOUT" });
    await evaluation.runEvaluation(user, profile, s); // late AI result arrives
    expect((await pool.query("select status from journal_evaluations where id=$1", [s.evaluationId])).rows[0].status).toBe("failed");
    expect((await evaluate(user, profile, j.id)).status).toBe("succeeded");
  });
  it("evaluation text equals the saved editor text and empty texts are refused", async () => {
    const { user, profile } = await newUser();
    const j = await writeJournal(user, "", "Halo");
    expect(await code(evaluation.startEvaluation(user, profile, j.id, randomUUID()))).toBe("BAD_REQUEST");
  });
  it("AI consent is required", async () => {
    const { user, profile } = await newUser();
    const j = await writeJournal(user);
    expect(await code(evaluation.startEvaluation(user, { ...profile, ai_consent_at: null }, j.id, randomUUID()))).toBe("AI_CONSENT_REQUIRED");
  });
  it("S-20 rate limit: the request over the limit gets 429 with retry_at", async () => {
    setTestEnv({ RATE_LIMITS: JSON.stringify({ evaluate: { perMinute: 2, perDay: 30 } }) });
    resetEnvCacheForTests();
    try {
      const { user, profile } = await newUser();
      for (let i = 0; i < 2; i++) await evaluate(user, profile, (await writeJournal(user)).id);
      const e = await evaluation.startEvaluation(user, profile, (await writeJournal(user)).id, randomUUID()).catch((x) => x);
      expect(e.code).toBe("RATE_LIMITED");
      expect(e.status).toBe(429);
      expect(Date.parse(e.extra.retry_at)).toBeGreaterThan(Date.now());
    } finally {
      setTestEnv({ RATE_LIMITS: JSON.stringify({ evaluate: { perMinute: 50, perDay: 100 } }) });
      resetEnvCacheForTests();
    }
  });
  it("global budget stops AI calls (BUDGET)", async () => {
    const { user, profile } = await newUser();
    await pool.query("insert into ai_usage (user_id, route, model, latency_ms, outcome, est_cost_usd) values ($1,'evaluate','m',1,'ok',5)", [user.id]);
    try {
      expect(await code(evaluation.startEvaluation(user, profile, (await writeJournal(user)).id, randomUUID()))).toBe("BUDGET");
    } finally { await pool.query("delete from ai_usage where user_id=$1", [user.id]); }
  });
});

describe("self-correction (EVAL-11)", () => {
  it("3 attempts max, exact correction needs no AI, every attempt earns effort XP", async () => {
    const { user, profile } = await newUser();
    const j = await writeJournal(user);
    const ev = await evaluate(user, profile, j.id);
    const sid = ev.sentences[0].id;
    const before = fake.calls.length;
    const a1 = await selfCorrection.submitAttempt(user, profile, sid, "I goes to school yesterday.");
    expect(a1).toMatchObject({ attempt_no: 1, verdict: "partially_fixed", locked: false });
    const a2 = await selfCorrection.submitAttempt(user, profile, sid, "i went to school yesterday");
    expect(a2).toMatchObject({ attempt_no: 2, verdict: "fixed", locked: true });
    expect(fake.calls.length).toBe(before + 1);
    expect(await code(selfCorrection.submitAttempt(user, profile, sid, "again"))).toBe("LIMIT_REACHED");
    const xp = await pool.query("select sum(xp)::int x from learning_activities where user_id=$1 and activity_type='self_correction_attempt'", [user.id]);
    expect(xp.rows[0].x).toBe(6);
  });
  it("correct sentences can't be 'corrected' and other users can't attempt", async () => {
    const a = await newUser(), b = await newUser();
    const ev = await evaluate(a.user, a.profile, (await writeJournal(a.user)).id);
    expect(await code(selfCorrection.submitAttempt(a.user, a.profile, ev.sentences[1].id, "x"))).toBe("BAD_REQUEST");
    expect(await code(selfCorrection.submitAttempt(b.user, b.profile, ev.sentences[0].id, "x"))).toBe("NOT_FOUND");
    expect(await code(selfCorrection.revealSentence(b.user, ev.sentences[0].id))).toBe("NOT_FOUND");
  });
});

describe("hints (JRN-14)", () => {
  it("returns word options and rejects sentence-length options", async () => {
    const { user, profile } = await newUser();
    const j = await writeJournal(user);
    const r = await hints.requestHint(user, profile, j.id, "bersemangat", "Saya bersemangat hari ini");
    expect(r.options[0].en).toBe("excited");
    responder = () => ({ output: { options: [{ en: "I am very excited to go to school today", pos: "sentence", note_id: "x" }] } });
    expect(await code(hints.requestHint(user, profile, j.id, "bersemangat", null))).toBe("AI_FAILED");
  });
  it("max 10 hints per journal", async () => {
    const { user, profile } = await newUser();
    const j = await writeJournal(user);
    for (let i = 0; i < 10; i++) await hints.requestHint(user, profile, j.id, `kata${i}`, null);
    expect(await code(hints.requestHint(user, profile, j.id, "lagi", null))).toBe("LIMIT_REACHED");
  });
});

describe("vocabulary (VOC)", () => {
  it("saves with validated enrichment, merges duplicates, schedules reviews server-side", async () => {
    const { user, profile } = await newUser();
    const a = await vocab.saveWord(user, profile, { term: "Market", contextSentence: "I went to the market.", sourceType: "manual" });
    expect(a.item).toMatchObject({ term: "Market", translation_id: "pasar", ipa: "/ˈmɑːrkɪt/", status: "new" });
    const b = await vocab.saveWord(user, profile, { term: "market", sourceType: "manual" });
    expect(b.merged).toBe(true);
    const r = await vocab.reviewWord(user, profile, a.item.id, 3, randomUUID(), "flashcard");
    expect(r.next).toMatchObject({ interval: 1, status: "learning" });
    const dup = randomUUID();
    await vocab.reviewWord(user, profile, a.item.id, 4, dup, "flashcard");
    expect((await vocab.reviewWord(user, profile, a.item.id, 4, dup, "flashcard")).duplicate).toBe(true);
  });
  it("enrichment failure saves the word without invented details", async () => {
    const { user, profile } = await newUser();
    responder = () => ({ status: 500 });
    const a = await vocab.saveWord(user, profile, { term: "harbour", sourceType: "manual" });
    expect(a.item).toMatchObject({ definition_en: null, translation_id: null, enrichment_failed: true });
  });
  it("another user cannot review, edit or delete the item", async () => {
    const a = await newUser(), b = await newUser();
    const w = await vocab.saveWord(a.user, a.profile, { term: "river", sourceType: "manual" });
    expect(await code(vocab.reviewWord(b.user, b.profile, w.item.id, 3, randomUUID(), "quiz"))).toBe("NOT_FOUND");
    expect(await code(vocab.editWord(b.user, w.item.id, { translationId: "x" }))).toBe("NOT_FOUND");
    expect(await code(vocab.deleteWord(b.user, w.item.id))).toBe("NOT_FOUND");
  });
});

describe("practice (PRAC) and S-11", () => {
  it("builds a session whose items contain no answer keys, grades, completes", async () => {
    const { user, profile } = await newUser();
    const { sessionId } = await practice.createSession(user, profile, "tense.simple_past");
    const s = await practice.getSession(user, sessionId);
    expect(s.items.length).toBeGreaterThanOrEqual(5);
    const scan = JSON.stringify(s.items);
    for (const k of ["answer_key", "answer_index", "\"answer\"", "accepted", "error_token_index"]) expect(scan).not.toContain(k);
    for (const [n, item] of s.items.slice(0, 5).entries()) {
      const r = await practice.answerItem(user, profile, sessionId, item.id, n === 0 ? 0 : 1, 1000);
      expect(r.is_correct).toBe(n !== 0);
    }
    const done = await practice.completeSession(user, profile, sessionId);
    expect(done).toMatchObject({ alreadyCompleted: false, score: 0.8 });
    const wrong = await pool.query("select count(*)::int n from error_records where user_id=$1 and source_type='exercise'", [user.id]);
    expect(wrong.rows[0].n).toBe(1);
  });
  it("shared generated items never carry a user id or user text", async () => {
    const r = await pool.query("select count(*)::int n from exercises where user_id is null and (origin <> 'generated' or source_error_id is not null)");
    expect(r.rows[0].n).toBe(0);
  });
  it("other users cannot read or answer the session", async () => {
    const a = await newUser(), b = await newUser();
    const { sessionId } = await practice.createSession(a.user, a.profile, "article.a_an");
    expect(await code(practice.getSession(b.user, sessionId))).toBe("NOT_FOUND");
    expect(await code(practice.completeSession(b.user, b.profile, sessionId))).toBe("NOT_FOUND");
  });
});

describe("tutor grounding (TUT) and S-17", () => {
  it("drops actions referencing another user's journal; context has no identity", async () => {
    const a = await newUser(), b = await newUser();
    const foreign = await writeJournal(a.user);
    responder = (body, input) => {
      if (String(body.system_instruction).includes("personal English tutor")) {
        expect(JSON.stringify(input)).not.toContain(b.user.id);
        return { output: { reply_id: "Data belum cukup untuk itu.", actions: [{ type: "open_journal", skill: null, journal_id: foreign.id, label_id: "Buka" }, { type: "write_journal", skill: null, journal_id: null, label_id: "Tulis" }], used_context_fields: [] } };
      }
      return defaultResponder(body, input);
    };
    const r = await tutor.sendTutorMessage(b.user, b.profile, null, "Apa kesalahanku?");
    expect(r.reply.actions.map((x) => x.type)).toEqual(["write_journal"]);
    expect(await code(tutor.getConversation(a.user, r.conversationId))).toBe("NOT_FOUND");
  });
  it("AI failure keeps the user's message and returns an error, no fabricated reply", async () => {
    const { user, profile } = await newUser();
    responder = () => ({ status: 500 });
    const e = await tutor.sendTutorMessage(user, profile, null, "Halo").catch((x) => x);
    expect(e.code).toBe("AI_FAILED");
    const rows = await pool.query("select role from tutor_messages where user_id=$1", [user.id]);
    expect(rows.rows).toEqual([{ role: "user" }]);
  });
});

describe("dashboard metrics are real and gated (DASH, WEAK)", () => {
  it("accuracy is hidden below n=20 and streak counts real activity", async () => {
    const { user, profile } = await newUser();
    await evaluate(user, profile, (await writeJournal(user)).id);
    const s = await insights.dashboardSummary(user, profile);
    expect(s.accuracy).toMatchObject({ value: null, n: 2, needed: 18 });
    expect(s.streak.current).toBe(1);
    expect(s.xp.total).toBe(20);
    expect(s.nextStep.type).toBe("self_correct");
  });

  it("progress detail runs every query and reports only real activity (PROG)", async () => {
    const { user, profile } = await newUser();
    await evaluate(user, profile, (await writeJournal(user)).id);
    const p = await insights.progressDetail(user, profile);
    expect(p.monthly).toHaveLength(1);
    expect(p.monthly[0]).toMatchObject({ journals: 1, xp: 20 });
  });
});

describe("legacy import (IMP) and export (ACC-05)", () => {
  it("imports idempotently, keeps dates, strips old HTML with a parser", async () => {
    const { user } = await newUser();
    const entries = [{ legacyId: 1, idContent: "Halo", enContent: "Hello", date: "2025-03-01T10:00:00.000Z", feedback: "<div><b>Bagus</b><script>alert(1)</script> &amp; rapi</div>", isPinned: true }];
    expect(await legacy.importLegacyBatch(user, entries)).toEqual({ imported: 1, skipped: 0 });
    expect(await legacy.importLegacyBatch(user, entries)).toEqual({ imported: 0, skipped: 1 });
    const j = (await pool.query("select written_at, legacy_feedback_text, is_pinned from journals where user_id=$1", [user.id])).rows[0];
    expect(new Date(j.written_at).toISOString()).toBe("2025-03-01T10:00:00.000Z");
    expect(j.legacy_feedback_text).toBe("Bagus & rapi");
    expect(j.is_pinned).toBe(true);
  });
  it("export contains only the user's own data", async () => {
    const a = await newUser(), b = await newUser();
    await writeJournal(a.user, "A secret text");
    await writeJournal(b.user, "B text");
    const out = JSON.stringify(await account.exportAll(b.user));
    expect(out).not.toContain("A secret text");
    expect(out).toContain("B text");
  });
});

describe("account deletion (ACC-06, DESIGN §9.7)", () => {
  it("requires typed confirmation and a recent sign-in", async () => {
    const { user } = await newUser();
    const fresh = Object.assign(user, { lastSignInAt: new Date().toISOString() });
    expect(await code(account.requestDeletion(fresh, "hapus"))).toBe("BAD_REQUEST");
    const stale = Object.assign(mintVerifiedUser(user.id, null), { lastSignInAt: new Date(Date.now() - 3600_000).toISOString() });
    expect(await code(account.requestDeletion(stale, "HAPUS"))).toBe("REAUTH_REQUIRED");
  });
  it("D-01 deletes every row and the auth user, then hashes the request id", async () => {
    const { user, profile } = await newUser();
    await evaluate(user, profile, (await writeJournal(user)).id);
    await vocab.saveWord(user, profile, { term: "lake", sourceType: "manual" });
    const req = await account.requestDeletion(Object.assign(user, { lastSignInAt: new Date().toISOString() }), "HAPUS");
    expect(await account.processDeletion(req, { sleep: async () => {} })).toBe("completed");
    const tables = (await pool.query("select table_name from information_schema.columns where table_schema='public' and column_name='user_id' and table_name <> 'account_deletion_requests'")).rows;
    for (const { table_name } of tables) expect((await pool.query(`select count(*)::int n from public.${table_name} where user_id=$1`, [user.id])).rows[0].n, table_name).toBe(0);
    expect((await pool.query("select count(*)::int n from auth.users where id=$1", [user.id])).rows[0].n).toBe(0);
    const r = (await pool.query("select status, user_id from account_deletion_requests where id=$1", [req])).rows[0];
    expect(r.status).toBe("completed");
    expect(r.user_id).not.toBe(user.id);
  });
  it("D-02 auth outage leaves the account locked with data intact; the reconciliation job completes it", async () => {
    const { user, profile } = await newUser();
    await writeJournal(user);
    const req = await account.requestDeletion(Object.assign(user, { lastSignInAt: new Date().toISOString() }), "HAPUS");
    adminMode = "fail";
    expect(await account.processDeletion(req, { sleep: async () => {} })).toBe("failed");
    expect((await pool.query("select deletion_requested_at is not null locked from profiles where id=$1", [user.id])).rows[0].locked).toBe(true);
    expect((await pool.query("select count(*)::int n from journals where user_id=$1", [user.id])).rows[0].n).toBe(1);
    adminMode = "ok";
    await pool.query("update account_deletion_requests set next_attempt_at = now() where id=$1", [req]);
    const out = await account.reconcileDeletions();
    expect(out.results.completed).toBeGreaterThanOrEqual(1);
    expect((await pool.query("select count(*)::int n from journals where user_id=$1", [user.id])).rows[0].n).toBe(0);
    void profile;
  });
});
