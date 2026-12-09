import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requirePageUser } from "@/lib/auth/session";
import { listConversations, getConversation } from "@/lib/server/tutor";
import { ApiError } from "@/lib/http/errors";
import { PageTitle } from "@/components/ui";
import { TutorChat } from "@/components/tutor/chat";
export const metadata: Metadata = { title: "Tutor AI" };

export default async function ConversationPage({ params }: { params: Promise<{ conversationId: string }> }) {
  const { user, profile } = await requirePageUser();
  const { conversationId } = await params;
  if (!z.uuid().safeParse(conversationId).success) notFound();
  const conv = await getConversation(user, conversationId).catch((e) => { if (e instanceof ApiError && e.code === "NOT_FOUND") notFound(); throw e; });
  return <div className="space-y-4"><PageTitle>Tutor AI</PageTitle><TutorChat conversations={await listConversations(user)} initial={conv} aiConsent={Boolean(profile.ai_consent_at)} /></div>;
}
