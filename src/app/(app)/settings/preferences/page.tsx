import type { Metadata } from "next";
import { requirePageUser } from "@/lib/auth/session";
import { PageTitle } from "@/components/ui";
import { PreferencesForm } from "./form";
export const metadata: Metadata = { title: "Preferensi" };

export default async function PreferencesPage() {
  const { profile } = await requirePageUser();
  return <div className="max-w-2xl space-y-4"><PageTitle>Preferensi</PageTitle><PreferencesForm initial={profile.preferences} /></div>;
}
