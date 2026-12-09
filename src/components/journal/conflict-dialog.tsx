"use client";
import { useEffect, useRef } from "react";
import { wordDiff } from "@/lib/text/diff";
import type { Draft } from "@/lib/drafts/store";
import { Button } from "@/components/ui";

export type ServerCopy = { id: string; title: string | null; id_text: string; en_text: string; updated_at: string };

function Diff({ a, b }: { a: string; b: string }) {
  return (
    <p className="whitespace-pre-wrap text-sm">{wordDiff(a, b).map((p, i) => p.type === "same" ? <span key={i}>{p.text}</span>
      : p.type === "del" ? <del key={i} className="bg-crimson/15"><span className="sr-only">hanya di server: </span>{p.text}</del>
      : <ins key={i} className="bg-emerald/15 font-semibold"><span className="sr-only">hanya di perangkat: </span>{p.text}</ins>)}</p>
  );
}

/** Conflict dialog (JRN-04, DESIGN §5.6.4). It cannot be dismissed into a state where either version is lost. */
export function ConflictDialog({ local, server, onChoose }: { local: Draft; server: ServerCopy; onChoose: (c: "local" | "server" | "copy") => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  const fmt = (t: number | string) => new Date(t).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
  return (
    <dialog ref={ref} aria-labelledby="conflict-title" onCancel={(e) => e.preventDefault()} className="m-auto w-[min(56rem,95vw)] rounded-xl border border-line bg-surface p-5 text-ink backdrop:bg-black/50">
      <h2 id="conflict-title" className="font-display text-xl font-semibold">Ada versi lebih baru di perangkat ini</h2>
      <p className="mt-1 text-sm text-muted">Jurnal ini diubah di tempat lain. Diubah di perangkat ini {fmt(local.updatedAt)} · di server {fmt(server.updated_at)}. Kedua versi tetap disimpan sampai kamu memilih.</p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <section aria-label="Perbedaan teks Indonesia"><h3 className="text-sm font-semibold">Bahasa Indonesia</h3><Diff a={server.id_text} b={local.idText} /></section>
        <section aria-label="Perbedaan teks Inggris" lang="en"><h3 className="text-sm font-semibold" lang="id">Bahasa Inggris</h3><Diff a={server.en_text} b={local.enText} /></section>
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button onClick={() => { ref.current?.close(); onChoose("local"); }}>Pakai versi perangkat ini</Button>
        <Button variant="secondary" onClick={() => { ref.current?.close(); onChoose("server"); }}>Pakai versi server</Button>
        <Button variant="secondary" onClick={() => { ref.current?.close(); onChoose("copy"); }}>Simpan versi perangkat sebagai jurnal baru</Button>
      </div>
      <p className="mt-3 text-xs text-muted">Jika memilih versi server, salinan dari perangkat tetap tersimpan selama 30 hari di &quot;Draf yang belum diselesaikan&quot;.</p>
    </dialog>
  );
}
