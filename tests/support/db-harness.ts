/* Test harness: embedded PostgreSQL 17 + Supabase shim + real migrations. Test-only code. */
import EmbeddedPostgres from "embedded-postgres";
import { readFileSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import pg from "pg";

const ROOT = path.resolve(import.meta.dirname, "../..");

export async function applySchema(client: pg.Client) {
  await client.query(readFileSync(path.join(ROOT, "tests/support/supabase-shim.sql"), "utf8"));
  const dir = path.join(ROOT, "supabase/migrations");
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    await client.query(readFileSync(path.join(dir, f), "utf8"));
  }
}

export async function startTestDatabase(port: number) {
  const dataDir = `/tmp/qq-pg-${port}`;
  rmSync(dataDir, { recursive: true, force: true });
  const server = new EmbeddedPostgres({
    databaseDir: dataDir, user: "postgres", password: "test-only-password", port, persistent: false,
    onLog: () => {}, onError: () => {},
  });
  await server.initialise();
  await server.start();
  await server.createDatabase("qq_test");
  const url = `postgres://postgres:test-only-password@127.0.0.1:${port}/qq_test`;
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  await applySchema(client);
  await client.end();
  return { url, stop: () => server.stop() };
}
