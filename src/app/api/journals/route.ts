import { route, readJson } from "@/lib/http/handler";
import { requireUser } from "@/lib/auth/session";
import { UpsertJournalSchema } from "@/lib/validation/journal";
import { upsertJournal, snapshotBeforeOverwrite, maybePeriodicSnapshot } from "@/lib/server/journals";

/** Autosave / create with compare-and-swap (DESIGN §5.6.2). 409 returns the server copy. */
export const POST = route("journals.upsert", async (req) => {
  const { user } = await requireUser();
  const body = await readJson(req, UpsertJournalSchema);
  if (body.reason === "conflict_overwrite") await snapshotBeforeOverwrite(user, body.id);
  const r = await upsertJournal(user, body);
  if (!r.created) await maybePeriodicSnapshot(user, body.id);
  return { journal: r.journal, created: r.created };
});
