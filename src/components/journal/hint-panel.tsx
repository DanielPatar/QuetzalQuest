"use client";
import { useState, type RefObject } from "react";
import { api, ClientApiError } from "@/lib/http/client";
import { Button, inputCls } from "@/components/ui";

type Option = { en: string; pos: string; note_id: string };

/** Writing Assistance Mode (JRN-14): words/short phrases only, never a translated sentence. */
export function HintPanel({ journalId, sourceRef, ensureSaved }: { journalId: string; sourceRef: RefObject<HTMLTextAreaElement | null>; ensureSaved: () => Promise<boolean> }) {
  const [phrase, setPhrase] = useState("");
  const [options, setOptions] = useState<Option[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);
  const takeSelection = () => {
    const t = sourceRef.current;
    if (t && t.selectionEnd > t.selectionStart) setPhrase(t.value.slice(t.selectionStart, t.selectionEnd).trim().slice(0, 80));
  };
  async function ask() {
    setBusy(true); setErr(null); setOptions(null);
    try {
      await ensureSaved();
      const t = sourceRef.current;
      const ctx = t ? t.value.slice(Math.max(0, t.selectionStart - 150), t.selectionEnd + 150) : null;
      const r = await api<{ options: Option[]; remaining: number }>(`/api/journals/${journalId}/hints`, { body: { phrase, context: ctx } });
      setOptions(r.options); setRemaining(r.remaining);
    } catch (e) {
      setErr(e instanceof ClientApiError ? (e.code === "NOT_FOUND" ? "Simpan jurnal dulu (tulis sesuatu), lalu coba lagi." : e.code === "LIMIT_REACHED" ? "Batas 10 bantuan untuk jurnal ini sudah tercapai." : e.userMessage) : "Gagal.");
    } finally { setBusy(false); }
  }
  return (
    <details className="rounded-lg border border-line bg-surface p-3">
      <summary className="cursor-pointer text-sm font-medium">Bantu kosakata</summary>
      <div className="mt-3 space-y-2">
        <p className="text-sm text-muted">Pilih kata atau frasa Indonesia (maks. 80 karakter). AI memberi paling banyak 3 pilihan kata, bukan terjemahan kalimat.</p>
        <div className="flex flex-wrap gap-2">
          <label htmlFor="hint-phrase" className="sr-only">Kata atau frasa</label>
          <input id="hint-phrase" value={phrase} maxLength={80} onChange={(e) => setPhrase(e.target.value)} onFocus={takeSelection} className={`${inputCls} max-w-xs`} placeholder="mis. bersemangat" />
          <Button variant="secondary" onClick={takeSelection}>Pakai teks terpilih</Button>
          <Button onClick={ask} disabled={busy || !phrase.trim()}>{busy ? "Mencari…" : "Cari kata"}</Button>
        </div>
        {err ? <p role="alert" className="text-sm text-crimson-text">{err}</p> : null}
        {options ? (
          <ul className="space-y-1" aria-live="polite">
            {options.map((o) => <li key={o.en} className="text-sm"><strong lang="en">{o.en}</strong> <span className="text-muted">({o.pos})</span> — {o.note_id}</li>)}
          </ul>
        ) : null}
        {remaining !== null ? <p className="text-xs text-muted">Sisa bantuan untuk jurnal ini: {remaining}</p> : null}
      </div>
    </details>
  );
}
