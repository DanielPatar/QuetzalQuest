import { z } from "zod";
import { route, readJson } from "@/lib/http/handler";
import { requireUser } from "@/lib/auth/session";
import { updateProfile } from "@/lib/server/account";
import { isValidTimeZone } from "@/lib/learning/dates";

const Body = z.object({
  displayName: z.string().trim().max(60).nullable().optional(),
  level: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]).optional(),
  timezone: z.string().max(64).refine(isValidTimeZone).optional(),
  goals: z.object({ daily_words: z.number().int().min(20).max(1000), weekly_journals: z.number().int().min(1).max(14), daily_reviews: z.number().int().min(5).max(200) }).strict().optional(),
  preferences: z.object({
    theme: z.enum(["system", "light", "dark"]).optional(), font_size: z.enum(["s", "m", "l"]).optional(),
    accent: z.enum(["en-US", "en-GB", "en-AU"]).optional(), tts_rate: z.number().min(0.5).max(1.5).optional(),
    reduced_motion: z.boolean().optional(), spellcheck_en: z.boolean().optional(),
  }).strict().optional(),
  aiConsent: z.boolean().optional(),
}).strict();

export const PATCH = route("me.profile", async (req) => {
  const { user } = await requireUser();
  const b = await readJson(req, Body);
  await updateProfile(user, { ...b, displayName: b.displayName === undefined ? undefined : b.displayName || null });
  return { ok: true };
});
