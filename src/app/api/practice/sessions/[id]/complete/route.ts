import { z } from "zod";
import { route, readJson, idFrom } from "@/lib/http/handler";
import { requireUser } from "@/lib/auth/session";
import { completeSession } from "@/lib/server/practice";

export const POST = route("practice.complete", async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { user, profile } = await requireUser();
  const id = await idFrom(ctx);
  await readJson(req, z.object({}).strict());
  return completeSession(user, profile, id);
});
