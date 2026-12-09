"use client";
import { useEffect, useState } from "react";
import { readLegacyJournals, type LegacyEntry } from "@/lib/legacy-import/reader";
import { api, ClientApiError } from "@/lib/http/client";
import { Alert, Button, Card } from "@/components/ui";

export function ImportClient() {
  const [entries, setEntries] = useState<LegacyEntry[] | null | undefined>(undefined);
  const [consent, setConsent] = useState(false);
  const [progress, setProgress] = useState<{ done: number; imported: number; skipped: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { readLegacyJournals().then(setEntries).catch(() => setEntries(null)); }, []);
  async function run() {
    if (!entries) return;
    setErr(null);
    let imported = 0, skipped = 0;
    for (let i = 0; i < entries.length; i += 50) {
      const batch = entries.slice(i, i + 50);
      try {
        const r = await api<{ imported: number; skipped: number }>("/api/import/legacy", { body: { entries: batch } });
        imported += r.imported; skipped += r.skipped;
        setProgress({ done: Math.min(entries.length, i + 50), imported, skipped });
      } catch (e) { setErr(e instanceof ClientApiError ? e.userMessage : "Impor terhenti."); return; }
    }
  }
  if (entries === undefined) return <p role="status" className="text-muted">Memeriksa browser ini…</p>;
  if (!entries || entries.length === 0) return <Card><p>Tidak ada jurnal versi lama di browser ini.</p><p className="mt-1 text-sm text-muted">Impor hanya bisa dilakukan di browser dan perangkat yang dulu dipakai untuk versi lama.</p></Card>;
  return (
    <Card className="space-y-3">
      <p>Ditemukan <strong className="tabular">{entries.length}</strong> jurnal versi lama. Tanggal asli dan status sematan dipertahankan. Umpan balik lama disimpan sebagai teks biasa. Impor bisa diulang tanpa membuat duplikat.</p>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />Saya setuju jurnal ini dikirim dan disimpan di akunku.</label>
      <Button disabled={!consent || (progress?.done ?? 0) >= entries.length} onClick={run}>Impor sekarang</Button>
      {progress ? <Alert tone="success"><span className="tabular">{progress.done}/{entries.length}</span> diproses · {progress.imported} diimpor · {progress.skipped} sudah ada sebelumnya.</Alert> : null}
      {err ? <Alert tone="error">{err} Jalankan lagi; jurnal yang sudah masuk tidak akan terduplikasi.</Alert> : null}
      <p className="text-xs text-muted">Data versi lama di browser ini tidak diubah atau dihapus oleh proses impor.</p>
    </Card>
  );
}
