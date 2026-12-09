import { route, readJson } from "@/lib/http/handler";
import { requireUser } from "@/lib/auth/session";
import { importLegacyBatch, LegacyBatchSchema } from "@/lib/server/legacy-import";
import { withSystem } from "@/lib/db/context";
import { consumeRateLimit } from "@/lib/server/limits";

export const POST = route("import.legacy", async (req) => {
  const { user, profile } = await requireUser();
  const b = await readJson(req, LegacyBatchSchema, 512 * 1024);
  await withSystem(user, (db, uid) => consumeRateLimit(db, uid, "import", profile.timezone));
  return importLegacyBatch(user, b.entries);
});
