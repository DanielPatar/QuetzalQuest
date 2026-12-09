import { z } from "zod";
import { route, readJson } from "@/lib/http/handler";
import { requireUser } from "@/lib/auth/session";
import { completeOnboarding } from "@/lib/server/account";
import { isValidTimeZone } from "@/lib/learning/dates";

const Body = z.object({
  displayName: z.string().trim().max(60).nullable(),
  level: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]),
  timezone: z.string().max(64).refine(isValidTimeZone),
  dailyWords: z.number().int().min(20).max(1000),
  aiConsent: z.boolean(),
}).strict();

export const POST = route("onboarding", async (req) => {
  const { user } = await requireUser({ requireProfile: false });
  const b = await readJson(req, Body);
  await completeOnboarding(user, { ...b, displayName: b.displayName || null });
  return { ok: true };
});
