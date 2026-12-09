"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/http/client";
import { Button, Card } from "@/components/ui";

type W = { id: string; term: string; translation: string };
function shuffle<T>(a: T[]): T[] { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }

/** Meaning multiple-choice quiz (VOC-07). Distractors come from the learner's own items. Feeds SRS as Good/Again. */
export function Quiz({ words }: { words: W[] }) {
  const questions = useMemo(() => shuffle(words).slice(0, 10).map((w) => ({ w, options: shuffle([w, ...shuffle(words.filter((x) => x.id !== w.id)).slice(0, 3)]) })), [words]);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  if (words.length < 4) return <Card><p>Butuh minimal 4 kata yang punya arti untuk membuat kuis.</p><Link className="underline" href="/vocabulary">Kembali</Link></Card>;
  const q = questions[i];
  if (!q) return <Card><p>Skor: <strong className="tabular">{score}/{questions.length}</strong></p><Link className="underline" href="/vocabulary">Kembali ke kosakata</Link></Card>;
  async function choose(id: string) {
    if (picked) return;
    setPicked(id);
    const ok = id === q.w.id;
    if (ok) setScore((s) => s + 1);
    await api(`/api/vocabulary/${q.w.id}/reviews`, { body: { rating: ok ? 3 : 1, requestId: crypto.randomUUID(), mode: "quiz" } }).catch(() => {});
  }
  return (
    <Card className="space-y-3">
      <p className="text-sm text-muted tabular">Soal {i + 1}/{questions.length}</p>
      <p className="text-xl">Apa arti <strong lang="en">{q.w.term}</strong>?</p>
      <div className="grid gap-2">
        {q.options.map((o) => (
          <Button key={o.id} variant="secondary" onClick={() => choose(o.id)} aria-pressed={picked === o.id}
            className={picked ? (o.id === q.w.id ? "border-emerald" : picked === o.id ? "border-crimson" : "") : ""}>
            {o.translation}{picked && o.id === q.w.id ? " ✓ benar" : picked === o.id ? " ✗" : ""}
          </Button>
        ))}
      </div>
      {picked ? <Button onClick={() => { setPicked(null); setI(i + 1); }}>Lanjut</Button> : null}
    </Card>
  );
}
