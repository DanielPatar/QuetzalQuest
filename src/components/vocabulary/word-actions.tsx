"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Volume2 } from "lucide-react";
import { api } from "@/lib/http/client";
import { speak } from "@/components/evaluation/speak";
import { inputCls } from "@/components/ui";

export function WordActions({ id, term, translation }: { id: string; term: string; translation: string | null }) {
  const router = useRouter();
  const [edit, setEdit] = useState(false);
  const [tr, setTr] = useState(translation ?? "");
  return (
    <div className="flex flex-wrap items-center gap-3 pt-1 text-sm">
      <button type="button" className="inline-flex items-center gap-1 text-gold" onClick={() => speak(term)}><Volume2 aria-hidden size={14} />Dengarkan</button>
      {edit ? (
        <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); await api(`/api/vocabulary/${id}`, { method: "PATCH", body: { translationId: tr.trim() || null } }).catch(() => {}); setEdit(false); router.refresh(); }}>
          <label htmlFor={`tr-${id}`} className="sr-only">Arti</label><input id={`tr-${id}`} value={tr} maxLength={200} onChange={(e) => setTr(e.target.value)} className={`${inputCls} py-1`} />
          <button className="underline">Simpan</button>
        </form>
      ) : <button type="button" className="underline" onClick={() => setEdit(true)}>Ubah arti</button>}
      <button type="button" className="text-crimson-text underline" onClick={async () => { if (window.confirm(`Hapus "${term}" dari kosakata?`)) { await api(`/api/vocabulary/${id}`, { method: "DELETE" }).catch(() => {}); router.refresh(); } }}>Hapus</button>
    </div>
  );
}
