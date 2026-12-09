import { route, idFrom, assertSameOrigin } from "@/lib/http/handler";
import { requireUser } from "@/lib/auth/session";
import { deleteCategory } from "@/lib/server/journals";

export const DELETE = route("categories.delete", async (req, ctx: { params: Promise<{ id: string }> }) => {
  assertSameOrigin(req);
  const { user } = await requireUser();
  await deleteCategory(user, await idFrom(ctx));
  return { ok: true };
});
