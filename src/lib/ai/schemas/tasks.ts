import { z } from "zod";

export const HintSchema = z.object({
  options: z.array(z.object({
    en: z.string().min(1).max(60),
    pos: z.string().min(1).max(30),
    note_id: z.string().min(1).max(200),
  })).min(1).max(3),
});

export const SelfCheckSchema = z.object({
  verdict: z.enum(["fixed", "partially_fixed", "not_fixed"]),
  reason_id: z.string().min(5).max(300),
});

export const EnrichmentSchema = z.object({
  part_of_speech: z.string().min(1).max(30),
  definition_en: z.string().min(1).max(400),
  translation_id: z.array(z.string().min(1).max(60)).min(1).max(4),
  synonyms: z.array(z.string().min(1).max(40)).max(3),
  antonyms: z.array(z.string().min(1).max(40)).max(3),
  examples: z.array(z.string().min(1).max(200)).max(2),
  usage_note_id: z.string().max(400),
  ipa: z.string().max(80).nullable(),
  ipa_confidence: z.enum(["high", "medium", "low"]),
});

const base = { explanation_id: z.string().min(10).max(600), rule: z.string().min(1).max(200) };
export const ExerciseSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("fill_blank"), sentence: z.string().max(300), answer: z.string().min(1).max(60), accepted: z.array(z.string().max(60)).max(5), ...base }),
  z.object({ type: z.literal("multiple_choice"), stem: z.string().max(300), options: z.array(z.string().min(1).max(120)).length(4), answer_index: z.number().int().min(0).max(3), ...base }),
  z.object({ type: z.literal("sentence_correction"), incorrect: z.string().max(300), accepted: z.array(z.string().min(1).max(300)).min(1).max(5), ...base }),
  z.object({ type: z.literal("verb_conjugation"), base: z.string().min(1).max(40), context: z.string().max(300), answer: z.string().min(1).max(60), accepted: z.array(z.string().max(60)).max(5), ...base }),
  z.object({ type: z.literal("word_arrangement"), tokens: z.array(z.string().min(1).max(40)).min(3).max(15), answer: z.string().max(300), ...base }),
  z.object({ type: z.literal("translation_challenge"), id_text: z.string().max(300), accepted: z.array(z.string().min(1).max(300)).min(1).max(5), ...base }),
  z.object({ type: z.literal("error_identification"), sentence: z.string().max(300), tokens: z.array(z.string().min(1).max(40)).min(3).max(25), error_token_index: z.number().int().min(0), correction: z.string().max(60), ...base }),
  z.object({ type: z.literal("contextual_grammar"), passage: z.string().max(600), blanks: z.array(z.object({ answer: z.string().min(1).max(60), accepted: z.array(z.string().max(60)).max(5) })).min(1).max(4), ...base }),
]);
export type Exercise = z.infer<typeof ExerciseSchema>;
export const ExerciseBatchSchema = z.object({ items: z.array(z.unknown()).min(1).max(10) });

export const GradeSchema = z.object({ credit: z.union([z.literal(0), z.literal(0.5), z.literal(1)]), reason_id: z.string().min(5).max(400), corrected: z.string().max(300) });

export const TUTOR_ACTIONS = ["open_practice", "open_vocabulary_review", "open_journal", "write_journal"] as const;
export const TutorReplySchema = z.object({
  reply_id: z.string().min(1).max(4000),
  actions: z.array(z.object({ type: z.enum(TUTOR_ACTIONS), skill: z.string().max(60).nullable(), journal_id: z.string().max(40).nullable(), label_id: z.string().max(80) })).max(3),
  used_context_fields: z.array(z.string().max(60)).max(10),
});
