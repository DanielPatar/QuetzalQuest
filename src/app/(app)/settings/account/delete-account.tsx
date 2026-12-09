"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ClientApiError } from "@/lib/http/client";
import { Alert, Button, Card, inputCls } from "@/components/ui";

export function DeleteAccount() {
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function del() {
    setBusy(true); setErr(null);
    try {
      await api("/api/account/delete", { body: { confirmation: text } });
      router.replace("/account-deletion"); router.refresh();
    } catch (e) {
      setErr(e instanceof ClientApiError ? e.userMessage : "Gagal."); setBusy(false);
    }
  }
  return (
    <Card className="border-crimson">
      <h2 className="font-semibold text-crimson-text">Hapus akun</h2>
      <p className="mt-1 text-sm">Semua jurnal, evaluasi, kosakata, latihan, percakapan tutor, dan akunmu dihapus permanen. Salinan cadangan database penyedia dapat masih memuatnya sampai masa retensinya habis. Unduh ekspor dulu jika perlu.</p>
      <label htmlFor="confirm" className="mt-3 block text-sm">Ketik <strong>HAPUS</strong> untuk konfirmasi</label>
      <input id="confirm" value={text} onChange={(e) => setText(e.target.value)} className={`${inputCls} mt-1 max-w-xs`} autoComplete="off" />
      {err ? <Alert tone="error" className="mt-2">{err} {err.includes("masuk ulang") ? <a className="underline" href="/login?reauth=1&next=/settings/account">Masuk ulang</a> : null}</Alert> : null}
      <Button variant="danger" className="mt-3" disabled={text !== "HAPUS" || busy} onClick={del}>{busy ? "Menghapus…" : "Hapus akun permanen"}</Button>
    </Card>
  );
}
