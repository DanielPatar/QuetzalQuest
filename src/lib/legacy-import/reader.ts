"use client";
export type LegacyEntry = { legacyId: number; idContent: string; enContent: string; date: string; feedback: string | null; isPinned: boolean };

/**
 * Reads the old app's IndexedDB "EnglishJournalDB" v1 / "journals" READ-ONLY (IMP-01).
 * Never creates or modifies the legacy database: if it does not exist, the upgrade is aborted.
 */
export async function readLegacyJournals(): Promise<LegacyEntry[] | null> {
  if (typeof indexedDB === "undefined") return null;
  if (indexedDB.databases) {
    const list = await indexedDB.databases().catch(() => null);
    if (list && !list.some((d) => d.name === "EnglishJournalDB")) return null;
  }
  return new Promise((resolve) => {
    const req = indexedDB.open("EnglishJournalDB");
    req.onupgradeneeded = () => { req.transaction?.abort(); };
    req.onerror = () => resolve(null);
    req.onsuccess = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("journals")) { db.close(); return resolve(null); }
      const all = db.transaction("journals", "readonly").objectStore("journals").getAll();
      all.onsuccess = () => {
        db.close();
        const rows = (all.result as Array<Record<string, unknown>>).filter((r) => typeof r.id === "number").map((r) => ({
          legacyId: r.id as number,
          idContent: String(r.idContent ?? "").slice(0, 6000),
          enContent: String(r.enContent ?? "").slice(0, 6000),
          date: typeof r.date === "string" ? r.date.slice(0, 40) : new Date().toISOString(),
          feedback: typeof r.feedback === "string" ? r.feedback.slice(0, 60000) : null,
          isPinned: r.isPinned === true,
        }));
        resolve(rows);
      };
      all.onerror = () => { db.close(); resolve(null); };
    };
  });
}
