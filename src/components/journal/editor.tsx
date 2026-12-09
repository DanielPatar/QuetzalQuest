"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { getDraft, putDraft, saveConflict, registerFlusher, storageAvailable, getCurrentUser, type Draft } from "@/lib/drafts/store";
import { countWords } from "@/lib/text/words";
import { Alert, Button, inputCls } from "@/components/ui";
import { ConflictDialog, type ServerCopy } from "./conflict-dialog";
import { HintPanel } from "./hint-panel";

export type ServerJournal = ServerCopy & { content_version: number; status: string; written_at: string };
type SaveState = "idle" | "saving" | "saved" | "offline" | "error" | "readonly";
const STATUS_TEXT: Record<SaveState, string> = {
  idle: "", saving: "Menyimpan…", saved: "Tersimpan", offline: "Offline: tersimpan di perangkat", error: "Gagal menyimpan, mencoba lagi", readonly: "Hanya baca",
};

/**
 * Bilingual editor with autosave (JRN-01..05, DESIGN §5.6): L1 memory → L2 IndexedDB after 1 s idle →
 * L3 server via compare-and-swap at most every 10 s and on blur/hide/evaluate. Never discards text.
 */
export function JournalEditor({ journalId, server, fontClass, onSynced, onEvaluateRequest, evaluating }: {
  journalId: string; server: ServerJournal | null; fontClass: string;
  onSynced?: (j: ServerJournal) => void; onEvaluateRequest?: (flush: () => Promise<boolean>) => void; evaluating?: boolean;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(server?.title ?? "");
  const [idText, setIdText] = useState(server?.id_text ?? "");
  const [enText, setEnText] = useState(server?.en_text ?? "");
  const [state, setState] = useState<SaveState>("idle");
  const [failures, setFailures] = useState(0);
  const [conflict, setConflict] = useState<{ local: Draft; server: ServerJournal } | null>(null);
  const [readOnly, setReadOnly] = useState(false);
  const [noStorage, setNoStorage] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [limitError, setLimitError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const draft = useRef<Draft | null>(null);
  const inflight = useRef<Promise<boolean> | null>(null);
  const backoff = useRef(0);
  const nextAttempt = useRef(0);
  const releaseLock = useRef<(() => void) | null>(null);
  const idRef = useRef<HTMLTextAreaElement>(null);
  const userId = getCurrentUser() ?? "";

  // ---- initial load: reconcile local draft with server copy (JRN-04) ----
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const local = await getDraft(journalId);
      if (cancelled) return;
      const base = server?.content_version ?? 0;
      if (local && local.dirty) {
        const differs = !server || local.idText !== server.id_text || local.enText !== server.en_text || (local.title ?? "") !== (server.title ?? "");
        if (server && local.baseVersion < server.content_version && differs) {
          await saveConflict({ journalId, userId, title: local.title, idText: local.idText, enText: local.enText, createdAt: Date.now() });
          setConflict({ local, server });
        } else if (differs) {
          setTitle(local.title ?? ""); setIdText(local.idText); setEnText(local.enText);
          draft.current = { ...local, baseVersion: Math.max(local.baseVersion, local.baseVersion) };
        } else {
          draft.current = { ...local, dirty: false, baseVersion: base };
          await putDraft(draft.current);
        }
      } else {
        draft.current = { key: journalId, userId, title: server?.title ?? null, idText: server?.id_text ?? "", enText: server?.en_text ?? "", baseVersion: base, localRev: local?.localRev ?? 0, dirty: false, updatedAt: Date.now() };
      }
      setNoStorage(!storageAvailable());
      setLoaded(true);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [journalId]);

  // ---- one writer per journal per browser (DESIGN §5.6.3) ----
  const acquire = useCallback((steal: boolean) => {
    if (!("locks" in navigator)) return; // fallback: server CAS still prevents silent overwrite
    navigator.locks.request(`journal:${journalId}`, steal ? { steal: true } : { ifAvailable: true }, (lock) => {
      if (!lock) { setReadOnly(true); setState("readonly"); return; }
      setReadOnly(false); setState((s) => (s === "readonly" ? "idle" : s));
      return new Promise<void>((resolve) => { releaseLock.current = resolve; });
    }).catch(() => { setReadOnly(true); setState("readonly"); }); // stolen by another tab
    if (steal) new BroadcastChannel("qq-drafts").postMessage({ type: "taken-over", journalId });
  }, [journalId]);
  useEffect(() => {
    acquire(false);
    const bc = "BroadcastChannel" in window ? new BroadcastChannel("qq-drafts") : null;
    if (bc) bc.onmessage = (e) => { if (e.data?.journalId === journalId && e.data.type === "server-synced") router.refresh(); };
    return () => { releaseLock.current?.(); bc?.close(); };
  }, [acquire, journalId, router]);

  // ---- sync to server ----
  const sync = useCallback(async (opts: { reason?: "conflict_overwrite" } = {}): Promise<boolean> => {
    const d = draft.current;
    if (!d || readOnly) return !d?.dirty;
    if (!d.dirty && !opts.reason) return true;
    if (inflight.current) return inflight.current;
    if (!navigator.onLine) { setState("offline"); return false; }
    const sent = { ...d };
    setState("saving");
    inflight.current = (async () => {
      try {
        const res = await fetch("/api/journals", { method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin", keepalive: true,
          body: JSON.stringify({ id: journalId, baseVersion: sent.baseVersion, title: sent.title || null, idText: sent.idText, enText: sent.enText, ...(opts.reason ? { reason: opts.reason } : {}) }) });
        const body = await res.json().catch(() => ({}));
        if (res.ok) {
          const j = body.journal as ServerJournal;
          const cur = draft.current!;
          draft.current = { ...cur, baseVersion: j.content_version, dirty: cur.localRev !== sent.localRev, lastSyncError: null };
          await putDraft(draft.current);
          backoff.current = 0; setFailures(0); setSessionExpired(false); setLimitError(null);
          setState(draft.current.dirty ? "saving" : "saved");
          onSynced?.(j);
          if ("BroadcastChannel" in window) new BroadcastChannel("qq-drafts").postMessage({ type: "server-synced", journalId });
          if (window.location.search.includes("new=1")) window.history.replaceState(null, "", `/journal/${journalId}`);
          return !draft.current.dirty;
        }
        if (res.status === 409) {
          const server = body.error.server as ServerJournal;
          await saveConflict({ journalId, userId, title: sent.title, idText: sent.idText, enText: sent.enText, createdAt: Date.now() });
          setConflict({ local: draft.current!, server });
          setState("error");
          return false;
        }
        if (res.status === 401) { setSessionExpired(true); setState("error"); return false; }
        if (res.status === 400 || res.status === 413) { setLimitError("Teks melebihi batas 6.000 karakter. Tulisan tetap tersimpan di perangkat ini."); setState("error"); return false; }
        throw new Error(String(res.status));
      } catch {
        setFailures((f) => f + 1);
        backoff.current = Math.min(60_000, backoff.current ? backoff.current * 2 : 2_000);
        nextAttempt.current = Date.now() + backoff.current;
        draft.current = { ...draft.current!, lastSyncError: "network" };
        await putDraft(draft.current);
        setState(navigator.onLine ? "error" : "offline");
        return false;
      } finally {
        inflight.current = null;
      }
    })();
    return inflight.current;
  }, [journalId, onSynced, readOnly, userId]);

  useEffect(() => registerFlusher(async () => { await sync(); }), [sync]);

  // ---- write L2 after 1 s idle; sync loop every 10 s (3 s when IndexedDB is unavailable) ----
  useEffect(() => {
    if (!loaded || readOnly || conflict) return;
    const d = draft.current;
    if (!d) return;
    const changed = d.idText !== idText || d.enText !== enText || (d.title ?? "") !== title;
    if (!changed) return;
    const t = setTimeout(async () => {
      draft.current = { ...draft.current!, title: title || null, idText, enText, dirty: true, localRev: draft.current!.localRev + 1, updatedAt: Date.now() };
      await putDraft(draft.current);
      setNoStorage(!storageAvailable());
      setState((s) => (s === "saved" || s === "idle" ? "saving" : s));
    }, 1000);
    return () => clearTimeout(t);
  }, [idText, enText, title, loaded, readOnly, conflict]);

  useEffect(() => {
    const period = noStorage ? 3_000 : 10_000;
    const i = setInterval(() => { if (draft.current?.dirty && Date.now() >= nextAttempt.current) void sync(); }, period);
    const vis = () => { if (document.visibilityState === "hidden") void sync(); };
    const online = () => { nextAttempt.current = 0; void sync(); };
    const unload = (e: BeforeUnloadEvent) => { if (draft.current?.dirty && !storageAvailable()) { e.preventDefault(); } };
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("online", online);
    window.addEventListener("beforeunload", unload);
    return () => { clearInterval(i); document.removeEventListener("visibilitychange", vis); window.removeEventListener("online", online); window.removeEventListener("beforeunload", unload); };
  }, [sync, noStorage]);

  // ---- Ctrl/Cmd+S forces a save, Ctrl/Cmd+Enter evaluates ----
  const flushNow = useCallback(async () => {
    const d = draft.current;
    if (d && (d.idText !== idText || d.enText !== enText || (d.title ?? "") !== title)) {
      draft.current = { ...d, title: title || null, idText, enText, dirty: true, localRev: d.localRev + 1, updatedAt: Date.now() };
      await putDraft(draft.current);
    }
    return sync();
  }, [idText, enText, title, sync]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); void flushNow(); }
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && onEvaluateRequest) { e.preventDefault(); onEvaluateRequest(flushNow); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [flushNow, onEvaluateRequest]);

  const idWords = countWords(idText), enWords = countWords(enText);
  const resolveConflict = async (choice: "local" | "server" | "copy") => {
    if (!conflict) return;
    const { local, server: srv } = conflict;
    if (choice === "local") {
      draft.current = { ...local, baseVersion: srv.content_version, dirty: true, localRev: local.localRev + 1 };
      await putDraft(draft.current);
      setTitle(local.title ?? ""); setIdText(local.idText); setEnText(local.enText);
      setConflict(null);
      await sync({ reason: "conflict_overwrite" });
    } else {
      if (choice === "copy") {
        const newId = crypto.randomUUID();
        await putDraft({ key: newId, userId, title: local.title ? `${local.title} (salinan)` : "Salinan dari perangkat", idText: local.idText, enText: local.enText, baseVersion: 0, localRev: 1, dirty: true, updatedAt: Date.now() });
        await fetch("/api/journals", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: newId, baseVersion: 0, title: local.title ? `${local.title} (salinan)` : "Salinan dari perangkat", idText: local.idText, enText: local.enText }) }).catch(() => {});
      }
      draft.current = { key: journalId, userId, title: srv.title, idText: srv.id_text, enText: srv.en_text, baseVersion: srv.content_version, localRev: local.localRev + 1, dirty: false, updatedAt: Date.now() };
      await putDraft(draft.current);
      setTitle(srv.title ?? ""); setIdText(srv.id_text); setEnText(srv.en_text);
      setConflict(null); setState("saved");
      onSynced?.(srv);
    }
  };

  return (
    <div className="space-y-4">
      {readOnly ? (
        <Alert tone="warning">Jurnal ini sedang dibuka di tab lain. <button type="button" className="ml-2 underline" onClick={() => acquire(true)}>Ambil alih</button></Alert>
      ) : null}
      {noStorage ? <Alert tone="warning">Penyimpanan perangkat tidak tersedia; tulisan hanya tersimpan saat online.</Alert> : null}
      {sessionExpired ? <Alert tone="error">Sesi berakhir. Tulisanmu aman di perangkat ini. <a className="underline" href={`/login?next=/journal/${journalId}`}>Masuk lagi</a> untuk menyinkronkan.</Alert> : null}
      {limitError ? <Alert tone="error">{limitError}</Alert> : null}
      {failures >= 3 ? (
        <Alert tone="error">Gagal menyimpan ke server {failures} kali. Tulisanmu tetap ada di perangkat ini.
          <span className="ml-2 inline-flex gap-2">
            <button type="button" className="underline" onClick={() => { nextAttempt.current = 0; void sync(); }}>Coba sekarang</button>
            <button type="button" className="underline" onClick={() => navigator.clipboard?.writeText(`${title}\n\n${idText}\n\n${enText}`)}>Salin teks</button>
          </span>
        </Alert>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="title" className="sr-only">Judul (opsional)</label>
        <input id="title" value={title} maxLength={120} disabled={readOnly || !!conflict} onChange={(e) => setTitle(e.target.value)} placeholder="Judul (opsional)" className={clsx(inputCls, "font-display text-lg")} />
        <p aria-live="polite" className="shrink-0 text-sm text-muted" data-testid="save-status">{STATUS_TEXT[state]}</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="id-text" className="block text-sm font-medium">Bahasa Indonesia</label>
          <textarea id="id-text" ref={idRef} lang="id" value={idText} maxLength={6000} disabled={readOnly || !!conflict} onChange={(e) => setIdText(e.target.value)}
            rows={12} className={clsx(inputCls, fontClass, "min-h-[22rem] resize-y")} placeholder="Ceritakan harimu dalam bahasa Indonesia…" />
          <p className="flex justify-between text-xs text-muted"><span className="tabular">{idWords} kata</span>{idText.length > 5400 ? <span className="tabular text-amber">{idText.length}/6000 karakter</span> : null}</p>
        </div>
        <div className="space-y-1">
          <label htmlFor="en-text" className="block text-sm font-medium">Terjemahanmu (bahasa Inggris)</label>
          <textarea id="en-text" lang="en" value={enText} maxLength={6000} disabled={readOnly || !!conflict} onChange={(e) => setEnText(e.target.value)}
            rows={12} className={clsx(inputCls, fontClass, "min-h-[22rem] resize-y")} placeholder="Write your own English version here…" />
          <p className="flex justify-between text-xs text-muted"><span className="tabular">{enWords} kata</span>{enText.length > 5400 ? <span className="tabular text-amber">{enText.length}/6000 karakter</span> : null}</p>
        </div>
      </div>
      {loaded ? <HintPanel journalId={journalId} sourceRef={idRef} ensureSaved={flushNow} /> : null}
      {onEvaluateRequest ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => onEvaluateRequest(flushNow)} disabled={evaluating || readOnly || !idText.trim() || !enText.trim()}>{evaluating ? "Mengevaluasi…" : "Evaluasi"}</Button>
          <span className="text-sm text-muted">Ctrl/Cmd + Enter. Teks terbaru disimpan dulu sebelum dievaluasi.</span>
        </div>
      ) : null}
      {conflict ? <ConflictDialog local={conflict.local} server={conflict.server} onChoose={resolveConflict} /> : null}
    </div>
  );
}
