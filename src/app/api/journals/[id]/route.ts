import { route, readJson, idFrom, assertSameOrigin } from "@/lib/http/handler";
import { requireUser } from "@/lib/auth/session";
import { JournalFlagsSchema } from "@/lib/validation/journal";
import { getJournal, setJournalFlags, deleteJournal } from "@/lib/server/journals";
import { listEvaluations } from "@/lib/server/evaluation";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route("journals.get", async (_req, ctx: Ctx) => {
  const { user } = await requireUser();
  const id = await idFrom(ctx);
  return { journal: await getJournal(user, id), evaluations: await listEvaluations(user, id) };
});

export const PATCH = route("journals.flags", async (req, ctx: Ctx) => {
  const { user } = await requireUser();
  const id = await idFrom(ctx);
  await setJournalFlags(user, id, await readJson(req, JournalFlagsSchema));
  return { ok: true };
});

export const DELETE = route("journals.delete", async (req, ctx: Ctx) => {
  assertSameOrigin(req);
  const { user } = await requireUser();
  await deleteJournal(user, await idFrom(ctx));
  return { ok: true };
});
