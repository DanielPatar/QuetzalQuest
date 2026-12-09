import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import type pg from "pg";
import { asUser, createUser, testPool } from "../support/db-client";

let pool: pg.Pool;
let A: string, B: string, journalA: string, categoryA: string;

const SYSTEM_TABLES = ["journal_versions","journal_hints","journal_evaluations","evaluation_sentences","evaluation_issues",
  "self_correction_attempts","sentence_reveals","error_records","learning_activities","vocabulary_items","vocabulary_reviews",
  "practice_sessions","exercise_attempts","speaking_sessions","speaking_turns","tutor_messages","study_plans",
  "user_achievements","user_missions","ai_usage","rate_limit_counters"];

beforeAll(async () => {
  pool = testPool();
  A = await createUser(pool);
  B = await createUser(pool);
  categoryA = (await pool.query("insert into journal_categories (user_id, name) values ($1,'Harian') returning id", [A])).rows[0].id;
  journalA = (await pool.query("insert into journals (user_id, id_text, en_text, category_id) values ($1,'Saya makan','I eat', $2) returning id", [A, categoryA])).rows[0].id;
  (await pool.query(
    "insert into journal_evaluations (user_id, journal_id, request_id, revision, content_version, status, failure_code, schema_version, prompt_version, model) values ($1,$2,$3,1,1,'failed','TIMEOUT','1.0','v1','m') returning id",
    [A, journalA, randomUUID()]));
});
afterAll(async () => { await pool.end(); });

const code = async (p: Promise<unknown>) => { try { await p; return "ok"; } catch (e) { return (e as { code?: string }).code ?? "err"; } };

describe("RLS cross-user isolation (DESIGN §6.3.7)", () => {
  it("S-01 B cannot read A's journal", async () => {
    const rows = await asUser(pool, B, (c) => c.query("select * from journals where id=$1", [journalA]));
    expect(rows.rowCount).toBe(0);
  });
  it("A can read own journal under RLS", async () => {
    const rows = await asUser(pool, A, (c) => c.query("select id from journals where id=$1", [journalA]));
    expect(rows.rowCount).toBe(1);
  });
  it("S-02 B's update of A's journal affects 0 rows", async () => {
    const r = await asUser(pool, B, (c) => c.query("update journals set id_text='x' where id=$1", [journalA]));
    expect(r.rowCount).toBe(0);
  });
  it("S-03 B cannot insert a journal owned by A", async () => {
    // user_id has no INSERT column grant -> permission denied (42501), and RLS would also reject it
    expect(await code(asUser(pool, B, (c) => c.query("insert into journals (user_id, id_text) values ($1,'x')", [A])))).toBe("42501");
  });
  it("B can insert own journal (user_id defaults to auth.uid())", async () => {
    const r = await asUser(pool, B, (c) => c.query("insert into journals (id_text) values ('halo') returning user_id"));
    expect(r.rows[0].user_id).toBe(B);
  });
  it("S-04 B cannot reference A's category (composite FK)", async () => {
    expect(await code(asUser(pool, B, (c) => c.query("insert into journals (id_text, category_id) values ('x',$1)", [categoryA])))).toBe("23503");
  });
  it("S-05 B cannot write any system-derived table", async () => {
    for (const t of SYSTEM_TABLES) {
      expect(await code(asUser(pool, B, (c) => c.query(`delete from public.${t}`))), t).toBe("42501");
      expect(await code(asUser(pool, B, (c) => c.query(`update public.${t} set user_id = user_id`))), t).toBe("42501");
    }
  });
  it("S-05b A cannot read A's own rows written to other users and B sees nothing of A in system tables", async () => {
    const r = await asUser(pool, B, (c) => c.query("select count(*)::int n from journal_evaluations"));
    expect(r.rows[0].n).toBe(0);
  });
  it("S-06/S-07 anon has no access to any app table", async () => {
    const tables = (await pool.query("select tablename from pg_tables where schemaname='public'")).rows.map((r) => r.tablename);
    for (const t of tables) {
      expect(await code(asUser(pool, null, (c) => c.query(`select 1 from public.${t} limit 1`), "anon")), t).toBe("42501");
    }
  });
  it("S-08 authenticated cannot read exercises or deletion requests", async () => {
    expect(await code(asUser(pool, A, (c) => c.query("select * from exercises")))).toBe("42501");
    expect(await code(asUser(pool, A, (c) => c.query("select * from account_deletion_requests")))).toBe("42501");
  });
  it("S-13 protected columns are not updatable by users", async () => {
    expect(await code(asUser(pool, A, (c) => c.query("update profiles set deletion_requested_at = null where id=$1", [A])))).toBe("42501");
    expect(await code(asUser(pool, A, (c) => c.query("update journals set status='evaluated' where id=$1", [journalA])))).toBe("42501");
    expect(await code(asUser(pool, A, (c) => c.query("update journals set content_version=999 where id=$1", [journalA])))).toBe("42501");
    expect(await code(asUser(pool, A, (c) => c.query("update journals set user_id=$2 where id=$1", [journalA, B])))).toBe("42501");
  });
  it("S-14 users cannot forge XP", async () => {
    expect(await code(asUser(pool, A, (c) => c.query(
      "insert into learning_activities (user_id, activity_type, source_key, local_date, xp) values ($1,'journal_evaluated','x',current_date,400)", [A])))).toBe("42501");
  });
  it("content_version and word counts are maintained by the database", async () => {
    const r = await asUser(pool, A, async (c) => {
      await c.query("update journals set en_text='I eat rice every day' where id=$1", [journalA]);
      return c.query("select content_version, en_word_count from journals where id=$1", [journalA]);
    });
    expect(r.rows[0]).toEqual({ content_version: 2, en_word_count: 5 });
  });
});

