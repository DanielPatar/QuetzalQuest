import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requirePageUser } from "@/lib/auth/session";
import { OnboardingForm } from "./form";

export const metadata: Metadata = { title: "Mulai" };

export default async function Onboarding() {
  const { profile } = await requirePageUser({ allowNoProfile: true });
  if (profile?.onboarded_at) redirect("/dashboard");
  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl font-semibold">Selamat datang di QuetzalQuest</h1>
      <p className="text-muted">Tiga hal singkat agar umpan balik sesuai denganmu.</p>
      <OnboardingForm />
    </div>
  );
}
