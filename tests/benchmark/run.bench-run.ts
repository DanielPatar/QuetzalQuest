/**
 * Gemini model benchmark (B-3). Runs the golden set through the SAME code path as the app
 * (system prompt evaluate.v1, Zod schema, generateJson with retries, post-validation) for each model,
 * then writes a report to benchmark-results/. Usage: `npm run benchmark`.
 *   BENCH_MODELS   comma list (default below)       BENCH_DELAY_MS  pause between calls (default 7000, free-tier friendly)
 *   BENCH_LIMIT    only the first N cases            BENCH_CASES     comma list of case ids
 *   BENCH_THINKING minimal|low|medium|high|provider-default (default: GEMINI_THINKING_LEVEL from .env.local, else low)
 * The API key is read from .env.local by the config and is never printed or written to the report.
 */
import { it } from "vitest";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { generateJson, resetBreakerForTests } from "@/lib/ai/client";
import { EvaluationResultSchema } from "@/lib/ai/schemas/evaluation";
import { postValidateEvaluation } from "@/lib/ai/validate-evaluation";
import { evaluateSystemInstruction, EVALUATE_PROMPT_VERSION } from "@/lib/ai/prompts/evaluate.v1";
import { segmentSentences } from "@/lib/text/segment";
import { countWords } from "@/lib/text/words";
import { validateEnv } from "@/lib/env";
import { scoreCase, emptySummary, addCase, summaryRow, SUMMARY_HEADER, type Case, type CaseScore } from "./score";

const ROOT = path.resolve(import.meta.dirname, "../..");
const DEFAULT_MODELS = "gemini-3.8-flash,gemini-3.6-flash,gemini-3.5-flash-lite";

