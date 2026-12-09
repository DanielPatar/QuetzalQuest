"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Volume2 } from "lucide-react";
import { api, ClientApiError } from "@/lib/http/client";
import { speak } from "@/components/evaluation/speak";
import { Alert, Button, Card } from "@/components/ui";

type CardT = { id: string; term: string; translation: string | null; definition: string | null; example: string | null };
const RATINGS = [[1, "Lupa"], [2, "Sulit"], [3, "Bisa"], [4, "Mudah"]] as const;

/** Flashcards with SM-2 rating (VOC-06/08). Rating is applied server-side; front can be English or Indonesian. */
export function Flashcards({ cards, accent }: { cards: CardT[]; accent: string }) {
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [front, setFront] = useState<"en" | "id">("en");
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(0);
  const [session, setSession] = useState(false);
  const card = cards[i];
  const rate = useCallback(async (r: 1 | 2 | 3 | 4) => {
    if (!card || !flipped) return;
    setErr(null);
    try {
      const res = await api<{ sessionCompleted?: boolean }>(`/api/vocabulary/${card.id}/reviews`, { body: { rating: r, requestId: crypto.randomUUID(), mode: "flashcard" } });
      if (res.sessionCompleted) setSession(true);
      setDone((d) => d + 1); setFlipped(false); setI((x) => x + 1);
    } catch (e) { setErr(e instanceof ClientApiError ? e.userMessage : "Gagal menyimpan penilaian."); }
  }, [card, flipped]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.code === "Space") { e.preventDefault(); setFlipped((f) => !f); }
      if (["1", "2", "3", "4"].includes(e.key)) void rate(Number(e.key) as 1 | 2 | 3 | 4);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [rate]);
  if (!card) return (
    <Card className="space-y-2"><p>{cards.length === 0 ? "Tidak ada kata yang perlu diulang hari ini." : `Selesai! ${done} kartu diulang.`}</p>
      {session ? <Alert tone="success">Sesi kosakata hari ini selesai dan dihitung untuk hari beruntunmu.</Alert> : null}
      <Link className="underline" href="/vocabulary">Kembali ke kosakata</Link></Card>
  );
  const frontText = front === "en" ? card.term : card.translation ?? card.term;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm text-muted"><span className="tabular">{i + 1}/{cards.length}</span>
        <label className="flex items-center gap-2">Sisi depan<select value={front} onChange={(e) => setFront(e.target.value as "en" | "id")} className="rounded border border-line-strong bg-surface-2 px-2 py-1"><option value="en">Inggris</option><option value="id">Indonesia</option></select></label></div>
      <Card className="min-h-48 space-y-2 text-center" aria-live="polite">
        <p className="text-2xl font-semibold" lang={front === "en" ? "en" : "id"}>{frontText}</p>
        {flipped ? (
          <div className="space-y-1">
            {front === "id" ? <p className="text-xl" lang="en">{card.term}</p> : <p>{card.translation ?? "—"}</p>}
            {card.definition ? <p className="text-sm text-muted" lang="en">{card.definition}</p> : null}
            {card.example ? <p className="text-sm" lang="en">{card.example}</p> : null}
            <button type="button" className="inline-flex items-center gap-1 text-sm text-gold" onClick={() => speak(card.term, accent)}><Volume2 aria-hidden size={14} />Dengarkan</button>
          </div>
        ) : <Button variant="secondary" onClick={() => setFlipped(true)}>Balik kartu (Spasi)</Button>}
      </Card>
      {flipped ? <div className="grid grid-cols-4 gap-2">{RATINGS.map(([r, l]) => <Button key={r} variant={r >= 3 ? "primary" : "secondary"} onClick={() => rate(r)}>{r}. {l}</Button>)}</div> : null}
      {err ? <Alert tone="error">{err}</Alert> : null}
    </div>
  );
}
