"use client";
import { useState } from "react";
import { api } from "@/lib/http/client";
import { applyTheme, type Theme } from "@/components/theme-toggle";
import { speak } from "@/components/evaluation/speak";
import { Alert, Button, Field, inputCls } from "@/components/ui";

type Prefs = { theme?: Theme; font_size?: "s" | "m" | "l"; accent?: "en-US" | "en-GB" | "en-AU"; tts_rate?: number; reduced_motion?: boolean };

export function PreferencesForm({ initial }: { initial: Prefs }) {
  const [p, setP] = useState<Required<Prefs>>({ theme: initial.theme ?? "system", font_size: initial.font_size ?? "m", accent: initial.accent ?? "en-US", tts_rate: initial.tts_rate ?? 1, reduced_motion: initial.reduced_motion ?? false });
  const [ok, setOk] = useState<boolean | null>(null);
  async function save() {
    applyTheme(p.theme);
    try { localStorage.setItem("qq-reduced-motion", p.reduced_motion ? "1" : "0"); } catch { /* ignore */ }
    document.documentElement.classList.toggle("reduced-motion", p.reduced_motion);
    try { await api("/api/me/profile", { method: "PATCH", body: { preferences: p } }); setOk(true); } catch { setOk(false); }
  }
  return (
    <div className="space-y-4">
      <fieldset className="space-y-1"><legend className="text-sm font-medium">Tema</legend>
        {([["system", "Ikuti sistem (bawaan)"], ["light", "Terang"], ["dark", "Gelap"]] as const).map(([v, l]) => <label key={v} className="flex items-center gap-2 text-sm"><input type="radio" name="theme" checked={p.theme === v} onChange={() => setP({ ...p, theme: v })} />{l}</label>)}
      </fieldset>
      <Field id="fs" label="Ukuran huruf editor"><select id="fs" value={p.font_size} onChange={(e) => setP({ ...p, font_size: e.target.value as Prefs["font_size"] & string })} className={inputCls}><option value="s">Kecil</option><option value="m">Sedang</option><option value="l">Besar</option></select></Field>
      <Field id="ac" label="Aksen suara bahasa Inggris" hint="Suara yang tersedia tergantung perangkat dan browsermu."><select id="ac" value={p.accent} onChange={(e) => setP({ ...p, accent: e.target.value as Prefs["accent"] & string })} className={inputCls}><option value="en-US">Amerika (en-US)</option><option value="en-GB">Inggris (en-GB)</option><option value="en-AU">Australia (en-AU)</option></select></Field>
      <Field id="rate" label={`Kecepatan suara: ${p.tts_rate.toFixed(1)}×`}><input id="rate" type="range" min={0.5} max={1.5} step={0.1} value={p.tts_rate} onChange={(e) => setP({ ...p, tts_rate: Number(e.target.value) })} className="w-full" /></Field>
      <Button variant="secondary" onClick={() => speak("This is how corrections will sound.", p.accent, p.tts_rate)}>Coba suara</Button>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={p.reduced_motion} onChange={(e) => setP({ ...p, reduced_motion: e.target.checked })} />Kurangi animasi</label>
      {ok === true ? <Alert tone="success">Tersimpan.</Alert> : ok === false ? <Alert tone="error">Gagal menyimpan ke akun; tema tetap diterapkan di perangkat ini.</Alert> : null}
      <Button onClick={save}>Simpan</Button>
    </div>
  );
}
