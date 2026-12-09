"use client";
import { useState } from "react";
import { api, ClientApiError } from "@/lib/http/client";
import { Alert, Button, Field, inputCls } from "@/components/ui";

type Init = { displayName: string; level: string; timezone: string; goals: { daily_words: number; weekly_journals: number; daily_reviews: number }; aiConsent: boolean };

export function ProfileForm({ initial }: { initial: Init }) {
  const [v, setV] = useState(initial);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; t: string } | null>(null);
  const zones = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [initial.timezone];
  async function save(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    try {
      await api("/api/me/profile", { method: "PATCH", body: { displayName: v.displayName.trim() || null, level: v.level, timezone: v.timezone, goals: v.goals, aiConsent: v.aiConsent } });
      setMsg({ tone: "success", t: "Tersimpan." });
    } catch (e) { setMsg({ tone: "error", t: e instanceof ClientApiError ? e.userMessage : "Gagal menyimpan." }); }
  }
  return (
    <form onSubmit={save} className="space-y-4">
      <Field id="dn" label="Nama panggilan"><input id="dn" value={v.displayName} maxLength={60} onChange={(e) => setV({ ...v, displayName: e.target.value })} className={inputCls} /></Field>
      <Field id="lvl" label="Perkiraan level (dipakai untuk latihan)"><select id="lvl" value={v.level} onChange={(e) => setV({ ...v, level: e.target.value })} className={inputCls}>{["A1", "A2", "B1", "B2", "C1", "C2"].map((l) => <option key={l}>{l}</option>)}</select></Field>
      <Field id="tz" label="Zona waktu" hint="Riwayat hari beruntun tidak berubah jika zona waktu diganti."><select id="tz" value={v.timezone} onChange={(e) => setV({ ...v, timezone: e.target.value })} className={inputCls}>{zones.map((z) => <option key={z}>{z}</option>)}</select></Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field id="dw" label="Kata per hari"><input id="dw" type="number" min={20} max={1000} value={v.goals.daily_words} onChange={(e) => setV({ ...v, goals: { ...v.goals, daily_words: Number(e.target.value) } })} className={inputCls} /></Field>
        <Field id="wj" label="Jurnal per minggu"><input id="wj" type="number" min={1} max={14} value={v.goals.weekly_journals} onChange={(e) => setV({ ...v, goals: { ...v.goals, weekly_journals: Number(e.target.value) } })} className={inputCls} /></Field>
        <Field id="dr" label="Ulasan kosakata per hari"><input id="dr" type="number" min={5} max={200} value={v.goals.daily_reviews} onChange={(e) => setV({ ...v, goals: { ...v.goals, daily_reviews: Number(e.target.value) } })} className={inputCls} /></Field>
      </div>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={v.aiConsent} onChange={(e) => setV({ ...v, aiConsent: e.target.checked })} className="mt-1" />
        <span>Izinkan teks belajarku diproses Google Gemini untuk evaluasi, bantuan kosakata, latihan, dan tutor. Jika dicabut, fitur AI berhenti; data yang sudah ada tetap tersimpan.</span></label>
      {msg ? <Alert tone={msg.tone}>{msg.t}</Alert> : null}
      <Button type="submit">Simpan</Button>
    </form>
  );
}
