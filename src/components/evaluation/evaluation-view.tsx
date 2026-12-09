"use client";
import { useState } from "react";
import clsx from "clsx";
import { Volume2, Check, CircleSlash } from "lucide-react";
import { wordDiff } from "@/lib/text/diff";
import { api, ClientApiError } from "@/lib/http/client";
import { failureCopy } from "@/copy/id";
import { Alert, Badge, Button, Card, inputCls } from "@/components/ui";
import { speak } from "./speak";

export type Issue = { id: string; kind: "grammar_error" | "word_choice" | "naturalness"; category: string; skill_slug: string; skill_name: string; original_span: string;
  span_start: number | null; span_end: number | null; corrected_span: string; explanation: string; rule_name: string | null; rule_pattern: string | null;
  verb_detail: { used: string; correct: string; why_id: string; when_id: string } | null; example_en: string | null; confidence: "high" | "medium" | "low"; ambiguity_note: string | null };
export type Attempt = { attempt_no: number; attempt_text: string; verdict: "fixed" | "partially_fixed" | "not_fixed"; reason: string; created_at: string };
export type Sentence = { id: string; idx: number; original: string; corrected: string; natural_alternative: string | null; status: string; id_segment: string | null;
  tenses_used: string[]; learning_point: string | null; revealed: boolean; issues: Issue[]; attempts: Attempt[] };
export type Evaluation = { id: string; journal_id: string; status: "pending" | "succeeded" | "failed"; failure_code: string | null; revision: number; content_version: number;
  journal_content_version: number; created_at: string; meaning: { preserved: "yes" | "partial" | "no"; note_id: string } | null; learning_points: string[];
  vocabulary_suggestions: Array<{ term: string; reason: string; translation_id: string; context_sentence: string }>; cefr: { level: string; rationale_id: string; confidence: string } | null;
  hints_used: number; sentences: Sentence[]; model: string; prompt_version: string };

const KIND = {
  grammar_error: { label: "Kesalahan grammar", tone: "crimson" as const, line: "decoration-crimson decoration-solid" },
  word_choice: { label: "Pilihan kata", tone: "amber" as const, line: "decoration-amber decoration-dashed" },
  naturalness: { label: "Saran (bukan kesalahan)", tone: "sky" as const, line: "decoration-sky decoration-dotted" },
};
const VERDICT = { fixed: { t: "Sudah benar", tone: "emerald" as const }, partially_fixed: { t: "Sebagian benar", tone: "amber" as const }, not_fixed: { t: "Belum tepat", tone: "crimson" as const } };
const MEANING = { yes: "Makna sesuai dengan teks Indonesia", partial: "Makna sebagian sesuai", no: "Makna berbeda dari teks Indonesia" };

function DiffLine({ a, b }: { a: string; b: string }) {
  return (
    <p lang="en" className="en-rule whitespace-pre-wrap">
      {wordDiff(a, b).map((p, i) => p.type === "same" ? <span key={i}>{p.text}</span>
        : p.type === "del" ? <del key={i} className="bg-crimson/15 decoration-crimson"><span className="sr-only">dihapus: </span>{p.text}</del>
        : <ins key={i} className="bg-emerald/15 font-semibold underline decoration-emerald"><span className="sr-only">ditambahkan: </span>{p.text}</ins>)}
    </p>
  );
}

function Highlighted({ s }: { s: Sentence }) {
  const spans = s.issues.filter((i) => i.span_start !== null).sort((a, b) => a.span_start! - b.span_start!);
  const out: React.ReactNode[] = [];
  let pos = 0;
  for (const i of spans) {
    if (i.span_start! < pos) continue;
    out.push(<span key={`t${pos}`}>{s.original.slice(pos, i.span_start!)}</span>);
    out.push(<mark key={i.id} className={clsx("bg-transparent text-ink underline decoration-2 underline-offset-4", KIND[i.kind].line, i.confidence === "low" && "opacity-60")}>
      <span className="sr-only">{KIND[i.kind].label}: </span>{s.original.slice(i.span_start!, i.span_end!)}</mark>);
    pos = i.span_end!;
  }
  out.push(<span key="end">{s.original.slice(pos)}</span>);
  return <p lang="en" className="en-rule whitespace-pre-wrap">{out}</p>;
}

