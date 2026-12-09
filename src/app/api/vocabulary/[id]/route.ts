import { z } from "zod";
import { route, readJson, idFrom, assertSameOrigin } from "@/lib/http/handler";
import { requireUser } from "@/lib/auth/session";
import { editWord, deleteWord } from "@/lib/server/vocabulary";

type Ctx = { params: Promise<{ id: string }> };
const Body = z.object({
  definitionEn: z.string().max(400).nullable().optional(),
  translationId: z.string().max(200).nullable().optional(),
  usageNoteId: z.string().max(400).nullable().optional(),
  partOfSpeech: z.string().max(30).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).optional(),
}).strict();

export const PATCH = route("vocabulary.edit", async (req, ctx: Ctx) => {
  const { user } = await requireUser();
  const id = await idFrom(ctx);
  await editWord(user, id, await readJson(req, Body));
  return { ok: true };
});
export const DELETE = route("vocabulary.delete", async (req, ctx: Ctx) => {
  assertSameOrigin(req);
  const { user } = await requireUser();
  await deleteWord(user, await idFrom(ctx));
  return { ok: true };
});
