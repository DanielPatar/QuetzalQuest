"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { listDirtyDrafts, listConflicts, deleteConflict, type Draft, type ConflictCopy } from "@/lib/drafts/store";
import { Card, Button } from "@/components/ui";

/** "Draf yang belum diselesaikan": unsynced drafts and kept conflict copies on this device (DESIGN §5.6.4). */
export function LocalDrafts() {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [conflicts, setConflicts] = useState<ConflictCopy[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => { listDirtyDrafts().then(setDrafts).catch(() => {}); listConflicts().then(setConflicts).catch(() => {}); }, []);
  if (!drafts.length && !conflicts.length) return null;
  return (
    <Card aria-labelledby="local-drafts" className="border-amber">
      <h2 id="local-drafts" className="font-semibold">Draf yang belum diselesaikan di perangkat ini</h2>
      <ul className="mt-2 space-y-2 text-sm">
        {drafts.map((d) => <li key={d.key}><Link className="underline" href={`/journal/${d.key}${d.baseVersion === 0 ? "?new=1" : ""}`}>{d.title || d.idText.slice(0, 60) || "(tanpa judul)"}</Link> <span className="text-muted">belum tersinkron</span></li>)}
        {conflicts.map((c) => (
          <li key={c.id} className="space-y-1">
            <span>Salinan konflik: {c.title || c.idText.slice(0, 60)} <span className="text-muted">({new Date(c.createdAt).toLocaleString("id-ID")}, disimpan 30 hari)</span></span>
            <div className="flex gap-2"><Button variant="secondary" className="min-h-9" onClick={() => setOpen(open === c.id ? null : c.id!)}>{open === c.id ? "Tutup" : "Lihat"}</Button>
              <Button variant="ghost" className="min-h-9" onClick={async () => { await deleteConflict(c.id!); setConflicts((x) => x.filter((y) => y.id !== c.id)); }}>Buang salinan</Button></div>
            {open === c.id ? <div className="rounded-lg bg-surface-2 p-3"><p className="whitespace-pre-wrap">{c.idText}</p><p lang="en" className="mt-2 whitespace-pre-wrap">{c.enText}</p></div> : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}
