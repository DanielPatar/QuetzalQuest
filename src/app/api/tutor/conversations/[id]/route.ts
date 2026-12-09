import { route, idFrom, assertSameOrigin } from "@/lib/http/handler";
import { requireUser } from "@/lib/auth/session";
import { getConversation, deleteConversation } from "@/lib/server/tutor";

type Ctx = { params: Promise<{ id: string }> };
export const GET = route("tutor.get", async (_req, ctx: Ctx) => {
  const { user } = await requireUser();
  return getConversation(user, await idFrom(ctx));
});
export const DELETE = route("tutor.delete", async (req, ctx: Ctx) => {
  assertSameOrigin(req);
  const { user } = await requireUser();
  await deleteConversation(user, await idFrom(ctx));
  return { ok: true };
});
