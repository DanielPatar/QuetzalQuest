import "server-only";
import type { VerifiedUser } from "@/lib/auth/verified-user";
import { withUser, withSystem, type Db } from "@/lib/db/context";
import { ApiError, notFound } from "@/lib/http/errors";
import type { UpsertJournal } from "@/lib/validation/journal";
import { z } from "zod";
import type { ListJournalsSchema } from "@/lib/validation/journal";

export type JournalRow = {
  id: string; title: string | null; id_text: string; en_text: string; status: "draft" | "evaluated"; archived_at: string | null;
  is_pinned: boolean; category_id: string | null; prompt_id: string | null; difficulty: string | null; written_at: string;
  updated_at: string; id_word_count: number; en_word_count: number; content_version: number; legacy_feedback_text: string | null;
};
const COLS = "id, title, id_text, en_text, status, archived_at, is_pinned, category_id, prompt_id, difficulty, written_at, updated_at, id_word_count, en_word_count, content_version, legacy_feedback_text";

async function snapshot(db: Db, userId: string, journalId: string, reason: "conflict_overwrite" | "pre_evaluation" | "periodic") {
  await db.query(
    `insert into journal_versions (user_id, journal_id, content_version, title, id_text, en_text, reason)
     select user_id, id, content_version, title, id_text, en_text, $3 from journals where id = $2 and user_id = $1`, [userId, journalId, reason]);
  await db.query(
    `delete from journal_versions where user_id = $1 and journal_id = $2 and id not in (
       select id from journal_versions where user_id = $1 and journal_id = $2 order by created_at desc limit 20)`, [userId, journalId]);
}
export { snapshot as snapshotJournal };

/**
 * Idempotent create + compare-and-swap update (DESIGN §5.6.2). Returns the new content_version or a
 * 409 with the server copy. User-context writes (RLS); snapshots are system writes in the same request.
 */
export async function upsertJournal(user: VerifiedUser, p: UpsertJournal): Promise<{ journal: JournalRow; created: boolean }> {
  const res = await withUser(user, async (db) => {
    const existing = (await db.query<JournalRow>(`select ${COLS} from journals where id = $1`, [p.id])).rows[0];
    if (!existing) {
      // a UUID owned by someone else looks exactly like "does not exist" under RLS; the insert then fails on the PK
      try {
        const r = await db.query<JournalRow>(
          `insert into journals (id, title, id_text, en_text, category_id, prompt_id, difficulty) values ($1,$2,$3,$4,$5,$6,$7) returning ${COLS}`,
          [p.id, p.title, p.idText, p.enText, p.categoryId ?? null, p.promptId ?? null, p.difficulty ?? null]);
        return { journal: r.rows[0], created: true, conflict: null as JournalRow | null, snap: false };
      } catch (e) {
        const code = (e as { code?: string }).code;
        if (code === "23505") throw notFound();
        if (code === "23503") throw new ApiError("BAD_REQUEST", 400, { details: "category" });
        throw e;
      }
    }
    if (p.baseVersion === 0 || existing.content_version !== p.baseVersion) {
      const same = existing.id_text === p.idText && existing.en_text === p.enText && (existing.title ?? null) === (p.title ?? null);
      if (same) return { journal: existing, created: false, conflict: null, snap: false };
      return { journal: existing, created: false, conflict: existing, snap: false };
    }
    try {
      const r = await db.query<JournalRow>(
        `update journals set title=$2, id_text=$3, en_text=$4,
           category_id = case when $5::boolean then $6::uuid else category_id end,
           prompt_id = case when $7::boolean then $8::uuid else prompt_id end,
           difficulty = case when $9::boolean then $10 else difficulty end
         where id=$1 and content_version=$11 returning ${COLS}`,
        [p.id, p.title, p.idText, p.enText, p.categoryId !== undefined, p.categoryId ?? null, p.promptId !== undefined, p.promptId ?? null,
          p.difficulty !== undefined, p.difficulty ?? null, p.baseVersion]);
      if (!r.rows[0]) {
        const now = (await db.query<JournalRow>(`select ${COLS} from journals where id = $1`, [p.id])).rows[0];
        return { journal: now, created: false, conflict: now, snap: false };
      }
      return { journal: r.rows[0], created: false, conflict: null, snap: p.reason === "conflict_overwrite" };
    } catch (e) {
      if ((e as { code?: string }).code === "23503") throw new ApiError("BAD_REQUEST", 400, { details: "category" });
      throw e;
    }
  });
  if (res.conflict) throw new ApiError("CONFLICT", 409, { server: res.conflict });
  return { journal: res.journal, created: res.created };
}

/** Before a conflict overwrite, keep the server copy (DESIGN §5.6.4). */
export async function snapshotBeforeOverwrite(user: VerifiedUser, journalId: string) {
  await withSystem(user, async (db, uid) => {
    const own = await db.query("select 1 from journals where id=$1 and user_id=$2", [journalId, uid]);
    if (!own.rowCount) throw notFound();
    await snapshot(db, uid, journalId, "conflict_overwrite");
  });
}

/** Periodic snapshot at most once per 10 minutes of editing. */
export async function maybePeriodicSnapshot(user: VerifiedUser, journalId: string) {
  await withSystem(user, async (db, uid) => {
    const r = await db.query(
      `select 1 from journal_versions where user_id=$1 and journal_id=$2 and created_at > now() - interval '10 minutes' limit 1`, [uid, journalId]);
    if (r.rowCount) return;
    const own = await db.query("select 1 from journals where id=$1 and user_id=$2", [journalId, uid]);
    if (own.rowCount) await snapshot(db, uid, journalId, "periodic");
  });
}

