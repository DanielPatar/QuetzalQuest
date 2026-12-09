import { route, idFrom } from "@/lib/http/handler";
import { requireUser } from "@/lib/auth/session";
import { getEvaluation } from "@/lib/server/evaluation";

export const GET = route("evaluations.get", async (_req, ctx: { params: Promise<{ id: string }> }) => {
  const { user } = await requireUser();
  return { evaluation: await getEvaluation(user, await idFrom(ctx)) };
});
