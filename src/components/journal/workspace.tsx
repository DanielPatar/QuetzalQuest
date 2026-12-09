"use client";
import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, ClientApiError } from "@/lib/http/client";
import { Alert, Badge, Button, PageTitle } from "@/components/ui";
import { JournalEditor, type ServerJournal } from "./editor";
import { EvaluationView, type Evaluation } from "@/components/evaluation/evaluation-view";

type EvalSummary = { id: string; revision: number; status: string; failure_code: string | null; created_at: string; content_version: number; counts_for_stats: boolean };

export function Workspace({ journalId, journal, evaluations, evaluation, categories, fontSize, accent, aiConsent, timeZone }: {
  journalId: string; journal: (ServerJournal & { is_pinned: boolean; archived_at: string | null; category_id: string | null; difficulty: string | null; legacy_feedback_text: string | null }) | null;
  evaluations: EvalSummary[]; evaluation: Evaluation | null; categories: Array<{ id: string; name: string }>;
  fontSize: "s" | "m" | "l"; accent: string; aiConsent: boolean; timeZone: string;
}) {
  const router = useRouter();
  const [ev, setEv] = useState<Evaluation | null>(evaluation);
  const [evaluating, setEvaluating] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState<ServerJournal | null>(journal);
  const [meta, setMeta] = useState({ category: journal?.category_id ?? "", difficulty: journal?.difficulty ?? "", pinned: journal?.is_pinned ?? false, archived: Boolean(journal?.archived_at) });

  const evaluate = useCallback(async (flush: () => Promise<boolean>) => {
    setErr(null); setEvaluating(true);
    try {
      const ok = await flush(); // A-08: the evaluated text equals the editor text
      if (!ok) { setErr("Simpan ke server gagal, jadi evaluasi belum dijalankan. Tulisanmu aman di perangkat ini."); return; }
      const r = await api<{ evaluation: Evaluation }>(`/api/journals/${journalId}/evaluate`, { body: { request_id: crypto.randomUUID() } });
      setEv(r.evaluation);
      router.refresh();
      setTimeout(() => document.getElementById("hasil")?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (e) {
      if (e instanceof ClientApiError && e.code === "EVALUATION_IN_PROGRESS" && e.data.evaluation_id) {
        const r = await api<{ evaluation: Evaluation }>(`/api/evaluations/${e.data.evaluation_id}`).catch(() => null);
        if (r) setEv(r.evaluation);
        setErr("Evaluasi lain untuk jurnal ini sedang berjalan.");
      } else setErr(e instanceof ClientApiError ? e.userMessage : "Evaluasi gagal.");
    } finally { setEvaluating(false); }
  }, [journalId, router]);

  async function patch(body: Record<string, unknown>) {
    try { await api(`/api/journals/${journalId}`, { method: "PATCH", body }); router.refresh(); } catch (e) { setErr(e instanceof ClientApiError ? e.userMessage : "Gagal."); }
  }
  async function remove() {
    if (!window.confirm("Hapus jurnal ini beserta semua evaluasinya? XP dan hari beruntun yang sudah didapat tetap tersimpan. Tindakan ini tidak bisa dibatalkan.")) return;
    try { await api(`/api/journals/${journalId}`, { method: "DELETE" }); router.push("/journal"); } catch (e) { setErr(e instanceof ClientApiError ? e.userMessage : "Gagal menghapus."); }
  }
  const fontClass = { s: "editor-s", m: "editor-m", l: "editor-l" }[fontSize];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PageTitle sub={journal ? `Ditulis ${new Date(journal.written_at).toLocaleString("id-ID", { timeZone, dateStyle: "long", timeStyle: "short" })}` : "Jurnal baru"}>{journal?.title || "Jurnal"}</PageTitle>
        <Link href="/journal" className="text-sm underline">← Semua jurnal</Link>
      </div>
      {!aiConsent ? <Alert tone="warning">Fitur AI belum aktif karena kamu belum memberi persetujuan. <Link className="underline" href="/settings/profile">Aktifkan di Profil</Link>.</Alert> : null}
      <JournalEditor journalId={journalId} server={journal} fontClass={fontClass} onSynced={setSaved} onEvaluateRequest={aiConsent ? evaluate : undefined} evaluating={evaluating} />
      {err ? <Alert tone="error">{err}</Alert> : null}
      {saved ? (
        <details className="rounded-lg border border-line bg-surface p-3 text-sm">
          <summary className="cursor-pointer font-medium">Kategori, tingkat, sematkan, arsip, hapus</summary>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2">Kategori
              <select value={meta.category} onChange={(e) => { setMeta({ ...meta, category: e.target.value }); patch({ categoryId: e.target.value || null }); }} className="rounded border border-line-strong bg-surface-2 px-2 py-1">
                <option value="">—</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={meta.pinned} onChange={(e) => { setMeta({ ...meta, pinned: e.target.checked }); patch({ isPinned: e.target.checked }); }} />Sematkan</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={meta.archived} onChange={(e) => { setMeta({ ...meta, archived: e.target.checked }); patch({ archived: e.target.checked }); }} />Arsipkan</label>
            <Button variant="danger" className="min-h-9" onClick={remove}>Hapus jurnal</Button>
          </div>
        </details>
      ) : null}
      {journal?.legacy_feedback_text ? (
        <details className="rounded-lg border border-line bg-surface p-3 text-sm"><summary className="cursor-pointer font-medium">Umpan balik dari versi lama (teks saja)</summary><p className="mt-2 whitespace-pre-wrap">{journal.legacy_feedback_text}</p></details>
      ) : null}
      {evaluations.length > 1 ? (
        <nav aria-label="Revisi evaluasi" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">Revisi:</span>
          {evaluations.map((e) => <Link key={e.id} href={`/journal/${journalId}?rev=${e.revision}`} className="underline" aria-current={ev?.id === e.id ? "true" : undefined}>
            #{e.revision} {e.status === "failed" ? "(gagal)" : ""}{e.counts_for_stats ? " · dihitung statistik" : ""}</Link>)}
        </nav>
      ) : null}
      {ev ? <EvaluationView key={ev.id} ev={ev} accent={accent} onRetry={() => evaluate(async () => true)} /> : saved?.status === "draft" ? <p className="text-sm text-muted">Belum dievaluasi. <Badge>Draf</Badge></p> : null}
    </div>
  );
}
