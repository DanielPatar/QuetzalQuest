import { z } from "zod";
import { route, readJson } from "@/lib/http/handler";
import { requireUser } from "@/lib/auth/session";
import { sendTutorMessage } from "@/lib/server/tutor";

export const maxDuration = 45;
const Body = z.object({ conversationId: z.uuid().nullable(), message: z.string().trim().min(1).max(2000) }).strict();

export const POST = route("tutor", async (req) => {
  const { user, profile } = await requireUser();
  const b = await readJson(req, Body);
  return sendTutorMessage(user, profile, b.conversationId, b.message);
});
