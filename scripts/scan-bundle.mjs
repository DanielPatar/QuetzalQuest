#!/usr/bin/env node
// S-16: fail if any server secret (name or current value) or server-only marker appears in the client bundle.
// Usage: node scripts/scan-bundle.mjs   (after `next build`)
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";

const DIR = ".next/static";
if (!existsSync(DIR)) { console.error("scan-bundle: run `next build` first"); process.exit(2); }
const SECRET_NAMES = ["SUPABASE_SECRET_KEY", "GEMINI_API_KEY", "DATABASE_URL", "CRON_SECRET", "LOG_HASH_SALT", "AI_PRICE_TABLE"];
// Patterns for real key material (library code that merely tests the "sb_secret_" prefix is fine).
const MARKERS = [/sb_secret_[A-Za-z0-9_-]{12,}/, /AIza[0-9A-Za-z_-]{30,}/, /postgres(ql)?:\/\/[^"'\s]+@/, /generativelanguage\.googleapis\.com/, /x-goog-api-key/i];
const values = SECRET_NAMES.map((n) => process.env[n]).filter((v) => v && v.length >= 8);

const files = [];
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else files.push(p); } })(DIR);
const hits = [];
for (const f of files) {
  const s = readFileSync(f, "utf8");
  for (const n of SECRET_NAMES) if (s.includes(n)) hits.push(`${f}: ${n}`);
  for (const r of MARKERS) if (r.test(s)) hits.push(`${f}: matches ${r}`);
  for (const v of values) if (s.includes(v)) hits.push(`${f}: <value of a server secret>`); // never print the value
}
console.log(`scan-bundle: ${files.length} files scanned, ${values.length} secret values checked`);
if (hits.length) { console.error(hits.join("\n")); process.exit(1); }
console.log("scan-bundle: OK, no server secrets in client bundle");
