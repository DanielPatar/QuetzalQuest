import { ExerciseSchema, type Exercise } from "./schemas/tasks";
import { normalizeAnswer } from "@/lib/text/diff";

const words = (s: string) => s.trim().split(/\s+/).map((w) => w.replace(/[.,!?;:]+$/, "").toLowerCase());

/** Deterministic checks for generated exercises (PRAC-03). Invalid items are discarded, never shown. */
export function checkExercise(raw: unknown): { ok: true; item: Exercise } | { ok: false; reason: string } {
  const p = ExerciseSchema.safeParse(raw);
  if (!p.success) return { ok: false, reason: "schema" };
  const e = p.data;
  const html = /<[a-zA-Z!/]/;
  if (html.test(JSON.stringify(e))) return { ok: false, reason: "html" };
  switch (e.type) {
    case "fill_blank":
      if ((e.sentence.match(/___/g) ?? []).length !== 1) return { ok: false, reason: "blank count" };
      break;
    case "multiple_choice":
      if (new Set(e.options.map(normalizeAnswer)).size !== 4) return { ok: false, reason: "duplicate options" };
      break;
    case "word_arrangement": {
      const a = words(e.answer).sort().join(" "), t = e.tokens.map((x) => x.replace(/[.,!?;:]+$/, "").toLowerCase()).sort().join(" ");
      if (a !== t) return { ok: false, reason: "tokens are not a permutation of the answer" };
      if (e.tokens.join(" ").toLowerCase() === e.answer.toLowerCase().replace(/[.!?]$/, "")) return { ok: false, reason: "not shuffled" };
      break;
    }
    case "error_identification":
      if (e.error_token_index >= e.tokens.length) return { ok: false, reason: "index out of range" };
      if (words(e.sentence).length !== e.tokens.length) return { ok: false, reason: "tokens do not match sentence" };
      break;
    case "contextual_grammar":
      if ((e.passage.match(/___/g) ?? []).length !== e.blanks.length) return { ok: false, reason: "blank count" };
      break;
    case "sentence_correction":
      if (e.accepted.some((a) => normalizeAnswer(a) === normalizeAnswer(e.incorrect))) return { ok: false, reason: "answer equals the incorrect sentence" };
      break;
  }
  return { ok: true, item: e };
}

/** What the learner sees. Allow-list DTO: answer keys never leave the server before an attempt (§6.3.5). */
export function splitExercise(e: Exercise): { prompt: Record<string, unknown>; answerKey: Record<string, unknown> } {
  const k = { explanation_id: e.explanation_id, rule: e.rule };
  switch (e.type) {
    case "fill_blank": return { prompt: { type: e.type, sentence: e.sentence }, answerKey: { ...k, answer: e.answer, accepted: [e.answer, ...e.accepted] } };
    case "multiple_choice": return { prompt: { type: e.type, stem: e.stem, options: e.options }, answerKey: { ...k, answer_index: e.answer_index, answer: e.options[e.answer_index] } };
    case "sentence_correction": return { prompt: { type: e.type, incorrect: e.incorrect }, answerKey: { ...k, accepted: e.accepted, answer: e.accepted[0] } };
    case "verb_conjugation": return { prompt: { type: e.type, base: e.base, context: e.context }, answerKey: { ...k, answer: e.answer, accepted: [e.answer, ...e.accepted] } };
    case "word_arrangement": return { prompt: { type: e.type, tokens: e.tokens }, answerKey: { ...k, answer: e.answer, accepted: [e.answer] } };
    case "translation_challenge": return { prompt: { type: e.type, id_text: e.id_text }, answerKey: { ...k, accepted: e.accepted, answer: e.accepted[0] } };
    case "error_identification": return { prompt: { type: e.type, tokens: e.tokens }, answerKey: { ...k, error_token_index: e.error_token_index, correction: e.correction, answer: e.tokens[e.error_token_index] } };
    case "contextual_grammar": return { prompt: { type: e.type, passage: e.passage, blanks: e.blanks.length }, answerKey: { ...k, blanks: e.blanks, answer: e.blanks.map((b) => b.answer).join(" / ") } };
  }
}
