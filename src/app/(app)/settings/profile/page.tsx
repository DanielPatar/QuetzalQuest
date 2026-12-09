import type { Metadata } from "next";
import { requirePageUser } from "@/lib/auth/session";
import { PageTitle } from "@/components/ui";
import { ProfileForm } from "./form";
export const metadata: Metadata = { title: "Profil" };

export default async function ProfilePage() {
  const { user, profile } = await requirePageUser();
  return (
    <div className="max-w-2xl space-y-4">
      <PageTitle sub={user.email ?? undefined}>Profil</PageTitle>
      <ProfileForm initial={{ displayName: profile.display_name ?? "", level: profile.self_reported_level, timezone: profile.timezone, goals: profile.goals, aiConsent: Boolean(profile.ai_consent_at) }} />
    </div>
  );
}
