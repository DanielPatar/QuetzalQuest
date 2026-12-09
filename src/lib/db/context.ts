import "server-only";
import type pg from "pg";
import type { VerifiedUser } from "@/lib/auth/verified-user";
import { getPool } from "./pool";

export type Db = Pick<pg.PoolClient, "query">;

/**
 * User context (DESIGN §6.3.1): one transaction, role switched to `authenticated` and the verified
 * user id placed in request.jwt.claims, so every statement is subject to RLS.
 */
export async function withUser<T>(user: VerifiedUser, fn: (db: Db) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("begin");
    await client.query("set local role authenticated");
    await client.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: user.id, role: "authenticated" }),
    ]);
    const out = await fn(client);
    await client.query("commit");
    return out;
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/**
 * System context (DESIGN §6.3.6): runs as the table owner (RLS not forced). Every statement MUST
 * constrain user_id = $verified and re-load referenced parents with that constraint first.
 * Only server modules under src/lib/server/ may call this; a test greps for violations.
 */
export async function withSystem<T>(user: VerifiedUser, fn: (db: Db, userId: string) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("begin");
    const out = await fn(client, user.id);
    await client.query("commit");
    return out;
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/** Operations that are not on behalf of a user (cron, health). No user data may be returned. */
export async function withMaintenance<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("begin");
    const out = await fn(client);
    await client.query("commit");
    return out;
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
