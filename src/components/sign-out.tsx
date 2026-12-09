"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { listDirtyDrafts, clearSyncedDrafts, flushAll } from "@/lib/drafts/store";

/** Sign-out with unsynced-draft protection (JRN-04c, DESIGN §5.6.6). Drafts are never silently deleted. */
export function SignOutButton() {
  const [dirty, setDirty] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function out(keepLocal: boolean) {
    setBusy(true);
    if (!keepLocal) await clearSyncedDrafts().catch(() => {});
    await supabaseBrowser().auth.signOut();
    router.replace("/login"); router.refresh();
  }
  async function start() {
    setBusy(true);
    await flushAll().catch(() => {});
    const n = (await listDirtyDrafts().catch(() => [])).length;
    setBusy(false);
    if (n === 0) return out(false);
    setDirty(n);
  }
  if (dirty !== null) {
    return (
      <div role="alertdialog" aria-labelledby="so-title" className="space-y-2 rounded-lg border border-amber p-3 text-sm">
        <p id="so-title" className="font-medium">Ada {dirty} tulisan yang belum tersinkron.</p>
        <div className="flex flex-col gap-1">
          <button type="button" className="rounded border border-line-strong px-2 py-1" disabled={busy} onClick={async () => { setBusy(true); await flushAll().catch(() => {}); const n = (await listDirtyDrafts().catch(() => [])).length; setBusy(false); if (n === 0) out(false); else setDirty(n); }}>Coba sinkronkan</button>
          <button type="button" className="rounded border border-line-strong px-2 py-1" disabled={busy} onClick={() => out(true)}>Keluar dan simpan di perangkat ini</button>
          <button type="button" className="rounded px-2 py-1 text-muted" onClick={() => setDirty(null)}>Batal</button>
        </div>
      </div>
    );
  }
  return <button type="button" disabled={busy} onClick={start} className="text-sm text-muted underline-offset-4 hover:underline">Keluar</button>;
}
