import { z } from "zod";
import { route, readJson } from "@/lib/http/handler";
import { requireUser } from "@/lib/auth/session";
import { createSession } from "@/lib/server/practice";

export const maxDuration = 60;
export const POST = route("practice.create", async (req) => {
  const { user, profile } = await requireUser();
  const b = await readJson(req, z.object({ skill: z.string().max(60).optional() }).strict());
  return createSession(user, profile, b.skill);
});
