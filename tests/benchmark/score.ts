/** Pure scoring for the model benchmark (unit-tested in tests/unit/benchmark-score.test.ts). */
export type Expect = { status: "error"; fix: string[][] } | { status: "correct" } | { status: "any" };
export type Case = { id: string; level: string; id_text: string; en_text: string; expect: Expect[]; expect_meaning?: "mismatch" };
type Issue = { kind: string; confidence: string };
type Sentence = { status: string; corrected: string; issues: Issue[] };
export type Output = { meaning: { preserved: string }; sentences: Sentence[] };

export type SentenceScore = { kind: "error" | "correct"; detected: boolean; fixed: boolean; falsePositive: boolean };
export type CaseScore = { sentences: SentenceScore[]; meaningExpected: boolean; meaningFlagged: boolean };

const counted = (s: Sentence) => s.issues.some((i) => i.kind !== "naturalness" && i.confidence !== "low");
const hasWord = (text: string, w: string) =>
  new RegExp(`(^|[^A-Za-z'])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^A-Za-z'])`, "i").test(text);

export function scoreCase(c: Case, out: Output): CaseScore {
  const sentences: SentenceScore[] = [];
  c.expect.forEach((e, i) => {
    const s = out.sentences[i];
    if (!s || e.status === "any") return;
    if (e.status === "correct") {
      sentences.push({ kind: "correct", detected: false, fixed: false, falsePositive: counted(s) || s.status === "has_errors" });
    } else {
      const detected = s.status === "has_errors" || counted(s);
      const fixed = detected && e.fix.every((group) => group.some((w) => hasWord(s.corrected, w)));
      sentences.push({ kind: "error", detected, fixed, falsePositive: false });
    }
  });
  const meaningFlagged = out.meaning.preserved !== "yes" || out.sentences.some((s) => s.status === "meaning_mismatch");
  return { sentences, meaningExpected: c.expect_meaning === "mismatch", meaningFlagged };
}

export type ModelSummary = {
  model: string; cases: number; valid: number; failures: Record<string, number>;
  errorSentences: number; detected: number; fixed: number; correctSentences: number; falsePositives: number;
  mismatchCases: number; mismatchFlagged: number; falseMismatch: number; latencies: number[]; tokens: number[];
};

export function emptySummary(model: string): ModelSummary {
  return { model, cases: 0, valid: 0, failures: {}, errorSentences: 0, detected: 0, fixed: 0, correctSentences: 0, falsePositives: 0,
    mismatchCases: 0, mismatchFlagged: 0, falseMismatch: 0, latencies: [], tokens: [] };
}

export function addCase(m: ModelSummary, score: CaseScore | null, failure: string | null, latencyMs: number, tokens: number) {
  m.cases++;
  m.latencies.push(latencyMs);
  m.tokens.push(tokens);
  if (!score) { m.failures[failure ?? "UNKNOWN"] = (m.failures[failure ?? "UNKNOWN"] ?? 0) + 1; return; }
  m.valid++;
  for (const s of score.sentences) {
    if (s.kind === "error") { m.errorSentences++; if (s.detected) m.detected++; if (s.fixed) m.fixed++; }
    else { m.correctSentences++; if (s.falsePositive) m.falsePositives++; }
  }
  if (score.meaningExpected) { m.mismatchCases++; if (score.meaningFlagged) m.mismatchFlagged++; }
  else if (score.meaningFlagged) m.falseMismatch++;
}

const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "n/a");
const p = (xs: number[], q: number) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

export function summaryRow(m: ModelSummary): string {
  const fails = Object.entries(m.failures).map(([k, v]) => `${k}×${v}`).join(", ") || "—";
  const avgTok = m.tokens.length ? Math.round(m.tokens.reduce((a, b) => a + b, 0) / m.tokens.length) : 0;
  return `| \`${m.model}\` | ${pct(m.valid, m.cases)} (${m.valid}/${m.cases}) | ${pct(m.detected, m.errorSentences)} | ${pct(m.fixed, m.errorSentences)} | ${pct(m.falsePositives, m.correctSentences)} | ${pct(m.mismatchFlagged, m.mismatchCases)} | ${m.falseMismatch} | ${(p(m.latencies, 0.5) / 1000).toFixed(1)} s / ${(p(m.latencies, 0.95) / 1000).toFixed(1)} s | ${avgTok} | ${fails} |`;
}

export const SUMMARY_HEADER = "| Model | Valid output | Errors detected | Errors fixed correctly | False alarms on correct sentences (lower is better) | Meaning mismatch caught | False mismatch flags | Latency p50 / p95 | Avg tokens | Failures |\n|---|---|---|---|---|---|---|---|---|---|";
