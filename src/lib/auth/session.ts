import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { supabaseServer } from "@/lib/supabase/server";
import { mintVerifiedUser, type VerifiedUser } from "./verified-user";
import { withUser } from "@/lib/db/context";
import { ApiError } from "@/lib/http/errors";

export type Profile = {
  id: string; display_name: string | null; self_reported_level: string; timezone: string;
  goals: { daily_words: number; weekly_journals: number; daily_reviews: number };
  preferences: { theme?: "system" | "light" | "dark"; font_size?: "s" | "m" | "l"; accent?: "en-US" | "en-GB" | "en-AU"; tts_rate?: number; reduced_motion?: boolean; spellcheck_en?: boolean };
  ai_consent_at: string | null; onboarded_at: string | null; deletion_requested_at: string | null;
};

/** Validated by the Auth server (getUser), not just cookie claims (DESIGN §6.3.2). Cached per request. */
export const getVerifiedUser = cache(async (): Promise<(VerifiedUser & { lastSignInAt: string | null }) | null> => {
  const sb = await supabaseServer();
  const { data, error } = await sb.auth.getUser();
  if (error || !data.user) return null;
  return Object.assign(mintVerifiedUser(data.user.id, data.user.email ?? null), { lastSignInAt: data.user.last_sign_in_at ?? null });
});

export const loadProfile = cache(async (user: VerifiedUser): Promise<Profile | null> =>
  withUser(user, async (db) => (await db.query<Profile>("select * from profiles where id = $1", [user.id])).rows[0] ?? null));

/** Route handlers: 401 / 423 / 403 as API errors. */
export async function requireUser(opts: { allowLocked?: boolean; requireProfile?: boolean } = {}) {
  const user = await getVerifiedUser();
  if (!user) throw new ApiError("UNAUTHENTICATED", 401);
  const profile = await loadProfile(user);
  if (profile?.deletion_requested_at && !opts.allowLocked) throw new ApiError("ACCOUNT_LOCKED", 423);
  if (opts.requireProfile !== false && !profile?.onboarded_at) throw new ApiError("ONBOARDING_REQUIRED", 403);
  return { user, profile: profile as Profile };
}

/** Pages: redirect instead of throwing. */
export async function requirePageUser(opts: { allowNoProfile?: boolean } = {}) {
  const user = await getVerifiedUser();
  if (!user) redirect("/login");
  const profile = await loadProfile(user);
  if (profile?.deletion_requested_at) redirect("/account-deletion");
  if (!opts.allowNoProfile && !profile?.onboarded_at) redirect("/onboarding");
  return { user, profile: profile as Profile };
}
