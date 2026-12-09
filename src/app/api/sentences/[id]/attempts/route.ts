import { z } from "zod";
import { route, readJson, idFrom } from "@/lib/http/handler";
import { requireUser } from "@/lib/auth/session";
import { submitAttempt } from "@/lib/server/self-correction";

export const maxDuration = 30;
export const POST = route("selfcheck", async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { user, profile } = await requireUser();
  const id = await idFrom(ctx);
  const b = await readJson(req, z.object({ attempt: z.string().trim().min(1).max(600) }).strict());
  return submitAttempt(user, profile, id, b.attempt);
});
