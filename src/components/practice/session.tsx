"use client";
import { useState } from "react";
import Link from "next/link";
import { api, ClientApiError } from "@/lib/http/client";
import { Alert, Badge, Button, Card, inputCls } from "@/components/ui";

type Item = { id: string; skill_slug: string; skill_name: string; type: string; prompt: Record<string, unknown> };
type Attempt = { exercise_id: string; answer: unknown; is_correct: boolean; credit: number; feedback: Record<string, unknown> };
type Session = { id: string; completed_at: string | null; answered: number; score: number | null; items: Item[]; attempts: Attempt[]; plan: Array<{ exercise_id: string; reason: string }> };

const TYPE = { fill_blank: "Isi titik-titik", multiple_choice: "Pilihan ganda", sentence_correction: "Perbaiki kalimat", verb_conjugation: "Bentuk kata kerja", word_arrangement: "Susun kata", translation_challenge: "Terjemahkan", error_identification: "Temukan kesalahan", contextual_grammar: "Grammar dalam teks" } as Record<string, string>;
const REASON = { recurring: "kelemahan berulang", weakest: "keterampilan terlemah", chosen: "pilihanmu", level: "sesuai level", retest: "ulang soal yang salah", adjacent: "keterampilan terkait" } as Record<string, string>;

function Prompt({ item, value, onChange, disabled }: { item: Item; value: unknown; onChange: (v: unknown) => void; disabled: boolean }) {
  const p = item.prompt;
  switch (item.type) {
    case "multiple_choice":
      return (<fieldset><legend lang="en" className="mb-2">{String(p.stem)}</legend>
        {(p.options as string[]).map((o, i) => <label key={i} className="flex items-center gap-2 py-1"><input type="radio" name={item.id} disabled={disabled} checked={value === i} onChange={() => onChange(i)} /><span lang="en">{o}</span></label>)}</fieldset>);
    case "error_identification":
      return (<fieldset><legend className="mb-2">Pilih kata yang salah:</legend><div className="flex flex-wrap gap-1" lang="en">
        {(p.tokens as string[]).map((t, i) => <button type="button" key={i} disabled={disabled} aria-pressed={value === i} onClick={() => onChange(i)} className={`rounded border px-2 py-1 ${value === i ? "border-gold bg-surface-2" : "border-line-strong"}`}>{t}</button>)}</div></fieldset>);
    case "word_arrangement": {
      const chosen = (Array.isArray(value) ? value : []) as number[];
      const tokens = p.tokens as string[];
      return (<div className="space-y-2"><p>Susun menjadi kalimat yang benar:</p>
        <p lang="en" className="min-h-10 rounded border border-line-strong bg-surface-2 p-2">{chosen.map((i) => tokens[i]).join(" ")}</p>
        <div className="flex flex-wrap gap-1" lang="en">{tokens.map((t, i) => <button type="button" key={i} disabled={disabled || chosen.includes(i)} onClick={() => onChange([...chosen, i])} className="rounded border border-line-strong px-2 py-1 disabled:opacity-40">{t}</button>)}</div>
        {!disabled ? <button type="button" className="text-sm underline" onClick={() => onChange([])}>Ulangi</button> : null}</div>);
    }
    case "contextual_grammar": {
      const n = Number(p.blanks);
      const v = (Array.isArray(value) ? value : Array(n).fill("")) as string[];
      return (<div className="space-y-2"><p lang="en" className="whitespace-pre-wrap">{String(p.passage)}</p>
        {Array.from({ length: n }, (_, i) => <label key={i} className="flex items-center gap-2">Isian {i + 1}<input lang="en" disabled={disabled} value={v[i] ?? ""} onChange={(e) => { const c = [...v]; c[i] = e.target.value; onChange(c); }} className={`${inputCls} max-w-xs`} /></label>)}</div>);
    }
    default: {
      const q = item.type === "fill_blank" ? String(p.sentence) : item.type === "sentence_correction" ? String(p.incorrect) : item.type === "verb_conjugation" ? `${String(p.context)} (${String(p.base)})` : String(p.id_text);
      return (<div className="space-y-2"><p lang={item.type === "translation_challenge" ? "id" : "en"} className="whitespace-pre-wrap">{q}</p>
        <label className="sr-only" htmlFor={`a-${item.id}`}>Jawabanmu</label>
        <textarea id={`a-${item.id}`} lang="en" rows={item.type === "fill_blank" || item.type === "verb_conjugation" ? 1 : 2} maxLength={600} disabled={disabled} value={typeof value === "string" ? value : ""} onChange={(e) => onChange(e.target.value)} className={inputCls} /></div>);
    }
  }
}

