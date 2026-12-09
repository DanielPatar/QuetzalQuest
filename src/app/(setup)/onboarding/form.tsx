"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ClientApiError } from "@/lib/http/client";
import { Alert, Button, Field, inputCls } from "@/components/ui";

const LEVELS = [["A1", "Pemula: kalimat sangat sederhana"], ["A2", "Dasar: kegiatan sehari-hari"], ["B1", "Menengah: bisa bercerita dan memberi alasan"], ["B2", "Menengah atas: cukup lancar"], ["C1", "Mahir"], ["C2", "Sangat mahir"]];

export function OnboardingForm() {
  const [name, setName] = useState("");
  const [level, setLevel] = useState("B1");
  const [words, setWords] = useState(100);
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Jakarta";
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      await api("/api/onboarding", { body: { displayName: name.trim() || null, level, timezone: tz, dailyWords: words, aiConsent: consent } });
      router.replace("/dashboard"); router.refresh();
    } catch (e) { setErr(e instanceof ClientApiError ? e.userMessage : "Gagal menyimpan."); setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="space-y-5">
      <Field id="name" label="Nama panggilan (opsional)"><input id="name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} className={inputCls} /></Field>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Perkiraan level bahasa Inggrismu</legend>
        <p className="text-xs text-muted">Ini perkiraanmu sendiri, bukan tes. Bisa diubah kapan saja.</p>
        {LEVELS.map(([v, d]) => <label key={v} className="flex items-center gap-2 text-sm"><input type="radio" name="level" value={v} checked={level === v} onChange={() => setLevel(v)} /> <strong>{v}</strong> {d}</label>)}
      </fieldset>
      <Field id="words" label="Target kata bahasa Inggris per hari" hint="20–1.000 kata. Bawaan 100."><input id="words" type="number" min={20} max={1000} value={words} onChange={(e) => setWords(Number(e.target.value))} className={inputCls} /></Field>
      <p className="text-sm text-muted">Zona waktu: <strong>{tz}</strong> (dipakai untuk hari beruntun dan batas harian).</p>
      <fieldset className="space-y-2 rounded-lg border border-line p-3">
        <legend className="px-1 text-sm font-medium">Persetujuan AI</legend>
        <p className="text-sm">Evaluasi, bantuan kosakata, latihan, dan tutor mengirim teks yang diperlukan ke Google Gemini untuk diproses. Nama, email, dan ID-mu tidak dikirim. Tanpa persetujuan, kamu tetap bisa menulis dan menyimpan jurnal.</p>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> Saya setuju teks belajar saya diproses oleh AI untuk fitur-fitur ini.</label>
      </fieldset>
      {err ? <Alert tone="error">{err}</Alert> : null}
      <Button type="submit" disabled={busy}>{busy ? "Menyimpan…" : "Mulai belajar"}</Button>
    </form>
  );
}
