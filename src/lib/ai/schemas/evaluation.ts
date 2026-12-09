import { z } from "zod";

export const EVAL_SCHEMA_VERSION = "1.0";
export const CATEGORIES = ["grammar", "tense", "verb_form", "subject_verb_agreement", "vocabulary", "preposition",
  "article", "word_order", "sentence_structure", "punctuation", "naturalness", "context"] as const;
const CEFR = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
const conf = z.enum(["high", "medium", "low"]);

export const IssueSchema = z.object({
  kind: z.enum(["grammar_error", "word_choice", "naturalness"]),
  category: z.enum(CATEGORIES),
  skill_slug: z.string().min(3).max(60),
  original_span: z.string().min(1).max(300),
  corrected_span: z.string().max(300),
  explanation_id: z.string().min(20).max(1200),
  rule: z.object({ name: z.string().min(1).max(120), pattern: z.string().min(1).max(200) }).nullable(),
  verb_detail: z.object({ used: z.string().max(80), correct: z.string().max(80), why_id: z.string().max(600), when_id: z.string().max(600) }).nullable(),
  example_en: z.string().max(300).nullable(),
  confidence: conf,
  ambiguity_note_id: z.string().max(600).nullable(),
});

export const SentenceSchema = z.object({
  idx: z.number().int().min(0).max(59),
  original: z.string().max(1000),
  status: z.enum(["correct", "has_errors", "suggestion_only", "meaning_mismatch"]),
  corrected: z.string().max(1200),
  natural_alternative: z.string().max(1200).nullable(),
  id_segment: z.string().max(1200).nullable(),
  tenses_used: z.array(z.string().max(60)).max(6),
  issues: z.array(IssueSchema).max(12),
  learning_point_id: z.string().max(600).nullable(),
});

export const EvaluationResultSchema = z.object({
  schema_version: z.literal(EVAL_SCHEMA_VERSION),
  meaning: z.object({ preserved: z.enum(["yes", "partial", "no"]), note_id: z.string().min(1).max(600) }),
  sentences: z.array(SentenceSchema).min(1).max(60),
  vocabulary_suggestions: z.array(z.object({
    term: z.string().min(1).max(80),
    reason: z.enum(["misused", "missing_word", "upgrade"]),
    translation_id: z.string().min(1).max(200),
    context_sentence: z.string().max(600),
  })).max(5),
  learning_points_id: z.array(z.string().min(1).max(400)).max(3),
  cefr_estimate: z.object({ level: z.enum(CEFR), rationale_id: z.string().max(800), confidence: conf }).nullable(),
});

export type EvaluationResult = z.infer<typeof EvaluationResultSchema>;
export type EvaluationIssue = z.infer<typeof IssueSchema>;
/** Server-added fields after post-validation (span offsets). */
export type StoredIssue = EvaluationIssue & { span_start: number | null; span_end: number | null };
