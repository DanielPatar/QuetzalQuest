import { startTestDatabase } from "./db-harness";

export default async function setup({ provide }: { provide: (k: string, v: string) => void }) {
  const db = await startTestDatabase(54331);
  provide("databaseUrl", db.url);
  return async () => { await db.stop(); };
}