export async function getJournal(user: VerifiedUser, id: string): Promise<JournalRow> {
  const r = await withUser(user, (db) => db.query<JournalRow>(`select ${COLS} from journals where id = $1`, [id]));
  if (!r.rows[0]) throw notFound();
  return r.rows[0];
}

export async function setJournalFlags(user: VerifiedUser, id: string, f: { isPinned?: boolean; archived?: boolean; categoryId?: string | null }) {
  const r = await withUser(user, (db) => db.query(
    `update journals set is_pinned = coalesce($2, is_pinned),
       archived_at = case when $3::boolean is null then archived_at when $3 then coalesce(archived_at, now()) else null end,
       category_id = case when $4::boolean then $5::uuid else category_id end
     where id = $1 returning id`, [id, f.isPinned ?? null, f.archived ?? null, f.categoryId !== undefined, f.categoryId ?? null]).catch((e) => {
    if ((e as { code?: string }).code === "23503") throw new ApiError("BAD_REQUEST", 400, { details: "category" });
    throw e;
  }));
  if (!r.rowCount) throw notFound();
}

/** Hard delete (JRN-13c). Cascades evaluations, errors, hints, versions; ledger rows lose their link. */
export async function deleteJournal(user: VerifiedUser, id: string) {
  await withSystem(user, async (db, uid) => {
    const own = await db.query("select 1 from journals where id=$1 and user_id=$2", [id, uid]);
    if (!own.rowCount) throw notFound();
    await db.query("update learning_activities set source_id = null where user_id=$1 and source_id=$2", [uid, id]);
    await db.query("update vocabulary_items set source_id = null where user_id=$1 and source_id=$2", [uid, id]);
    await db.query("delete from journals where id=$1 and user_id=$2", [id, uid]);
  });
}

export type JournalListItem = Pick<JournalRow, "id" | "title" | "status" | "archived_at" | "is_pinned" | "category_id" | "difficulty" | "written_at" | "en_word_count" | "id_word_count"> & {
  id_excerpt: string; en_excerpt: string; category_name: string | null; outdated: boolean;
};

export async function listJournals(user: VerifiedUser, f: z.infer<typeof ListJournalsSchema>) {
  const page = f.page ?? 1;
  const where: string[] = [];
  const args: unknown[] = [];
  const add = (sql: string, v: unknown) => { args.push(v); where.push(sql.replace("$?", `$${args.length}`)); };
  if (f.status === "archived") where.push("j.archived_at is not null");
  else {
    where.push("j.archived_at is null");
    if (f.status) add("j.status = $?", f.status);
  }
  if (f.q) {
    args.push(f.q);
    const a = args.length;
    args.push(f.q.replace(/[%_\\]/g, (m) => "\\" + m));
    const b = args.length;
    where.push(`(j.search_tsv @@ plainto_tsquery('simple', $${a}) or j.title ilike '%' || $${b} || '%' or j.id_text ilike '%' || $${b} || '%' or j.en_text ilike '%' || $${b} || '%')`);
  }
  if (f.category) add("j.category_id = $?", f.category);
  if (f.pinned) where.push("j.is_pinned");
  if (f.difficulty) add("j.difficulty = $?", f.difficulty);
  if (f.from) add("j.written_at >= $?::date", f.from);
  if (f.to) add("j.written_at < ($?::date + 1)", f.to);
  args.push(21, (page - 1) * 20);
  const sql = `select j.id, j.title, j.status, j.archived_at, j.is_pinned, j.category_id, j.difficulty, j.written_at, j.en_word_count, j.id_word_count,
      left(j.id_text, 140) id_excerpt, left(j.en_text, 140) en_excerpt, c.name category_name,
      coalesce((select e.content_version < j.content_version from journal_evaluations e where e.journal_id = j.id and e.status='succeeded' order by e.revision desc limit 1), false) outdated
    from journals j left join journal_categories c on c.id = j.category_id
    where ${where.join(" and ")} order by j.is_pinned desc, j.written_at desc limit $${args.length - 1} offset $${args.length}`;
  const r = await withUser(user, (db) => db.query<JournalListItem>(sql, args));
  return { items: r.rows.slice(0, 20), hasMore: r.rows.length > 20, page };
}

export async function listCategories(user: VerifiedUser) {
  return (await withUser(user, (db) => db.query<{ id: string; name: string; is_seed: boolean }>("select id, name, is_seed from journal_categories order by is_seed desc, name"))).rows;
}
export async function createCategory(user: VerifiedUser, name: string) {
  return withUser(user, async (db) => {
    const n = await db.query<{ n: number }>("select count(*)::int n from journal_categories where not is_seed");
    if (n.rows[0].n >= 20) throw new ApiError("LIMIT_REACHED", 422);
    try {
      return (await db.query<{ id: string }>("insert into journal_categories (name) values ($1) returning id", [name.trim()])).rows[0];
    } catch (e) {
      if ((e as { code?: string }).code === "23505") throw new ApiError("CONFLICT", 409);
      throw e;
    }
  });
}
export async function deleteCategory(user: VerifiedUser, id: string) {
  const r = await withUser(user, (db) => db.query("delete from journal_categories where id=$1", [id]));
  if (!r.rowCount) throw notFound();
}
