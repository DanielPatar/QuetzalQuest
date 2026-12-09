import { z } from "zod";
import { route, readJson, idFrom } from "@/lib/http/handler";
import { requireUser } from "@/lib/auth/session";
import { revealSentence } from "@/lib/server/self-correction";

export const POST = route("reveal", async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { user } = await requireUser();
  const id = await idFrom(ctx);
  await readJson(req, z.object({}).strict());
  await revealSentence(user, id);
  return { ok: true };
});
