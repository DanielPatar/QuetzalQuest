import { z } from "zod";

export const uuid = z.uuid();
const text6000 = z.string().max(6000);

/** Autosave / create payload. Strict: unknown keys such as user_id are rejected (DESIGN §6.3.2). */
export const UpsertJournalSchema = z.object({
  id: uuid,
  baseVersion: z.number().int().min(0),           // 0 = create
  title: z.string().max(120).nullable(),
  idText: text6000,
  enText: text6000,
  categoryId: uuid.nullable().optional(),
  promptId: uuid.nullable().optional(),
  difficulty: z.enum(["santai", "menengah", "menantang"]).nullable().optional(),
  activeSeconds: z.number().int().min(0).max(3600).optional(),
  reason: z.enum(["normal", "conflict_overwrite"]).optional(),
}).strict();
export type UpsertJournal = z.infer<typeof UpsertJournalSchema>;

export const JournalFlagsSchema = z.object({
  isPinned: z.boolean().optional(),
  archived: z.boolean().optional(),
  categoryId: uuid.nullable().optional(),
}).strict();

export const ListJournalsSchema = z.object({
  q: z.string().max(100).optional(),
  status: z.enum(["draft", "evaluated", "archived"]).optional(),
  category: uuid.optional(),
  pinned: z.enum(["1"]).optional(),
  difficulty: z.enum(["santai", "menengah", "menantang"]).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  page: z.coerce.number().int().min(1).max(500).optional(),
});
