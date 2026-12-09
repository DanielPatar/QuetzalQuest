import { z } from "zod";
import { route, readJson, idFrom } from "@/lib/http/handler";
import { requireUser } from "@/lib/auth/session";
import { reviewWord } from "@/lib/server/vocabulary";

const Body = z.object({ rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]), requestId: z.uuid(), mode: z.enum(["flashcard", "quiz"]) }).strict();

export const POST = route("vocabulary.review", async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { user, profile } = await requireUser();
  const id = await idFrom(ctx);
  const b = await readJson(req, Body);
  return reviewWord(user, profile, id, b.rating, b.requestId, b.mode);
});
