"use client";
/**
 * Local draft store (DESIGN §5.6.1): IndexedDB "quetzalquest" with stores "drafts" and "conflicts".
 * Separate from the legacy "EnglishJournalDB", which is only ever opened read-only by the importer.
 * If IndexedDB is unavailable, an in-memory fallback is used and `storageAvailable()` reports false.
 */
export type Draft = {
  key: string; userId: string; title: string | null; idText: string; enText: string;
  baseVersion: number; localRev: number; dirty: boolean; updatedAt: number; lastSyncError?: string | null;
};
export type ConflictCopy = { id?: number; journalId: string; userId: string; title: string | null; idText: string; enText: string; createdAt: number };

const DB = "quetzalquest";
let dbp: Promise<IDBDatabase | null> | null = null;
const mem = { drafts: new Map<string, Draft>(), conflicts: [] as ConflictCopy[] };
let available = true;
let currentUser: string | null = null;

export function setCurrentUser(id: string) { currentUser = id; }
export function getCurrentUser() { return currentUser; }
export function storageAvailable() { return available; }

function open(): Promise<IDBDatabase | null> {
  if (dbp) return dbp;
  dbp = new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") throw new Error("no idb");
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains("drafts")) db.createObjectStore("drafts", { keyPath: "key" }).createIndex("userId", "userId");
        if (!db.objectStoreNames.contains("conflicts")) db.createObjectStore("conflicts", { keyPath: "id", autoIncrement: true }).createIndex("userId", "userId");
      };
      r.onsuccess = () => { navigator.storage?.persist?.().catch(() => {}); resolve(r.result); };
      r.onerror = () => { available = false; resolve(null); };
      r.onblocked = () => { available = false; resolve(null); };
    } catch { available = false; resolve(null); }
  });
  return dbp;
}

function tx<T>(store: "drafts" | "conflicts", mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then((db) => new Promise<T>((resolve, reject) => {
    if (!db) return reject(new Error("unavailable"));
    try {
      const t = db.transaction(store, mode);
      const req = fn(t.objectStore(store));
      t.oncomplete = () => resolve(req.result);
      t.onerror = () => { if (t.error?.name === "QuotaExceededError") available = false; reject(t.error); };
      t.onabort = () => { if (t.error?.name === "QuotaExceededError") available = false; reject(t.error); };
    } catch (e) { reject(e); }
  }));
}

export async function getDraft(key: string): Promise<Draft | null> {
  try { const d = await tx<Draft | undefined>("drafts", "readonly", (s) => s.get(key)); return d && d.userId === currentUser ? d : null; }
  catch { const d = mem.drafts.get(key); return d && d.userId === currentUser ? d : null; }
}
export async function putDraft(d: Draft): Promise<void> {
  mem.drafts.set(d.key, d);
  try { await tx("drafts", "readwrite", (s) => s.put(d)); } catch { available = false; }
}
export async function deleteDraft(key: string): Promise<void> {
  mem.drafts.delete(key);
  try { await tx("drafts", "readwrite", (s) => s.delete(key)); } catch { /* ignore */ }
}
async function allDrafts(): Promise<Draft[]> {
  try { return await tx<Draft[]>("drafts", "readonly", (s) => s.getAll()); } catch { return [...mem.drafts.values()]; }
}
export async function listDirtyDrafts(): Promise<Draft[]> {
  return (await allDrafts()).filter((d) => d.dirty && d.userId === currentUser);
}
/** Clean sync → drop non-dirty drafts of this user; also prune other synced drafts older than 30 days. */
export async function clearSyncedDrafts(): Promise<void> {
  const cutoff = Date.now() - 30 * 86400_000;
  for (const d of await allDrafts()) if (!d.dirty && (d.userId === currentUser || d.updatedAt < cutoff)) await deleteDraft(d.key);
}
export async function saveConflict(c: ConflictCopy): Promise<void> {
  mem.conflicts.push(c);
  try { await tx("conflicts", "readwrite", (s) => s.add(c)); } catch { available = false; }
}
export async function listConflicts(): Promise<ConflictCopy[]> {
  let list: ConflictCopy[];
  try { list = await tx<ConflictCopy[]>("conflicts", "readonly", (s) => s.getAll()); } catch { list = mem.conflicts; }
  return list.filter((c) => c.userId === currentUser);
}
export async function deleteConflict(id: number): Promise<void> {
  mem.conflicts = mem.conflicts.filter((c) => c.id !== id);
  try { await tx("conflicts", "readwrite", (s) => s.delete(id)); } catch { /* ignore */ }
}
/** Account deletion clears all local data (DESIGN §9.7 step 5). */
export async function wipeLocal(alsoLegacy: boolean): Promise<void> {
  try { (await open())?.close(); } catch { /* ignore */ }
  dbp = null;
  await new Promise<void>((r) => { const q = indexedDB.deleteDatabase(DB); q.onsuccess = q.onerror = q.onblocked = () => r(); });
  if (alsoLegacy) await new Promise<void>((r) => { const q = indexedDB.deleteDatabase("EnglishJournalDB"); q.onsuccess = q.onerror = q.onblocked = () => r(); });
}

// Active editors register a flush so sign-out / navigation can push pending text first.
const flushers = new Set<() => Promise<void>>();
export function registerFlusher(f: () => Promise<void>) { flushers.add(f); return () => { flushers.delete(f); }; }
export async function flushAll(): Promise<void> {
  await Promise.all([...flushers].map((f) => f().catch(() => {})));
  for (const d of await listDirtyDrafts()) {
    try {
      const res = await fetch("/api/journals", { method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ id: d.key, baseVersion: d.baseVersion, title: d.title, idText: d.idText, enText: d.enText }) });
      if (res.ok) {
        const { journal } = await res.json();
        const now = await getDraft(d.key);
        if (now && now.localRev === d.localRev) await putDraft({ ...now, dirty: false, baseVersion: journal.content_version, lastSyncError: null });
      }
    } catch { /* stays dirty */ }
  }
}