function skillSlugs(): Set<string> {
  const sql = readFileSync(path.join(ROOT, "supabase/migrations/20261208000003_seed_reference.sql"), "utf8");
  const block = sql.slice(sql.indexOf("insert into public.skills"), sql.indexOf("insert into public.writing_prompts"));
  return new Set([...block.matchAll(/\('([a-z_]+\.[a-z0-9_.]+)','/g)].map((m) => m[1]));
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

it("benchmark", async () => {
  const envCheck = validateEnv();
  if (!envCheck.ok) throw new Error(`Fix .env.local first (names only): ${envCheck.problems.join("; ")}`);
  if (process.env.GEMINI_BASE_URL && process.env.BENCH_SELF_TEST !== "1") throw new Error("GEMINI_BASE_URL is set: the benchmark must call the real API. Remove it from .env.local.");

  const golden = JSON.parse(readFileSync(path.join(ROOT, "tests/benchmark/golden-set.json"), "utf8")) as { version: string; cases: Case[] };
  let cases = golden.cases;
  if (process.env.BENCH_CASES) { const ids = new Set(process.env.BENCH_CASES.split(",")); cases = cases.filter((c) => ids.has(c.id)); }
  if (process.env.BENCH_LIMIT) cases = cases.slice(0, Number(process.env.BENCH_LIMIT));
  const models = (process.env.BENCH_MODELS || DEFAULT_MODELS).split(",").map((s) => s.trim()).filter(Boolean);
  const delay = Number(process.env.BENCH_DELAY_MS ?? 7000);
  const slugs = skillSlugs();
  const thinkingLevel = (process.env.BENCH_THINKING || envCheck.env.GEMINI_THINKING_LEVEL) as "minimal" | "low" | "medium" | "high" | "provider-default";
  console.log(`thinking level: ${thinkingLevel}`);
  const system = evaluateSystemInstruction([...slugs]);
  console.log(`benchmark: ${cases.length} cases × ${models.length} models, ~${Math.ceil((cases.length * models.length * (delay + 8000)) / 60000)} min`);

  // Preflight: one tiny real call per model, so a configuration problem shows its cause in seconds.
  const usable: string[] = [];
  for (const model of models) {
    resetBreakerForTests();
    const segs = segmentSentences("I like tea.");
    const r = await generateJson({ model, system, schema: EvaluationResultSchema, timeoutMs: 45_000, thinkingLevel,
      input: { indonesian: "Saya suka teh.", english_sentences: segs.map((text, idx) => ({ idx, text })), level: "A2" } });
    if (r.ok) { console.log(`preflight ${model}: OK (${(r.usage.latencyMs / 1000).toFixed(1)} s)`); usable.push(model); }
    else console.log(`preflight ${model}: FAILED ${r.code}${r.detail ? ` · HTTP ${r.detail.status ?? "?"} · ${r.detail.message}` : ""}`);
    await sleep(delay);
  }
  if (!usable.length) throw new Error("Every model failed the preflight call. Send the 'preflight' lines above (they contain no key) for diagnosis.");
  models.splice(0, models.length, ...usable);

  const summaries = models.map(emptySummary);
  const detail: string[] = [];
  const raw: Record<string, unknown>[] = [];
  for (const [mi, model] of models.entries()) {
    let exhausted = false;
    for (const c of cases) {
      if (exhausted) { addCase(summaries[mi], null, "DAILY_QUOTA", 0, 0); detail.push(`| \`${model}\` | ${c.id} | SKIPPED (daily quota) | — |`); continue; }
      resetBreakerForTests();
      const segments = segmentSentences(c.en_text);
      const t0 = Date.now();
      let ai = await generateJson({
        model, system, schema: EvaluationResultSchema, timeoutMs: 45_000, thinkingLevel,
        input: { indonesian: c.id_text, english_sentences: segments.map((text, idx) => ({ idx, text })), level: c.level },
        check: (v) => { const pv = postValidateEvaluation(v, segments, slugs, countWords(c.en_text)); return pv.ok ? null : pv.reason; },
      });
      if (!ai.ok && ai.detail?.status === 429 && /per day/i.test(ai.detail.message ?? "")) {
        console.log(`  ${model}: daily free-tier quota reached (${ai.detail.message}). Skipping the rest of this model.`);
        exhausted = true;
      } else if (!ai.ok && ai.code === "PROVIDER_ERROR") { // most often a per-minute rate limit: wait once and retry
        console.log(`  ${model} ${c.id}: provider error (HTTP ${ai.detail?.status ?? "?"}: ${ai.detail?.message ?? ""}), waiting 60 s and retrying once`);
        await sleep(60_000);
        resetBreakerForTests();
        ai = await generateJson({
          model, system, schema: EvaluationResultSchema, timeoutMs: 45_000, thinkingLevel,
          input: { indonesian: c.id_text, english_sentences: segments.map((text, idx) => ({ idx, text })), level: c.level },
          check: (v) => { const pv = postValidateEvaluation(v, segments, slugs, countWords(c.en_text)); return pv.ok ? null : pv.reason; },
        });
      }
      const latency = Date.now() - t0;
      const tokens = ai.usage.inputTokens + ai.usage.outputTokens + (ai.usage.thinkingTokens ?? 0);
      let score: CaseScore | null = null;
      if (ai.ok) {
        const pv = postValidateEvaluation(ai.data, segments, slugs, countWords(c.en_text));
        if (pv.ok) {
          score = scoreCase(c, pv.value);
          raw.push({ model, case: c.id, output: pv.value.sentences.map((s) => ({ status: s.status, corrected: s.corrected, issues: s.issues.map((i) => `${i.kind}/${i.confidence}: ${i.original_span} → ${i.corrected_span}`) })), meaning: pv.value.meaning.preserved });
        }
      }
      addCase(summaries[mi], score, ai.ok ? (score ? null : "POST_VALIDATION") : ai.code, latency, tokens);
      const verdict = !score ? `FAIL (${ai.ok ? "POST_VALIDATION" : ai.code})`
        : [...score.sentences.map((s) => s.kind === "error" ? (s.fixed ? "fixed" : s.detected ? "detected-wrong-fix" : "MISSED") : (s.falsePositive ? "FALSE-ALARM" : "ok")),
          ...(score.meaningExpected ? [score.meaningFlagged ? "mismatch-caught" : "MISMATCH-MISSED"] : score.meaningFlagged ? ["FALSE-MISMATCH"] : [])].join(", ");
      detail.push(`| \`${model}\` | ${c.id} | ${verdict} | ${(latency / 1000).toFixed(1)} s |`);
      console.log(`  ${model} ${c.id}: ${verdict}`);
      await sleep(delay);
    }
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const dir = path.join(ROOT, "benchmark-results");
  mkdirSync(dir, { recursive: true });
  const report = `# Gemini model benchmark: ${stamp}

- Golden set: \`${golden.version}\` (${cases.length} cases). Prompt: \`${EVALUATE_PROMPT_VERSION}\`. Thinking level: \`${thinkingLevel}\`. Timeout 45 s (same as the app). Same validation as the app.
- This report holds no API key and no user data. **It is input for the owner's decision; it decides nothing by itself.**

## Summary
${SUMMARY_HEADER}
${summaries.map(summaryRow).join("\n")}

How to read it: *Errors fixed correctly* and *False alarms* matter most for learners. *Valid output* below ~95% means many users would see "evaluation failed". Free-tier rate limits can show up as PROVIDER_ERROR; re-run those cases with \`BENCH_CASES\`.

## Per case
| Model | Case | Result | Latency |
|---|---|---|---|
${detail.join("\n")}
`;
  writeFileSync(path.join(dir, `report-${stamp}.md`), report);
  writeFileSync(path.join(dir, `raw-${stamp}.json`), JSON.stringify(raw, null, 2));
  console.log(`\nReport: benchmark-results/report-${stamp}.md\n\n${SUMMARY_HEADER}\n${summaries.map(summaryRow).join("\n")}`);
});