function SentenceCard({ s, accent, onSaveWord }: { s: Sentence; accent: string; onSaveWord: (term: string, ctx: string) => void }) {
  const [attempts, setAttempts] = useState<Attempt[]>(s.attempts);
  const [revealed, setRevealed] = useState(s.revealed);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const correctable = s.status !== "correct" && s.issues.some((i) => i.kind !== "naturalness") || s.status === "meaning_mismatch";
  const fixed = attempts.some((a) => a.verdict === "fixed");
  const locked = fixed || attempts.length >= 3;
  const showAnswer = !correctable || revealed || locked;
  async function check() {
    setBusy(true); setErr(null);
    try {
      const r = await api<{ attempt_no: number; verdict: Attempt["verdict"]; reason: string }>(`/api/sentences/${s.id}/attempts`, { body: { attempt: text } });
      setAttempts((a) => [...a, { attempt_no: r.attempt_no, attempt_text: text, verdict: r.verdict, reason: r.reason, created_at: new Date().toISOString() }]);
      setText("");
    } catch (e) { setErr(e instanceof ClientApiError ? e.userMessage : "Gagal memeriksa."); } finally { setBusy(false); }
  }
  async function reveal() {
    setRevealed(true);
    await api(`/api/sentences/${s.id}/reveal`, { body: {} }).catch(() => {});
  }
  const errors = s.issues.filter((i) => i.kind !== "naturalness");
  const suggestions = s.issues.filter((i) => i.kind === "naturalness");
  return (
    <Card className="space-y-3" aria-labelledby={`s-${s.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 id={`s-${s.id}`} className="text-sm font-semibold">Kalimat {s.idx + 1}</h3>
        {s.status === "correct" ? <Badge tone="emerald"><Check aria-hidden size={12} className="mr-1" />Sudah benar</Badge> : null}
        {s.status === "meaning_mismatch" ? <Badge tone="crimson">Makna berbeda</Badge> : null}
        {errors.length ? <Badge tone="crimson"><CircleSlash aria-hidden size={12} className="mr-1" />{errors.length} perlu diperbaiki</Badge> : null}
        {suggestions.length ? <Badge tone="sky">{suggestions.length} saran</Badge> : null}
      </div>
      {s.id_segment ? <p className="text-sm text-muted">Indonesia: {s.id_segment}</p> : null}
      <div><p className="text-xs font-medium text-muted">1. Kalimatmu</p><Highlighted s={s} /></div>

      {correctable && !locked && !revealed ? (
        <div className="space-y-2 rounded-lg bg-surface-2 p-3">
          <p className="text-sm font-medium">Coba perbaiki sendiri dulu ({3 - attempts.length} kesempatan tersisa)</p>
          <label htmlFor={`fix-${s.id}`} className="sr-only">Perbaikanmu untuk kalimat {s.idx + 1}</label>
          <textarea id={`fix-${s.id}`} lang="en" rows={2} maxLength={600} value={text} onChange={(e) => setText(e.target.value)} className={inputCls} placeholder={s.original} />
          <div className="flex flex-wrap gap-2">
            <Button onClick={check} disabled={busy || !text.trim()}>{busy ? "Memeriksa…" : "Periksa"}</Button>
            <Button variant="ghost" onClick={reveal}>Lihat koreksi</Button>
          </div>
          {err ? <p role="alert" className="text-sm text-crimson-text">{err}</p> : null}
        </div>
      ) : null}
      {attempts.length ? (
        <ol className="space-y-1 text-sm" aria-label="Percobaanmu">
          {attempts.map((a) => (
            <li key={a.attempt_no} className="flex flex-wrap items-baseline gap-2"><span className="text-muted">Percobaan {a.attempt_no}:</span><span lang="en">{a.attempt_text}</span>
              <Badge tone={VERDICT[a.verdict].tone}>{VERDICT[a.verdict].t}</Badge><span className="text-muted">{a.reason}</span></li>
          ))}
        </ol>
      ) : null}
      {correctable && locked && !fixed ? <Alert tone="info">Tiga percobaan sudah dipakai. Koreksi dan penjelasannya ditampilkan di bawah; semua percobaanmu tetap tersimpan.</Alert> : null}

      {showAnswer ? (
        <div className="space-y-3">
          {s.status !== "correct" ? (
            <div><p className="text-xs font-medium text-muted">2. Koreksi</p><DiffLine a={s.original} b={s.corrected} />
              <button type="button" className="mt-1 inline-flex items-center gap-1 text-xs text-gold" onClick={() => speak(s.corrected, accent)}><Volume2 aria-hidden size={14} />Dengarkan</button></div>
          ) : null}
          {s.issues.map((i, n) => (
            <div key={i.id} className="rounded-lg border border-line p-3 text-sm">
              <p className="flex flex-wrap items-center gap-2"><span className="text-xs font-medium text-muted">3. Kesalahan</span><Badge tone={KIND[i.kind].tone}>{KIND[i.kind].label}</Badge><Badge>{i.skill_name}</Badge>
                {i.confidence !== "high" ? <Badge tone="amber">{i.confidence === "low" ? "Mungkin…" : "Cukup yakin"}</Badge> : null}</p>
              <p className="mt-1"><span lang="en">&quot;{i.original_span}&quot;</span> → <strong lang="en">&quot;{i.corrected_span}&quot;</strong></p>
              <p className="mt-2"><span className="text-xs font-medium text-muted">4. Penjelasan: </span>{i.explanation}</p>
              {i.rule_name ? <p className="mt-1"><span className="text-xs font-medium text-muted">5. Aturan: </span>{i.rule_name} — <span lang="en">{i.rule_pattern}</span></p> : null}
              {i.verb_detail ? <p className="mt-1 text-muted">Kata kerja: <span lang="en">{i.verb_detail.used}</span> → <span lang="en">{i.verb_detail.correct}</span>. {i.verb_detail.why_id} {i.verb_detail.when_id}</p> : null}
              {i.example_en ? <p lang="en" className="en-rule mt-1">{i.example_en}</p> : null}
              {i.ambiguity_note ? <p className="mt-1 text-muted">ⓘ {i.ambiguity_note}</p> : null}
              {i.kind === "word_choice" ? <button type="button" className="mt-1 text-xs text-gold underline" onClick={() => onSaveWord(i.corrected_span, s.corrected)}>Simpan &quot;{i.corrected_span}&quot; ke kosakata</button> : null}
              <span className="sr-only">Isu {n + 1}</span>
            </div>
          ))}
          {s.natural_alternative ? <div><p className="text-xs font-medium text-muted">6. Versi lebih alami</p><p lang="en" className="en-rule">{s.natural_alternative}</p>
            <button type="button" className="mt-1 inline-flex items-center gap-1 text-xs text-gold" onClick={() => speak(s.natural_alternative!, accent)}><Volume2 aria-hidden size={14} />Dengarkan</button></div> : null}
          {s.learning_point ? <p className="text-sm"><span className="text-xs font-medium text-muted">7. Poin belajar: </span>{s.learning_point}</p> : null}
        </div>
      ) : null}
    </Card>
  );
}

export function EvaluationView({ ev, accent, onRetry }: { ev: Evaluation; accent: string; onRetry: () => void }) {
  const [saved, setSaved] = useState<Record<string, string>>({});
  async function saveWord(term: string, ctx: string, translation?: string) {
    setSaved((s) => ({ ...s, [term]: "…" }));
    try {
      const r = await api<{ merged: boolean; item: { enrichment_failed?: boolean } }>("/api/vocabulary", { body: { term, contextSentence: ctx, translationId: translation ?? null, sourceType: "evaluation", sourceId: ev.journal_id } });
      setSaved((s) => ({ ...s, [term]: r.merged ? "Sudah ada di kosakata" : r.item.enrichment_failed ? "Disimpan (detail AI tidak tersedia)" : "Disimpan" }));
    } catch (e) { setSaved((s) => ({ ...s, [term]: e instanceof ClientApiError ? e.userMessage : "Gagal" })); }
  }
  if (ev.status === "pending") return <Alert tone="info">Evaluasi sedang diproses…</Alert>;
  if (ev.status === "failed") {
    return (
      <Alert tone="error">
        Evaluasi gagal: {failureCopy[ev.failure_code ?? ""] ?? "terjadi kesalahan"}. Jurnalmu tetap tersimpan, dan tidak ada XP, streak, atau statistik yang dicatat.
        <Button variant="secondary" className="ml-3 min-h-9" onClick={onRetry}>Coba lagi</Button>
      </Alert>
    );
  }
  const counts = { grammar_error: 0, word_choice: 0, naturalness: 0 };
  for (const s of ev.sentences) for (const i of s.issues) counts[i.kind]++;
  const outdated = ev.content_version < ev.journal_content_version;
  return (
    <div className="space-y-4" id="hasil">
      {outdated ? <Alert tone="warning">Teks sudah diubah setelah evaluasi ini (revisi {ev.revision}). Hasil di bawah untuk versi sebelumnya. Evaluasi ulang tidak berjalan otomatis.</Alert> : null}
      <Card className="space-y-2">
        <h2 className="font-display text-xl font-semibold">Ringkasan</h2>
        {ev.meaning ? <p><Badge tone={ev.meaning.preserved === "yes" ? "emerald" : ev.meaning.preserved === "partial" ? "amber" : "crimson"}>{MEANING[ev.meaning.preserved]}</Badge> <span className="ml-1">{ev.meaning.note_id}</span></p> : null}
        <p className="text-sm tabular">{counts.grammar_error} kesalahan grammar · {counts.word_choice} pilihan kata · {counts.naturalness} saran gaya{ev.hints_used ? ` · ${ev.hints_used} bantuan dipakai` : ""}</p>
        {ev.learning_points.length ? <ul className="list-disc pl-5 text-sm">{ev.learning_points.map((l) => <li key={l}>{l}</li>)}</ul> : null}
        {ev.cefr ? <p className="text-sm text-muted">Perkiraan level tulisan (bukan sertifikasi): <strong>{ev.cefr.level}</strong> ({ev.cefr.confidence === "high" ? "cukup yakin" : "perkiraan kasar"}). {ev.cefr.rationale_id}</p> : null}
        <button type="button" className="inline-flex items-center gap-1 text-sm text-gold" onClick={() => speak(ev.sentences.map((s) => s.corrected).join(" "), accent)}><Volume2 aria-hidden size={16} />Dengarkan seluruh teks yang sudah dikoreksi</button>
      </Card>
      {ev.sentences.map((s) => <SentenceCard key={s.id} s={s} accent={accent} onSaveWord={(t, c) => saveWord(t, c)} />)}
      {ev.vocabulary_suggestions.length ? (
        <Card>
          <h2 className="font-display text-xl font-semibold">Saran kosakata</h2>
          <ul className="mt-2 space-y-2">
            {ev.vocabulary_suggestions.map((v) => (
              <li key={v.term} className="flex flex-wrap items-center gap-2 text-sm">
                <strong lang="en">{v.term}</strong><span className="text-muted">({v.translation_id})</span>
                <Badge>{v.reason === "misused" ? "keliru dipakai" : v.reason === "missing_word" ? "kata yang kurang" : "pilihan lebih baik"}</Badge>
                {saved[v.term] ? <span className="text-muted" role="status">{saved[v.term]}</span> : <Button variant="secondary" className="min-h-9" onClick={() => saveWord(v.term, v.context_sentence, v.translation_id)}>Simpan</Button>}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <p className="text-xs text-muted">Revisi {ev.revision} · model {ev.model} · {ev.prompt_version}. Umpan balik AI bisa keliru.</p>
    </div>
  );
}