export function PracticeSession({ session }: { session: Session }) {
  const [attempts, setAttempts] = useState<Attempt[]>(session.attempts);
  const [i, setI] = useState(() => Math.min(session.items.length - 1, session.attempts.length));
  const [value, setValue] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ score: number; xp?: number } | null>(session.completed_at ? { score: session.score ?? 0 } : null);
  const [start, setStart] = useState(() => Date.now());
  const item = session.items[i];
  const att = item ? attempts.find((a) => a.exercise_id === item.id) : undefined;
  async function submit() {
    if (!item) return;
    setBusy(true); setErr(null);
    const answer = item.type === "word_arrangement" ? ((value as number[]) ?? []).map((x) => (item.prompt.tokens as string[])[x]).join(" ") : value;
    try {
      const r = await api<{ is_correct: boolean; credit: number; feedback: Record<string, unknown> }>(`/api/practice/sessions/${session.id}/attempts`, { body: { exerciseId: item.id, answer: answer ?? "", timeMs: Date.now() - start } });
      setAttempts((a) => [...a, { exercise_id: item.id, answer, ...r }]);
    } catch (e) { setErr(e instanceof ClientApiError ? e.userMessage : "Gagal."); } finally { setBusy(false); }
  }
  async function finish() {
    try { const r = await api<{ score: number; xp: number }>(`/api/practice/sessions/${session.id}/complete`, { body: {} }); setDone({ score: r.score, xp: r.xp }); }
    catch (e) { setErr(e instanceof ClientApiError ? (e.data.details === "min_5_answers" ? "Jawab minimal 5 soal untuk menyelesaikan sesi." : e.userMessage) : "Gagal."); }
  }
  if (done) return (
    <Card className="space-y-2"><p>Sesi selesai. Skor: <strong className="tabular">{Math.round(done.score * 100)}%</strong>{done.xp !== undefined ? ` · +${done.xp} XP` : ""}</p>
      <div className="flex gap-3"><Link className="underline" href="/practice">Latihan lagi</Link><Link className="underline" href="/progress">Lihat progres</Link></div></Card>
  );
  if (!item) return <Card><p>Sesi ini tidak punya soal.</p></Card>;
  const reason = session.plan.find((p) => p.exercise_id === item.id)?.reason;
  const fb = att?.feedback;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted tabular">Soal {i + 1}/{session.items.length} · {attempts.length} dijawab</p>
      <Card className="space-y-3">
        <div className="flex flex-wrap gap-2"><Badge tone="gold">{TYPE[item.type] ?? item.type}</Badge><Badge>{item.skill_name}</Badge>{reason ? <Badge>{REASON[reason] ?? reason}</Badge> : null}</div>
        <Prompt item={item} value={att ? att.answer : value} onChange={setValue} disabled={Boolean(att) || busy} />
        {!att ? <Button onClick={submit} disabled={busy || value === null || value === ""}>{busy ? "Memeriksa…" : "Periksa"}</Button> : (
          <div className="space-y-1 text-sm" role="status">
            <p className={att.is_correct ? "text-emerald" : att.credit === 0.5 ? "text-amber" : "text-crimson-text"}>{att.is_correct ? "✓ Benar" : att.credit === 0.5 ? "Hampir benar" : "✗ Belum tepat"}</p>
            {!att.is_correct ? <p>Jawaban: <strong lang="en">{String(fb?.ai_corrected ?? fb?.answer ?? "")}</strong></p> : null}
            {fb?.ai_reason_id ? <p>{String(fb.ai_reason_id)}</p> : null}
            {fb?.explanation_id ? <p>{String(fb.explanation_id)}</p> : null}
            {fb?.rule ? <p className="text-muted">Aturan: <span lang="en">{String(fb.rule)}</span></p> : null}
          </div>
        )}
        {err ? <Alert tone="error">{err}</Alert> : null}
      </Card>
      <div className="flex flex-wrap gap-2">
        {i > 0 ? <Button variant="ghost" onClick={() => { setI(i - 1); setValue(null); }}>← Sebelumnya</Button> : null}
        {i < session.items.length - 1 ? <Button variant="secondary" onClick={() => { setI(i + 1); setValue(null); setStart(Date.now()); }}>Berikutnya →</Button> : null}
        <Button variant={attempts.length >= session.items.length ? "primary" : "ghost"} onClick={finish} disabled={attempts.length < 5}>Selesaikan sesi</Button>
      </div>
    </div>
  );
}
