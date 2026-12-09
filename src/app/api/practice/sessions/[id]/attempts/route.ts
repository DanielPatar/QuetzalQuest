import { z } from "zod";
import { route, readJson, idFrom } from "@/lib/http/handler";
import { requireUser } from "@/lib/auth/session";
import { answerItem } from "@/lib/server/practice";

export const maxDuration = 30;
const Answer = z.union([z.string().max(600), z.number().int().min(0).max(30), z.array(z.string().max(60)).max(4)]);
const Body = z.object({ exerciseId: z.uuid(), answer: Answer, timeMs: z.number().int().min(0).max(3_600_000).nullable().optional() }).strict();

export const POST = route("practice.answer", async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { user, profile } = await requireUser();
  const id = await idFrom(ctx);
  const b = await readJson(req, Body);
  return answerItem(user, profile, id, b.exerciseId, b.answer, b.timeMs ?? null);
});
