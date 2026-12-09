import { inject } from "vitest";
import pg from "pg";
import { randomUUID } from "node:crypto";

export function testPool() {
  return new pg.Pool({ connectionString: inject("databaseUrl" as never) as unknown as string, max: 4 });
}

export async function createUser(pool: pg.Pool, opts: { onboard?: boolean; tz?: string } = {}) {
  const id = randomUUID();
  await pool.query("insert into auth.users (id, email) values ($1, $2)", [id, `${id.slice(0, 8)}@example.test`]);
  if (opts.onboard !== false) {
    await pool.query(
      "insert into public.profiles (id, self_reported_level, timezone, ai_consent_at, onboarded_at) values ($1,'B1',$2, now(), now())",
      [id, opts.tz ?? "Asia/Jakarta"],
    );
  }
  return id;
}

/** Run SQL as the given user under RLS, exactly like withUser() does. */
export async function asUser<T>(pool: pg.Pool, userId: string | null, fn: (c: pg.PoolClient) => Promise<T>, role = "authenticated") {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query(`set local role ${role}`);
    if (userId) await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: userId, role })]);
    const r = await fn(c);
    await c.query("rollback");
    return r;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
