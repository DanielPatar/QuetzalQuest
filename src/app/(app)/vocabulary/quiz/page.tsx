import type { Metadata } from "next";
import { requirePageUser } from "@/lib/auth/session";
import { listWords } from "@/lib/server/vocabulary";
import { PageTitle } from "@/components/ui";
import { Quiz } from "@/components/vocabulary/quiz";
export const metadata: Metadata = { title: "Kuis kosakata" };

export default async function QuizPage() {
  const { user } = await requirePageUser();
  const words = (await listWords(user, {})).filter((w) => w.translation_id);
  return <div className="max-w-2xl space-y-4"><PageTitle sub="Pilihan jawaban diambil dari kosakatamu sendiri. Hasil dihitung sebagai ulangan (Bisa atau Lupa).">Kuis kosakata</PageTitle>
    <Quiz words={words.slice(0, 200).map((w) => ({ id: w.id, term: w.term, translation: w.translation_id! }))} /></div>;
}
