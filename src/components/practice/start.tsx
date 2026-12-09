"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ClientApiError } from "@/lib/http/client";
import { Alert, Button, Card, inputCls } from "@/components/ui";

export function StartPractice({ skills, initialSkill }: { skills: Array<{ slug: string; name_id: string; category: string }>; initialSkill?: string }) {
  const [skill, setSkill] = useState(initialSkill ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  async function start() {
    setBusy(true); setErr(null);
    try {
      const r = await api<{ sessionId: string }>("/api/practice/sessions", { body: skill ? { skill } : {} });
      router.push(`/practice/session/${r.sessionId}`);
    } catch (e) { setErr(e instanceof ClientApiError ? (e.data.failure === "NO_ITEMS" ? "Soal belum bisa dibuat saat ini. Coba lagi nanti." : e.userMessage) : "Gagal."); setBusy(false); }
  }
  return (
    <Card className="flex flex-wrap items-end gap-3">
      <div><label htmlFor="skill" className="block text-sm font-medium">Fokus (opsional)</label>
        <select id="skill" value={skill} onChange={(e) => setSkill(e.target.value)} className={`${inputCls} w-72`}>
          <option value="">Otomatis dari kelemahanku</option>{skills.map((s) => <option key={s.slug} value={s.slug}>{s.name_id}</option>)}</select></div>
      <Button onClick={start} disabled={busy}>{busy ? "Menyiapkan soal…" : "Mulai latihan"}</Button>
      {err ? <Alert tone="error" className="w-full">{err}</Alert> : null}
    </Card>
  );
}
