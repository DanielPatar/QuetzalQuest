import { z } from "zod";
import { route, readJson } from "@/lib/http/handler";
import { requireUser } from "@/lib/auth/session";
import { createCategory } from "@/lib/server/journals";

export const POST = route("categories.create", async (req) => {
  const { user } = await requireUser();
  const b = await readJson(req, z.object({ name: z.string().trim().min(1).max(40) }).strict());
  return createCategory(user, b.name);
});
