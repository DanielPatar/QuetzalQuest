"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ClientApiError } from "@/lib/http/client";
import { Alert, Button, inputCls } from "@/components/ui";

export function AddWord() {
  const [term, setTerm] = useState("");
  const [ctx, setCtx] = useState("");
  const [msg, setMsg] = useState<{ tone: "success" | "error"; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function add(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      const r = await api<{ merged: boolean; item: { enrichment_failed?: boolean } }>("/api/vocabulary", { body: { term, contextSentence: ctx.trim() || null, sourceType: "manual" } });
      setMsg({ tone: "success", t: r.merged ? "Kata ini sudah ada; konteks digabungkan." : r.item.enrichment_failed ? "Disimpan. Detail dari AI tidak tersedia saat ini; kamu bisa mengisinya sendiri." : "Disimpan." });
      setTerm(""); setCtx(""); router.refresh();
    } catch (e) { setMsg({ tone: "error", t: e instanceof ClientApiError ? e.userMessage : "Gagal." }); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={add} className="flex flex-wrap items-end gap-2 rounded-xl border border-line bg-surface p-3" aria-label="Tambah kata">
      <div><label htmlFor="term" className="block text-sm font-medium">Kata atau frasa</label><input id="term" lang="en" required maxLength={80} value={term} onChange={(e) => setTerm(e.target.value)} className={`${inputCls} w-56`} /></div>
      <div className="min-w-0 flex-1"><label htmlFor="ctx" className="block text-sm font-medium">Kalimat contoh milikmu (opsional)</label><input id="ctx" lang="en" maxLength={600} value={ctx} onChange={(e) => setCtx(e.target.value)} className={inputCls} /></div>
      <Button type="submit" disabled={busy || !term.trim()}>{busy ? "Menyimpan…" : "Tambah"}</Button>
      {msg ? <Alert tone={msg.tone} className="w-full">{msg.t}</Alert> : null}
    </form>
  );
}
