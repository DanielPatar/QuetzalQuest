import "server-only";
import { z } from "zod";
import type { VerifiedUser } from "@/lib/auth/verified-user";
import { withSystem } from "@/lib/db/context";
import { htmlToText } from "@/lib/text/html-to-text";

/** One entry of the old EnglishJournalDB v1 "journals" store (audit A-1). Read in the browser, sent with consent. */
export const LegacyEntrySchema = z.object({
  legacyId: z.number().int().min(0).max(2_147_483_647),
  idContent: z.string().max(6000),
  enContent: z.string().max(6000),
  date: z.string().max(40),
  feedback: z.string().max(60_000).nullable(),
  isPinned: z.boolean(),
}).strict();
export const LegacyBatchSchema = z.object({ entries: z.array(LegacyEntrySchema).min(1).max(50) }).strict();

const PLACEHOLDER = "Menunggu respons AI...";

/** Idempotent on (user, legacy_source, legacy_id): re-running the import never duplicates (IMP-02). */
export async function importLegacyBatch(user: VerifiedUser, entries: z.infer<typeof LegacyEntrySchema>[]) {
  return withSystem(user, async (db, uid) => {
    let imported = 0, skipped = 0;
    for (const e of entries) {
      const written = new Date(e.date);
      const writtenAt = Number.isNaN(written.getTime()) || written.getTime() > Date.now() + 86400_000 ? new Date() : written;
      const fb = e.feedback && e.feedback !== PLACEHOLDER ? htmlToText(e.feedback).slice(0, 20000) : null;
      const r = await db.query(
        `insert into journals (user_id, id_text, en_text, is_pinned, written_at, legacy_source, legacy_id, legacy_feedback_text, title)
         values ($1,$2,$3,$4,$5,'indexeddb_v1',$6,$7,null)
         on conflict (user_id, legacy_source, legacy_id) do nothing returning id`,
        [uid, e.idContent, e.enContent, e.isPinned, writtenAt, e.legacyId, fb || null]);
      if (r.rowCount) imported++; else skipped++;
    }
    return { imported, skipped };
  });
}
