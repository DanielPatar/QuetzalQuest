import { z } from "zod";
import { route, readJson } from "@/lib/http/handler";
import { requireUser } from "@/lib/auth/session";
import { saveWord } from "@/lib/server/vocabulary";

export const maxDuration = 30;
const Body = z.object({
  term: z.string().trim().min(1).max(80),
  contextSentence: z.string().max(600).nullable().optional(),
  translationId: z.string().max(200).nullable().optional(),
  sourceType: z.enum(["evaluation", "manual", "tutor"]),
  sourceId: z.uuid().nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).optional(),
}).strict();

export const POST = route("vocabulary.save", async (req) => {
  const { user, profile } = await requireUser();
  return saveWord(user, profile, await readJson(req, Body));
});
