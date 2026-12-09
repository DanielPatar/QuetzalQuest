import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(import.meta.dirname, "../..");
function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(f)) out.push(p);
  }
  return out;
}
const files = walk(join(ROOT, "src"));

// Tables whose rows belong to one learner. System-context SQL touching them must scope by user_id (DESIGN §5.2).
const OWNED = ["profiles", "journals", "journal_categories", "journal_snapshots", "journal_evaluations", "journal_hints",
  "sentence_attempts", "sentence_reveals", "error_records", "learning_activities", "vocabulary_items", "vocabulary_reviews",
  "practice_sessions", "practice_attempts", "tutor_conversations", "tutor_messages", "study_plans", "user_achievements",
  "daily_missions", "ai_usage", "rate_limit_counters"];

/** Source text of every `withSystem(...)` call (bracket-matched), i.e. code that runs as the table owner without RLS. */
function systemBlocks(src: string): string[] {
  const out: string[] = [];
  let i = src.indexOf("withSystem(");
  while (i !== -1) {
    let depth = 0, j = i + "withSystem".length;
    for (; j < src.length; j++) {
      if (src[j] === "(") depth++;
      else if (src[j] === ")" && --depth === 0) break;
    }
    out.push(src.slice(i, j + 1));
    i = src.indexOf("withSystem(", j);
  }
  return out;
}
// Statements that are global by design (DESIGN §9.3 global AI budget).
const GLOBAL_ALLOW = [/from ai_usage where created_at >= date_trunc\('day'/];

function sqlStatements(src: string): string[] {
  const out: string[] = [];
  const re = /(?:query(?:<[^>]*>)?)\(\s*(`[^`]*`|"(?:[^"\\]|\\.)*")/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) out.push(m[1].slice(1, -1));
  return out;
}

describe("static security guards", () => {
  it("client components never import server-only modules (S-16)", () => {
    const bad: string[] = [];
    for (const f of files) {
      const s = readFileSync(f, "utf8");
      if (!/^\s*["']use client["']/.test(s)) continue;
      if (/from\s+["']@\/lib\/(server|db|ai|env|supabase\/admin|auth\/session)/.test(s)) bad.push(relative(ROOT, f));
    }
    expect(bad).toEqual([]);
  });

  it("only src/lib/supabase/admin.ts and env.ts reference the secret key", () => {
    const hits = files.filter((f) => readFileSync(f, "utf8").includes("SUPABASE_SECRET_KEY")).map((f) => relative(ROOT, f));
    expect(hits.sort()).toEqual(["src/lib/env.ts", "src/lib/supabase/admin.ts"]);
  });

  it("every system-context (owner role, no RLS) statement touching learner-owned tables filters by user_id", () => {
    const bad: string[] = [];
    let checked = 0;
    for (const f of files.filter((p) => p.includes("/lib/server/"))) {
      for (const block of systemBlocks(readFileSync(f, "utf8"))) for (const sql of sqlStatements(block)) {
        const low = sql.toLowerCase().replace(/\s+/g, " ");
        const touches = OWNED.some((t) => new RegExp(`\\b(from|into|update|join)\\s+${t}\\b`).test(low));
        if (!touches) continue;
        checked++;
        const scoped = low.includes("user_id") || /\bprofiles\b.*\bwhere id ?= ?\$/.test(low) || GLOBAL_ALLOW.some((r) => r.test(low));
        if (!scoped) bad.push(`${relative(ROOT, f)}: ${sql.replace(/\s+/g, " ").slice(0, 120)}`);
      }
    }
    expect(checked).toBeGreaterThan(30);
    expect(bad).toEqual([]);
  });

  it("no innerHTML / dangerouslySetInnerHTML outside the nonce'd theme script (S-19)", () => {
    const hits = files.filter((f) => /dangerouslySetInnerHTML|\.innerHTML\s*=/.test(readFileSync(f, "utf8"))).map((f) => relative(ROOT, f));
    expect(hits).toEqual(["src/app/layout.tsx"]);
  });

  it(".env.example documents every validated variable and holds no real-looking secrets", () => {
    const example = readFileSync(join(ROOT, ".env.example"), "utf8");
    const documented = [...example.matchAll(/^#?\s*([A-Z_]+)=/gm)].map((m) => m[1]);
    const schema = [...readFileSync(join(ROOT, "src/lib/env.ts"), "utf8").matchAll(/^ {2}([A-Z_]+): z\./gm)].map((m) => m[1]);
    expect(schema.length).toBeGreaterThan(10);
    expect(schema.filter((n) => !documented.includes(n))).toEqual([]);
    expect(example).not.toMatch(/sb_secret_[A-Za-z0-9]{12,}|AIza[0-9A-Za-z_-]{30,}/);
  });
});
