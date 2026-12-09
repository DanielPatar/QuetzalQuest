import { route, idFrom } from "@/lib/http/handler";
import { requireUser } from "@/lib/auth/session";
import { getSession } from "@/lib/server/practice";

export const GET = route("practice.get", async (_req, ctx: { params: Promise<{ id: string }> }) => {
  const { user } = await requireUser();
  return getSession(user, await idFrom(ctx));
});
