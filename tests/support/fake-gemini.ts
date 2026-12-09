/**
 * TEST DOUBLE for the Gemini Interactions endpoint (POST /v1/interactions). It never produces
 * "evaluations" for real users: it is only wired in through setAiFetchForTests() or, in E2E,
 * through GEMINI_BASE_URL pointing at the fake server. Responses are deterministic.
 */
export type Captured = { url: string; headers: Record<string, string>; body: Record<string, unknown> };
export type Responder = (body: Record<string, unknown>, input: Record<string, unknown>) => { status?: number; output?: unknown; raw?: string; delayMs?: number };

export function evaluationFor(input: Record<string, unknown>, opts: { wrongCount?: boolean; translate?: boolean; html?: boolean } = {}) {
  const sents = (input.english_sentences as Array<{ idx: number; text: string }>);
  const list = opts.wrongCount ? sents.slice(1) : sents;
  return {
    schema_version: "1.0",
    meaning: { preserved: "yes", note_id: "Makna kalimatmu sesuai dengan teks Indonesia." },
    sentences: list.map((s) => {
      const m = /\bgo\b(.*)\byesterday\b/.exec(s.text);
      const original = opts.translate ? `A completely new translation ${s.idx}.` : s.text;
      if (m) {
        return {
          idx: s.idx, original, status: "has_errors", corrected: s.text.replace(/\bgo\b/, "went"),
          natural_alternative: null, id_segment: null, tenses_used: ["tense.simple_past"],
          issues: [{ kind: "grammar_error", category: "tense", skill_slug: "tense.simple_past", original_span: "go", corrected_span: "went",
            explanation_id: opts.html ? "Gunakan <b>went</b> untuk masa lalu." : "Kata yesterday menunjukkan masa lalu, jadi pakai bentuk lampau went.",
            rule: { name: "Simple Past", pattern: "S + V2" }, verb_detail: { used: "go", correct: "went", why_id: "Kejadian sudah selesai.", when_id: "Untuk kejadian di masa lalu." },
            example_en: "I went to the market yesterday.", confidence: "high", ambiguity_note_id: null }],
          learning_point_id: "Kata keterangan waktu lampau memerlukan Simple Past.",
        };
      }
      return { idx: s.idx, original, status: "correct", corrected: original, natural_alternative: null, id_segment: null, tenses_used: ["tense.simple_present"], issues: [], learning_point_id: null };
    }),
    vocabulary_suggestions: [{ term: "market", reason: "upgrade", translation_id: "pasar", context_sentence: list[0]?.text ?? "" }],
    learning_points_id: ["Perhatikan kata keterangan waktu."],
    cefr_estimate: null,
  };
}

export function makeFakeGemini(responder: Responder) {
  const calls: Captured[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : new Request(input, init);
    const body = JSON.parse(await req.text());
    calls.push({ url: req.url, headers: Object.fromEntries(req.headers), body });
    const env = JSON.parse(body.input as string) as { data: Record<string, unknown> };
    const r = responder(body, env.data);
    if (r.delayMs) await new Promise((res) => setTimeout(res, r.delayMs));
    if (r.status && r.status >= 400) return new Response(JSON.stringify({ error: { code: r.status, message: "fake" } }), { status: r.status, headers: { "content-type": "application/json" } });
    const text = r.raw ?? JSON.stringify(r.output);
    return new Response(JSON.stringify({ id: "fake", status: "completed", output_text: text, usage: { total_input_tokens: 1000, total_output_tokens: 500 } }),
      { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return { fetchImpl, calls };
}

/** Default responder that answers every task kind deterministically, keyed by the system instruction. */
export const defaultResponder: Responder = (body, input) => {
  const sys = String(body.system_instruction);
  if (sys.includes("English writing coach")) return { output: evaluationFor(input) };
  if (sys.includes("help an Indonesian learner find English words")) return { output: { options: [{ en: "excited", pos: "adjective", note_id: "Untuk perasaan senang dan bersemangat." }] } };
  if (sys.includes("second attempt")) return { output: { verdict: "partially_fixed", reason_id: "Sebagian sudah benar, periksa lagi bentuk kata kerjanya." } };
  if (sys.includes("dictionary entries")) return { output: { part_of_speech: "noun", definition_en: "A place where people buy and sell things.", translation_id: ["pasar"], synonyms: ["bazaar"], antonyms: [], examples: ["We went to the market."], usage_note_id: "Kata benda yang dapat dihitung.", ipa: "/ˈmɑːrkɪt/", ipa_confidence: "high" } };
  if (sys.includes("grammar exercises")) {
    const skill = String(input.skill);
    return { output: { items: Array.from({ length: Number(input.count) || 6 }, (_, i) => ({
      type: "multiple_choice", stem: `Yesterday I ___ to school (${skill} ${i}).`, options: ["go", "went", "gone", "going"], answer_index: 1,
      explanation_id: "Yesterday menandakan masa lampau.", rule: "Simple Past: S + V2" })) } };
  }
  if (sys.includes("grade a learner")) return { output: { credit: 1, reason_id: "Jawabanmu benar.", corrected: "I went to school." } };
  if (sys.includes("personal English tutor")) return { output: { reply_id: "Menurut data, kesalahan terbanyakmu ada di Simple Past.", actions: [{ type: "open_practice", skill: "tense.simple_past", journal_id: null, label_id: "Latih Simple Past" }], used_context_fields: ["recurring"] } };
  return { status: 500 };
};
