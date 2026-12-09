import type { EvaluationResult, StoredIssue } from "./schemas/evaluation";
import { differsOnlyByCase } from "@/lib/text/diff";

export type ValidatedEvaluation = Omit<EvaluationResult, "sentences"> & {
  sentences: Array<Omit<EvaluationResult["sentences"][number], "issues"> & { issues: StoredIssue[] }>;
};
export type PostValidation = { ok: true; value: ValidatedEvaluation; repairs: string[] } | { ok: false; reason: string };

const HTML = /<[a-zA-Z!/?]/;
function walkStrings(v: unknown, f: (s: string) => boolean): boolean {
  if (typeof v === "string") return f(v);
  if (Array.isArray(v)) return v.some((x) => walkStrings(x, f));
  if (v && typeof v === "object") return Object.values(v).some((x) => walkStrings(x, f));
  return false;
}
const norm = (s: string) => s.replace(/\s+/g, " ").trim();

/** Post-validation rules (DESIGN §7.3). Pure; unit-tested with fixtures (Quality Gate C-1/C-2). */
export function postValidateEvaluation(r: EvaluationResult, segments: string[], skillSlugs: ReadonlySet<string>, englishWords: number): PostValidation {
  if (walkStrings(r, (s) => HTML.test(s))) return { ok: false, reason: "HTML-like markup in output" };
  if (r.sentences.length !== segments.length) return { ok: false, reason: `expected ${segments.length} sentences, got ${r.sentences.length}` };
  const repairs: string[] = [];
  const sentences: ValidatedEvaluation["sentences"] = [];
  for (let i = 0; i < segments.length; i++) {
    const s = r.sentences[i];
    if (s.idx !== i) return { ok: false, reason: `sentence ${i} has idx ${s.idx}` };
    if (norm(s.original) !== norm(segments[i])) return { ok: false, reason: `sentence ${i} original does not match the learner text` };
    const original = segments[i];
    let corrected = s.corrected;
    if (differsOnlyByCase(norm(original), norm(corrected))) { corrected = original; repairs.push(`s${i}: reverted capitalisation-only correction`); }
    if (!corrected.trim()) corrected = original;
    const issues: StoredIssue[] = [];
    for (const is of s.issues) {
      if (!skillSlugs.has(is.skill_slug)) return { ok: false, reason: `unknown skill ${is.skill_slug}` };
      if (differsOnlyByCase(is.original_span, is.corrected_span)) { repairs.push(`s${i}: dropped capitalisation issue`); continue; }
      if (is.kind === "grammar_error" && !is.rule) return { ok: false, reason: `s${i}: grammar_error without rule` };
      if (is.confidence === "low" && !is.ambiguity_note_id) return { ok: false, reason: `s${i}: low confidence without ambiguity note` };
      const at = original.indexOf(is.original_span);
      issues.push({ ...is, span_start: at >= 0 ? at : null, span_end: at >= 0 ? at + is.original_span.length : null });
    }
    const hasErrors = issues.some((x) => x.kind !== "naturalness");
    let status = s.status;
    if (status === "correct" && (hasErrors || corrected !== original)) { status = hasErrors ? "has_errors" : "suggestion_only"; repairs.push(`s${i}: status corrected`); }
    if (status !== "meaning_mismatch" && !hasErrors && corrected === original) {
      const next = issues.length ? "suggestion_only" : "correct";
      if (status !== next) { status = next; repairs.push(`s${i}: status normalised`); }
    }
    let natural = s.natural_alternative;
    if (natural && (norm(natural) === norm(corrected) || differsOnlyByCase(norm(natural), norm(corrected)))) natural = null;
    const tenses = s.tenses_used.filter((t) => t.startsWith("tense.") && skillSlugs.has(t));
    sentences.push({ ...s, original, corrected, status, natural_alternative: natural, tenses_used: [...new Set(tenses)], issues });
  }
  const cefr = englishWords >= 80 ? r.cefr_estimate : null;
  return { ok: true, value: { ...r, sentences, cefr_estimate: cefr }, repairs };
}
