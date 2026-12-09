import "server-only";
import type { Db } from "@/lib/db/context";

let cache: { at: number; slugs: Set<string>; rows: SkillRow[] } | null = null;
export type SkillRow = { slug: string; category: string; name_id: string; name_en: string; level_min: string; description_id: string };

/** Reference data (no user data). Cached 10 minutes per instance. */
export async function loadSkills(db: Db): Promise<{ slugs: Set<string>; rows: SkillRow[] }> {
  if (cache && Date.now() - cache.at < 600_000) return cache;
  const rows = (await db.query<SkillRow>("select slug, category, name_id, name_en, level_min, description_id from skills order by slug")).rows;
  cache = { at: Date.now(), slugs: new Set(rows.map((r) => r.slug)), rows };
  return cache;
}
