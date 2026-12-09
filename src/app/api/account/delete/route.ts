import { z } from "zod";
import { route, readJson } from "@/lib/http/handler";
import { requireUser } from "@/lib/auth/session";
import { requestDeletion, processDeletion } from "@/lib/server/account";

export const maxDuration = 60;
export const POST = route("account.delete", async (req) => {
  const { user } = await requireUser({ allowLocked: true, requireProfile: false });
  const b = await readJson(req, z.object({ confirmation: z.string().max(10) }).strict());
  const requestId = await requestDeletion(user, b.confirmation);
  const status = await processDeletion(requestId);
  return { requestId, status };
});
