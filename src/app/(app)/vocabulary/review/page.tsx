import type { Metadata } from "next";
import { requirePageUser } from "@/lib/auth/session";
import { dueWords } from "@/lib/server/vocabulary";
import { PageTitle } from "@/components/ui";
import { Flashcards } from "@/components/vocabulary/flashcards";
export const metadata: Metadata = { title: "Ulang kosakata" };

export default async function ReviewPage() {
  const { user, profile } = await requirePageUser();
  const due = await dueWords(user, profile, 50);
  return <div className="max-w-2xl space-y-4"><PageTitle sub="Spasi untuk membalik kartu, 1–4 untuk menilai.">Ulang kosakata</PageTitle>
    <Flashcards cards={due.map((d) => ({ id: d.id, term: d.term, translation: d.translation_id, definition: d.definition_en, example: d.examples?.[0]?.en ?? d.context_sentence }))} accent={profile.preferences.accent ?? "en-US"} /></div>;
}
