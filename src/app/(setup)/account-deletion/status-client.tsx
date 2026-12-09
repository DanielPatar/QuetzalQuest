"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { wipeLocal } from "@/lib/drafts/store";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Alert, Button } from "@/components/ui";

export function DeletionStatusClient({ status, reference }: { status: string; reference: string | null }) {
  const [legacy, setLegacy] = useState(false);
  const [cleared, setCleared] = useState(false);
  useEffect(() => { if (status === "completed") { supabaseBrowser().auth.signOut().catch(() => {}); wipeLocal(false).then(() => setCleared(true)).catch(() => {}); } }, [status]);
  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl font-semibold">Penghapusan akun</h1>
      {status === "completed" ? <Alert tone="success">Akun dan semua datamu sudah dihapus.</Alert>
        : <Alert tone="warning">Penghapusan sedang diproses (ref {reference}). Akun dikunci selama proses ini dan akan dicoba ulang otomatis. Data tidak bisa diubah sampai selesai.</Alert>}
      <div className="space-y-2 rounded-lg border border-line p-3 text-sm">
        <p>{cleared ? "Draf jurnal di browser ini sudah dihapus." : "Draf jurnal di browser ini akan dihapus setelah penghapusan selesai."}</p>
        <label className="flex items-center gap-2"><input type="checkbox" checked={legacy} onChange={(e) => setLegacy(e.target.checked)} />Hapus juga jurnal versi lama (EnglishJournalDB) di browser ini</label>
        <Button variant="secondary" disabled={!legacy} onClick={async () => { await wipeLocal(true); setLegacy(false); setCleared(true); }}>Hapus jurnal versi lama</Button>
      </div>
      <Link className="underline" href="/">Kembali ke beranda</Link>
    </div>
  );
}
