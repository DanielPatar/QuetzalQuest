import { z } from "zod";
import { route, readJson, idFrom } from "@/lib/http/handler";
import { requireUser } from "@/lib/auth/session";
import { requestHint } from "@/lib/server/hints";

export const maxDuration = 30;
const Body = z.object({ phrase: z.string().trim().min(1).max(80), context: z.string().max(400).nullable().optional() }).strict();

export const POST = route("hints", async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { user, profile } = await requireUser();
  const id = await idFrom(ctx);
  const b = await readJson(req, Body);
  return requestHint(user, profile, id, b.phrase, b.context ?? null);
});
