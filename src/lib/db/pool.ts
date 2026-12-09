import "server-only";
import pg from "pg";
import { env } from "@/lib/env";

let pool: pg.Pool | null = null;

/** One small pool per server instance. Use the Supabase transaction pooler URL (DESIGN §10). */
export function getPool(): pg.Pool {
  if (pool) return pool;
  const e = env();
  pool = new pg.Pool({
    connectionString: e.DATABASE_URL,
    max: e.DB_POOL_MAX,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 15_000,
  });
  pool.on("error", () => {
    /* idle client error: pool discards it; never log connection details */
  });
  return pool;
}

export function setPoolForTests(p: pg.Pool | null) {
  pool = p;
}
