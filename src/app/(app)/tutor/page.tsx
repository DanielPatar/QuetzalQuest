import type { Metadata } from "next";
import { requirePageUser } from "@/lib/auth/session";
import { listConversations } from "@/lib/server/tutor";
import { PageTitle } from "@/components/ui";
import { TutorChat } from "@/components/tutor/chat";
export const metadata: Metadata = { title: "Tutor AI" };

export default async function TutorPage() {
  const { user, profile } = await requirePageUser();
  const conversations = await listConversations(user);
  return <div className="space-y-4"><PageTitle sub="Tutor hanya tahu fakta yang tercatat dari aktivitasmu, dan akan bilang jika datanya belum ada.">Tutor AI</PageTitle>
    <TutorChat conversations={conversations} initial={null} aiConsent={Boolean(profile.ai_consent_at)} /></div>;
}