describe("Catalog lint (S-15, D-04)", () => {
  it("every public table has RLS enabled", async () => {
    const r = await pool.query("select relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity");
    expect(r.rows).toEqual([]);
  });
  it("no SECURITY DEFINER functions in public", async () => {
    const r = await pool.query("select proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef");
    expect(r.rows).toEqual([]);
  });
  it("anon holds no privileges on public tables", async () => {
    const r = await pool.query("select table_name, privilege_type from information_schema.role_table_grants where grantee='anon' and table_schema='public'");
    expect(r.rows).toEqual([]);
  });
  it("D-04 every user_id column cascades to profiles (except deletion requests)", async () => {
    const r = await pool.query(`
      select c.table_name from information_schema.columns c
      where c.table_schema='public' and c.column_name='user_id' and c.table_name <> 'account_deletion_requests'
        and not exists (
          select 1 from pg_constraint k
          join pg_class t on t.oid=k.conrelid join pg_namespace n on n.oid=t.relnamespace
          join pg_attribute a on a.attrelid=k.conrelid and a.attnum = any(k.conkey)
          where n.nspname='public' and t.relname=c.table_name and k.contype='f'
            and k.confrelid='public.profiles'::regclass and a.attname='user_id' and k.confdeltype='c')`);
    expect(r.rows).toEqual([]);
  });
});

describe("Account deletion cascade (D-03)", () => {
  it("deleting the auth user removes all app rows of that user", async () => {
    const U = await createUser(pool);
    const j = (await pool.query("insert into journals (user_id, id_text) values ($1,'x') returning id", [U])).rows[0].id;
    await pool.query("insert into learning_activities (user_id, activity_type, source_key, local_date) values ($1,'journal_evaluated',$2,current_date)", [U, `journal:${j}`]);
    await pool.query("insert into vocabulary_items (user_id, term) values ($1,'apple')", [U]);
    await pool.query("delete from auth.users where id=$1", [U]);
    const tables = (await pool.query("select table_name from information_schema.columns where table_schema='public' and column_name='user_id' and table_name <> 'account_deletion_requests'")).rows;
    for (const { table_name } of tables) {
      const n = (await pool.query(`select count(*)::int n from public.${table_name} where user_id=$1`, [U])).rows[0].n;
      expect(n, table_name).toBe(0);
    }
    expect((await pool.query("select count(*)::int n from profiles where id=$1", [U])).rows[0].n).toBe(0);
  });
});

describe("Evaluation integrity (DESIGN §7.10)", () => {
  it("only one pending evaluation per journal", async () => {
    const ins = () => pool.query(
      "insert into journal_evaluations (user_id, journal_id, request_id, revision, content_version, status, schema_version, prompt_version, model, lease_expires_at) values ($1,$2,$3,(select coalesce(max(revision),0)+1 from journal_evaluations where journal_id=$2),1,'pending','1.0','v1','m', now()+interval '90 s')",
      [A, journalA, randomUUID()]);
    await ins();
    expect(await code(ins())).toBe("23505");
  });
  it("exercises shared rows cannot carry personal links", async () => {
    expect(await code(pool.query(
      "insert into exercises (user_id, skill_slug, type, level, origin, prompt, answer_key, model, prompt_version) values (null,'article.a_an','fill_blank','A1','from_user_sentence','{}','{}','m','v1')"))).toBe("23514");
  });
});
