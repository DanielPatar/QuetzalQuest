import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/auth/session";
import { deletionStatus } from "@/lib/server/account";

export const GET = route("account.status", async () => {
  const { user } = await requireUser({ allowLocked: true, requireProfile: false });
  return { request: await deletionStatus(user) };
});
