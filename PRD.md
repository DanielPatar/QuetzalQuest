# QuetzalQuest: Product Requirements Document (PRD)

| | |
|---|---|
| **Product** | QuetzalQuest: AI-Powered English Learning Journal & Personal Language Coach |
| **Tagline** | *Think in Indonesian. Express in English. Grow beyond your limits.* |
| **Document status** | v1.2 (2026-12-08), as built. v1.2 changes only JRN-05 (word-count method) to match the implementation (DESIGN v1.3 §20). v1.1 resolved ambiguities P-1, P-6 and the post-limit self-correction behaviour. No scope change |
| **Date** | 2026-12-08 |
| **Owner** | Product owner of `DanielPatar/webTR` |
| **Companion documents** | [`UIUX_DESIGN.md`](UIUX_DESIGN.md): how users interact with it. [`docs/DESIGN.md`](docs/DESIGN.md): how the system implements it. [`docs/AUDIT_REPORT.md`](docs/AUDIT_REPORT.md): Phase 0 baseline. |

> **Scope of responsibility.** This PRD defines **what** the product must accomplish and how to tell whether it has. Visual and interaction rules live in `UIUX_DESIGN.md`. Technical design (schema, APIs, security, deployment) lives in `docs/DESIGN.md`. When this document names a data entity or endpoint, it refers to the canonical definition there.
>
> **Conventions.**
> - Requirement IDs: `JRN` journal, `EVAL` AI coach, `WEAK` weakness tracker, `VOC` vocabulary, `PRAC` grammar practice, `SPK`/`LIS` speaking and listening, `DASH` dashboard, `GAM` gamification, `TUT` tutor, `ACC` account, `IMP` legacy import, `NFR` non-functional.
> - Priority: **P0** = MVP (must ship), **P1** = required, after MVP, **P2** = required, last phase.
> - `OPEN DECISION` = not yet decided. The consequence is described next to it.
> - Numeric targets marked *(initial target)* are hypotheses to validate, not measured facts.

---

## 1. Product overview

QuetzalQuest is a web application where Indonesian speakers learn English by journaling:

1. The learner writes a journal entry in Indonesian.
2. They translate it into English themselves, without machine translation.
3. An AI coach evaluates the English against the Indonesian original (the intended meaning) and explains every real mistake in Indonesian.
4. The learner tries to self-correct.
5. Every recorded mistake feeds a personal learning profile (error records grouped by skill → recurring-pattern detection → accuracy and trend metrics, WEAK-01..10), which drives:
   - targeted grammar exercises,
   - a spaced-repetition vocabulary deck,
   - speaking and listening practice,
   - an AI tutor that knows the learner's actual history.

**Today (baseline, see audit):** a single-page vanilla JS app with a bilingual editor, local IndexedDB CRUD, pin, history, dark/light theme, bilingual TTS, and a free-text Gemini evaluation via an unauthenticated proxy. The XP bar is hardcoded. **Target:** a multi-user, authenticated, tested learning platform (Next.js + Supabase + server-side Gemini) that preserves those working features and the existing tutoring pedagogy.

## 2. Vision and mission

- **Vision:** Indonesian learners who can think, write, and speak in English on their own, without leaning on translation tools.
- **Mission:** turn a daily writing habit into measurable English improvement by showing each learner exactly which mistakes they make, why, and what to practise next.
- **Anti-goal:** QuetzalQuest is **not** a translator. Any feature that produces a full English version before the learner has tried is out of scope (see JRN-14 and EVAL-12).

## 3. Product positioning

| | Translation tools | Grammar checkers | Gamified course apps | **QuetzalQuest** |
|---|---|---|---|---|
| Input | Any text | Learner's English | Fixed curriculum | **Learner's own life, in Indonesian, then English** |
| Output | Finished translation | Silent fixes | Generic lessons | **Explained corrections, then targeted practice** |
| Uses the intended meaning? | n/a | No | n/a | **Yes: the Indonesian original is the reference** |
| Personal history drives practice? | No | Weakly | Partly | **Yes: every exercise traces back to recorded errors** |
| Explanations in Indonesian | No | Rarely | Sometimes | **Always** |

**Positioning statement:** For Indonesian learners at A2-B2 who want to express their own thoughts in English, QuetzalQuest is a journaling coach that turns your writing mistakes into a personal curriculum. Unlike translators and grammar checkers, it makes you do the thinking first and explains every correction in Indonesian.

## 4. Target audience

- **Primary:** Indonesian-speaking adults and older teens (16+), CEFR **A2 to B2** (self-reported), who can already form simple English sentences but make recurring grammar errors and lack confidence writing longer texts.
- **Secondary:** B2+ learners polishing naturalness (word choice, collocations) for study or work.
- **Not targeted:** absolute beginners (pre-A1). The journal workflow assumes basic sentence-building ability. **OPEN DECISION O-1:** whether to show a "not ready yet" guidance screen for self-reported A1 users. *Consequence:* without it, A1 users get evaluations dense with corrections, which is discouraging.
- **Age:** **OPEN DECISION O-2:** minimum age (proposed 16+, set in the Terms). *Consequence:* under-16 users would need parental-consent handling under Indonesian PDP Law No. 27/2022. That is out of scope for MVP.

## 5. User personas

**P1: Rani, 21, university student (self-reported B1).**
- *Goal:* IELTS writing 6.5 next year.
- *Pain:* she mixes up present perfect and simple past, and translators hide her mistakes.
- *Context:* writes in the evening on a laptop, 20-30 minutes.
- *Needs:* precise grammar explanations, tense tracking, proof of progress.

**P2: Dimas, 27, junior staff at a logistics company (A2/B1).**
- *Goal:* write work emails and speak in meetings without freezing.
- *Pain:* limited vocabulary, embarrassed to speak.
- *Context:* mobile, commuting, 10-minute sessions.
- *Needs:* short daily tasks, workplace roleplay, vocabulary review on mobile.

**P3: Sari, 34, self-learner and parent (A2).**
- *Goal:* help her children and regain confidence.
- *Pain:* streak apps punish her for missing days or making mistakes.
- *Context:* irregular schedule, tablet.
- *Needs:* gentle progress tracking that rewards effort, explanations in plain Indonesian, writing hints without full translations.

## 6. User problems and needs

| # | Problem | Evidence / rationale | Need → features |
|---|---|---|---|
| U1 | Translators remove the learning step | Product premise | Translate first, then get feedback → JRN, EVAL-12 |
| U2 | Corrections without explanations don't stick | Existing prompt rules 2-3 (audit G2) | Explanation + rule + example per error → EVAL-03 |
| U3 | Learners don't know which mistakes recur | No error data stored today (audit B2) | Persistent error records and patterns → WEAK |
| U4 | Generic exercises feel irrelevant | Product premise | Exercises generated from own errors → PRAC-02 |
| U5 | New words are forgotten | Product premise | Spaced repetition → VOC-08 |
| U6 | Writing ≠ speaking confidence | Product premise | Speaking and listening practice → SPK, LIS |
| U7 | Streaks that require perfection punish learners | Current rule needs 200 words + zero errors (audit B3) | Effort-based streak → GAM-02 |
| U8 | Journals are private | Personal content | Auth, RLS, no logging, export and deletion → ACC, NFR-SEC |

## 7. Core value proposition

1. **Your life is the curriculum.** You practise expressing things you actually want to say.
2. **Meaning-aware correction.** The AI checks your English against what you meant in Indonesian, and doesn't over-correct sentences that are already correct.
3. **Every mistake becomes practice.** Errors are categorised, counted, and turned into exercises and vocabulary cards.
4. **Honest progress.** Every number on screen comes from recorded activity. Low-data states say "belum cukup data" instead of guessing.

## 8. User journeys

### J1: First session (activation), P0
Landing → sign in (magic link or Google) → onboarding:
1. Self-reported level.
2. Daily goal.
3. Timezone (auto-detected, editable).
4. AI-processing consent.

Then: *(if a legacy local journal store is detected)* import offer → first journal with a daily prompt → evaluation → self-correct one sentence → dashboard shows the first recorded activity and the streak at 1.

### J2: Daily journal loop (core), P0
1. Open **My Journal → New**.
2. Pick or skip a prompt, choose a category and difficulty.
3. Write in Indonesian (autosaved).
4. Write the English translation, optionally asking for a vocabulary **hint** (Assistance Mode).
5. **Evaluate.**
6. Review the sentence-by-sentence comparison.
7. Self-correct the flagged sentences and re-check.
8. Accept suggested words into the vocabulary deck.
9. Follow the "Next step" recommendation (for example, 5 exercises on *present perfect*).

### J3: Practice from weaknesses, P1
Dashboard "Area to improve: Present Perfect (7 errors in 30 days)" → **Practice** → 10 mixed exercises tagged `tense.present_perfect` → score, explanations, attempt history → the weakness tracker updates.

### J4: Vocabulary review, P1
Dashboard "12 cards due" → flashcards (rate Again/Hard/Good/Easy) → session summary → streak credit once the threshold is met.

### J5: Speaking roleplay, P2
**Speaking & Listening → Roleplay: Job interview** → speak each turn (speech-to-text) → AI partner replies (TTS) → end-of-session feedback, split into grammar, recognition, fluency, and pronunciation.

### J6: Ask the tutor, P1
"Kenapa aku selalu salah pakai *since* dan *for*?" → the tutor answers using recorded errors ("In your last 30 days you made 4 errors with *for/since*; here are 2 of your own sentences…") → offers a 5-exercise set.

### J7: Leave or export, P0
**Settings → Account** → export all data (JSON) → delete account → confirmation → all user rows and the auth identity are removed.

## 9. Functional requirements by module

Each requirement lists its acceptance criteria (AC). "Verified" means its AC are covered by an automated test or a recorded manual end-to-end check (see §14).

### Module 1: Intelligent Journal Workspace (`JRN`)

| ID | Requirement | Pri | Acceptance criteria |
|---|---|---|---|
| JRN-01 | **Indonesian editor** | P0 | Multi-line editor with a visible label. Accepts up to **6,000 characters**. Above that, the counter turns to the error state and save/evaluate are blocked with an Indonesian message. Text is preserved exactly (whitespace, line breaks). |
| JRN-02 | **English translation editor** | P0 | Same limits as JRN-01. Side by side with the Indonesian editor at ≥1024 px, tabbed or stacked below (see UIUX §8.2). `spellcheck` and browser autocorrect are **off by default** in the English editor, with a user preference to turn them on, so the browser doesn't fix mistakes before the AI can teach them. |
| JRN-03 | **Autosave** | P0 | (a) Every change is written to the local draft store within **1 s** after typing stops. (b) When online, it syncs to the server at most every **10 s** and on blur/visibility change. (c) Status indicator shows *Menyimpan… / Tersimpan / Offline: tersimpan di perangkat / Gagal menyimpan*. (d) No data loss when the tab is closed 2 s after the last keystroke (Playwright test). |
| JRN-04 | **Draft recovery** | P0 | (a) If a local draft is newer than the server copy, the user sees "Ada versi lebih baru di perangkat ini" with *Gunakan versi perangkat* / *Gunakan versi server*. (b) Unsaved new entries survive reload and browser restart. (c) Drafts are scoped per user. On sign-out, synced drafts are cleared. If any draft is unsynced, the user chooses: retry sync, sign out and keep the drafts on this device (only shown to the same account later), or cancel. Drafts are never silently deleted. |
| JRN-05 | **Word counter** | P0 | Live word count for each editor, counted by splitting on whitespace with the same function in the browser, the server and the database (v1.2: replaces `Intl.Segmenter`, which SQL can't reproduce; see DESIGN §20 D-4), plus a character count near the limit. |
| JRN-06 | **Writing goals** | P1 | The user sets a daily words goal (default 100 English words, range 20-1,000). Progress shows in the editor and the dashboard. Only words in **evaluated** journals that day count toward "goal met". |
| JRN-07 | **Daily writing prompts** | P1 | A curated, seeded prompt bank in Indonesian (≥60 prompts at launch, tagged by category and difficulty). One "prompt of the day" per user per local day (deterministic). The user can shuffle up to 3 times or write freely. The chosen prompt is stored with the journal. |
| JRN-08 | **Categories** | P1 | Seeded categories (Harian, Pekerjaan, Kuliah/Sekolah, Perjalanan, Perasaan, Opini, Lainnya) plus up to 20 user-defined ones. A journal has 0 or 1 category. Deleting a category un-assigns its journals and does not delete them. |
| JRN-09 | **History** | P0 | Paginated list (20 per page), newest *written* date first, pinned first. Each item shows date, category, a short Indonesian and English excerpt (plain text), evaluation status, and word count. |
| JRN-10 | **Search** | P1 | Case-insensitive search over Indonesian and English text and titles. Results in under 1 s for 1,000 journals *(initial target)*. Matches are highlighted safely (escaped text). |
| JRN-11 | **Filtering** | P1 | Filter by category, date range, status (draft / evaluated / archived), pinned, difficulty. Filters combine with AND and are reflected in the URL query. |
| JRN-12 | **Pin** | P0 | Toggle pin from the list and the workspace. Pinned items appear in a "Disematkan" group. Preserves existing behaviour (audit A2). |
| JRN-13 | **Edit / delete / archive** | P0 | (a) Edit keeps `created_at` and the original `written_at`. Only `updated_at` changes (fixes audit B5). (b) Editing the English after an evaluation marks the evaluation "outdated" and does **not** re-run AI automatically. (c) Delete requires confirmation and is a hard delete of the journal, its evaluations, and its error records. Error statistics are recomputed without it. XP and streak days already earned are kept: the activity-log entries stay but lose their link (DESIGN §6.4). (d) Archive hides from the default history and is reversible. |
| JRN-14 | **Writing Assistance Mode (hints)** | P1 | (a) The user selects an Indonesian word or phrase (or types one) and asks *Bantu kosakata*. (b) The AI returns **at most 3** candidate English words or short phrases with part of speech and a one-line Indonesian usage note. It **never** returns a full translated sentence of the user's text. (c) The selected phrase is limited to 80 characters, and a server-side check rejects any hint option longer than 6 words (DESIGN §7.5). (d) At most 10 hints per journal. Hint usage is recorded and shown on the evaluation ("3 bantuan dipakai"). (e) Hints do not reduce XP. |
| JRN-15 | **Writing difficulty** | P1 | The user tags each journal *Santai / Menengah / Menantang*. Prompts are filtered by it. Difficulty is stored and used in analytics. It does not change grading strictness. |
| JRN-16 | **Comfortable long-form writing** | P0 | Editors grow with content (min 12 lines, no fixed 250 px box), optional focus mode hiding navigation, line length ≤ 75 characters in focus mode, font size preference (S/M/L). See UIUX §8.2. |

### Module 2: AI Grammar & Translation Coach (`EVAL`)

**What the AI receives:** the Indonesian text, the English text segmented server-side into numbered sentences, the learner's self-reported level, and the fixed coaching rules below. It receives **no** user identifiers and no other journals.

**What it must return:** a JSON object matching the `EvaluationResult` schema (DESIGN §7.3). Anything that fails validation is retried once, then reported as a failed evaluation. Nothing unvalidated is ever shown.

**Coaching rules** (preserved from the existing prompt, audit G2, and made testable):
- R1: Ignore capitalisation entirely. Never report it.
- R2: Classify every issue as exactly one **kind**: `grammar_error`, `word_choice`, or `naturalness`.
- R3: Don't change a sentence that is already correct. If correct, `status = "correct"` and `corrected = original`.
- R4: Preserve the meaning of the Indonesian. Add no information that isn't in it.
- R5: Explain in simple Indonesian. English examples stay English.
- R6: At most 1 corrected version and 1 natural alternative per sentence.
- R7: For verb and tense issues, include the verb used, the correct verb, why, the pattern, and when the tense is used.
- R8: No praise filler, no emoji, no HTML or Markdown in any field.
- R9: If the intended meaning is ambiguous, set `confidence` to `medium` or `low` and give an `ambiguity_note` instead of asserting an error.

| ID | Requirement | Pri | Acceptance criteria |
|---|---|---|---|
| EVAL-01 | **Evaluate** a journal | P0 | Allowed only when both texts are non-empty and within limits. Result is shown in **≤ 20 s at p95** *(initial target)*, with a progress state. The result is persisted and re-opening shows it without a new AI call. |
| EVAL-02 | **Error categories** | P0 | Every issue has `category` ∈ {grammar, tense, verb_form, subject_verb_agreement, vocabulary, preposition, article, word_order, sentence_structure, punctuation, naturalness, context} and a `skill_tag` from the seeded skill taxonomy (DESIGN §6, table `skills`). An unknown tag fails validation. |
| EVAL-03 | **Seven-part feedback per issue/sentence** | P0 | For each sentence with issues, the UI shows: (1) original sentence, (2) corrected sentence, (3) error identification (highlighted span + category label), (4) detailed explanation (Indonesian), (5) grammar rule (name + pattern), (6) natural alternative (only when it differs from the correction), (7) learning point. Missing (1)-(5) fails validation. (6)-(7) may be null. |
| EVAL-04 | **Sentence-by-sentence comparison** | P0 | The English text is split into sentences server-side (`Intl.Segmenter`, `en`). The AI must return exactly one entry per sentence index, otherwise it is retried. The UI pairs each English sentence with its best-matching Indonesian segment when the AI provides one (nullable, never required). |
| EVAL-05 | **Highlight incorrect and corrected words** | P0 | Highlights come from a **deterministic word diff** between `original` and `corrected` computed in the app. AI-provided spans are used only to attach explanations, and are re-located with an exact substring check. A span that can't be located keeps the explanation but loses the highlight. Removed words are marked as deleted, added words as inserted. Colour is never the only signal (UIUX §12). |
| EVAL-06 | **Explain why** | P0 | Each `grammar_error` and `word_choice` issue has a non-empty Indonesian explanation (≥ 20 characters, validated) and, for `grammar_error`, a rule name and pattern. |
| EVAL-07 | **Grammar vs style distinction** | P0 | Issues of kind `naturalness` are shown under "Saran (bukan kesalahan)" and are **excluded** from grammar accuracy (WEAK-02). Golden-set target: ≤ 5% of correct sentences receive a `grammar_error` *(initial target, see §15)*. |
| EVAL-08 | **Avoid unnecessary rewriting** | P0 | Golden-set target: for sentences with errors, the median word-level edit distance between `original` and `corrected` is ≤ 1.5× the annotated minimal correction *(initial target)*. |
| EVAL-09 | **Confidence-aware feedback** | P0 | Each issue has `confidence` ∈ {high, medium, low}. Low-confidence issues are shown as "Mungkin…" with the ambiguity note, are **not** counted in weakness statistics, and are not used to generate exercises. |
| EVAL-10 | **Overall summary** | P0 | `meaning_preserved` ∈ {yes, partial, no} with a short Indonesian note, counts per kind, and at most 3 learning points. No numeric "score out of 100" is shown, to avoid false precision. **OPEN DECISION O-3:** whether to show any per-journal score. *Consequence:* a score is motivating but invites gaming and implies a precision the AI doesn't have. |
| EVAL-11 | **Self-correction** | P0 | (a) For each sentence with issues the user can type a new attempt *before* revealing the correction (the correction is collapsed by default: "Coba perbaiki sendiri dulu"). (b) *Check* sends only that sentence, its original, the issues, and the Indonesian segment to a lightweight check. Result ∈ {fixed, partially_fixed, not_fixed} with a one-line reason. (c) At most 3 attempts per sentence. Every attempt is stored. (d) The user can reveal the answer at any time. (e) A self-correction attempt earns effort XP whether or not it is correct (GAM-01). (f) After the 3rd attempt, or when the sentence is marked fixed, the input is locked, the correction, explanation, and rule are shown automatically, and all previous attempts stay visible with their verdicts. Nothing the user typed is deleted. |
| EVAL-12 | **No full translation on demand** | P0 | There is no button that produces a full English translation from the Indonesian text before the user has written their own. The natural alternative is shown only per sentence, after evaluation. |
| EVAL-13 | **Re-evaluate after edits** | P0 | A new evaluation creates a new version (`revision` + 1) and keeps the previous ones viewable. Weakness statistics use only the **first successful** evaluation of each journal (failed attempts don't count), so re-evaluating doesn't inflate accuracy (WEAK-02). |
| EVAL-14 | **Vocabulary suggestions** | P0 | At most 5 per evaluation, each with a reason ∈ {misused, missing_word, upgrade} and the context sentence. One click saves it to the vocabulary deck (VOC-02), pre-filled. |
| EVAL-15 | **Failure handling** | P0 | On AI timeout, rate limit, invalid output after retry, or safety block, the journal stays saved, the evaluation is stored as `failed` with a reason code, the UI shows an Indonesian error with a *Coba lagi* button, and **no** XP, streak, or stats are recorded. |
| EVAL-16 | **Listen to corrections (TTS)** | P0 | Preserved feature (audit A5): play the corrected sentence, the natural alternative, or the full corrected text in English. Play the explanation with segment language taken from structured fields (`lang`), not from HTML tags. |
| EVAL-17 | **CEFR writing estimate per evaluation** | P1 | When the English text is ≥ 80 words, the AI also returns `cefr_estimate` ∈ {A1…C2} with a rubric rationale and confidence. It is stored and never shown as a certified level (see DASH-02). |

### Module 3: Personal Weakness Tracker (`WEAK`)

All figures are computed from stored `error_records` and `exercise_attempts`. Below the minimum sample, the UI shows *"Belum cukup data (butuh N lagi)"*.

| ID | Requirement | Pri | Acceptance criteria |
|---|---|---|---|
| WEAK-01 | **Error recording** | P0 | Every `high`/`medium` confidence issue from a *first* evaluation becomes one `error_records` row (user, source, skill_tag, kind, category, spans, timestamp). Exercise mistakes and speaking-turn grammar issues also create records with their source type. Deleting the source deletes its records. |
| WEAK-02 | **Grammar accuracy** | P0 | *Definition:* sentences from first evaluations with zero `grammar_error` issues ÷ all sentences from first evaluations, for a period. Shown only when ≥ 20 sentences are in the period. |
| WEAK-03 | **Tense accuracy** | P1 | *Definition:* per tense skill_tag, (tense uses − tense errors) ÷ tense uses, where "tense uses" comes from the AI's per-sentence `tenses_used` list. Labelled "berdasarkan analisis AI". Shown per tense when uses ≥ 10. |
| WEAK-04 | **Verb form accuracy** | P1 | Same method as WEAK-03 for `verb_form.*` tags, plus exercise accuracy for those tags. |
| WEAK-05 | **Vocabulary development** | P1 | Counts of words saved, words *learned* (VOC-09 definition), and `word_choice` errors per 100 words over time. |
| WEAK-06 | **Most frequent errors** | P0 | Top 5 skill_tags by error count in the last 30 days, with counts and 2 of the user's own example sentences each. |
| WEAK-07 | **Recurring mistake detection** | P0 | A skill_tag is **recurring** when it has ≥ 3 error records in the last 30 days from ≥ 2 different sources (journals or exercises). Recurring tags produce a recommendation ("Latih Present Perfect") linked to PRAC-02. Unit-tested with fixtures. |
| WEAK-08 | **Improvement trends** | P1 | For each tracked metric, compare the last 30 days with the previous 30 days. A trend arrow is shown only if both windows meet the minimum sample. Otherwise "belum cukup data". |
| WEAK-09 | **Strongest / weakest skills** | P1 | Ranked by combined error rate (journal + exercise) for skills with ≥ 10 opportunities. Weakest = highest error rate, strongest = lowest. Ties broken by sample size. |
| WEAK-10 | **Historical comparison** | P1 | A monthly table of each metric since sign-up. Months without data are blank, never interpolated. |

### Module 4: Smart Vocabulary Builder (`VOC`)

| ID | Requirement | Pri | Acceptance criteria |
|---|---|---|---|
| VOC-01 | **Personal dictionary** | P1 | List, search, filter (category, status: new / learning / learned, source) and sort. Up to 5,000 items per user. |
| VOC-02 | **Save words** | P1 | From evaluation suggestions (one click), from a text selection in the English editor or feedback, or manually. Duplicate terms (case-insensitive, same sense) are merged, not duplicated. |
| VOC-03 | **Enrichment** | P1 | On save, the AI provides: English definition (learner-level), Indonesian translation(s), part of speech, up to 3 synonyms, up to 3 antonyms (may be empty), 2 example sentences, and a usage note. Output is validated against a schema and is user-editable. The user's own context sentence is kept verbatim. |
| VOC-04 | **Pronunciation** | P1 | Play the word and its examples via TTS in the chosen accent (LIS-05). IPA is shown **only** if provided by the enrichment with `confidence = high`. Otherwise it is hidden. **OPEN DECISION O-4:** licensed dictionary API for IPA and audio. *Consequence:* without it, IPA coverage is partial and AI-sourced. |
| VOC-05 | **Categories** | P1 | Seeded plus user-defined tags. Multiple per item. |
| VOC-06 | **Flashcards** | P1 | Front: English term (or Indonesian, switchable). Back: meaning, example, audio. Keyboard: Space to flip, 1-4 to rate. |
| VOC-07 | **Quizzes** | P1 | Generated from the user's own items: meaning MCQ, fill-in-the-context, and listening-spell. Distractors come from the user's other items or the enrichment synonyms. Results feed SRS as a "Good" or "Again" rating. |
| VOC-08 | **Spaced repetition** | P1 | SM-2-style scheduling with 4 ratings (algorithm and parameters in DESIGN §8.2). Each review is logged. "Due today" count is correct in the user's timezone. Unit-tested scheduling table. |
| VOC-09 | **"Learned" definition** | P1 | An item is *learned* when its interval is ≥ 21 days and the last review was rated ≥ Good. Lapsing (Again) returns it to *learning*. "Vocabulary learned" uses only this definition. |
| VOC-10 | **Recommendations from journals** | P1 | Words with `word_choice` or `vocabulary` errors in the last 30 days are suggested first ("Kata yang sering keliru"), then evaluation suggestions not yet saved. |

### Module 5: Interactive Grammar Practice (`PRAC`)

| ID | Requirement | Pri | Acceptance criteria |
|---|---|---|---|
| PRAC-01 | **Eight exercise types** | P1 | fill_blank, multiple_choice, sentence_correction, verb_conjugation, word_arrangement, translation_challenge (ID→EN, graded by AI against accepted answers), error_identification, contextual_grammar. Each has a JSON schema (DESIGN §7.5). |
| PRAC-02 | **Adaptive selection** | P1 | A session of 10 items: ≥ 60% target the user's recurring or weakest skill_tags (WEAK-07/09) when they exist, about 20% review previously missed items, and the rest broadens to adjacent skills. With no profile data, items follow the self-reported level. The selection is logged with the reason per item. |
| PRAC-03 | **Generation and validation** | P1 | Items are AI-generated per skill_tag and level, validated by schema plus deterministic checks (the answer is among the options for MCQ, the arrangement tokens match the answer, the blank appears exactly once). Invalid items are discarded. Generated items are cached and reused per skill and level to control cost. Items built from the user's own sentences cite them. |
| PRAC-04 | **Per-item feedback** | P1 | After each answer: correct or incorrect, the correct answer, an Indonesian explanation, and the rule. Deterministic types are graded in code. Only translation_challenge and open sentence_correction are graded by the AI, with a fallback to "accepted answers" matching. |
| PRAC-05 | **Score** | P1 | Session score = correct ÷ answered. Partial credit (0.5) only for AI-graded "acceptable with minor issue". Shown at the end of the session with a per-skill breakdown. |
| PRAC-06 | **Attempt history** | P1 | Every attempt is stored (answer, correctness, time taken). History is per skill and per item. Wrong answers create `error_records` (source = exercise). |
| PRAC-07 | **No meaningless repetition** | P1 | The same item isn't shown twice in a session or within 3 days unless it was answered wrongly (spaced re-test). No two consecutive items with an identical stem. |
| PRAC-08 | **Learning feedback** | P1 | The end-of-session summary names the strongest and weakest skill in this session and the next recommended action. |

### Module 6: Speaking & Listening (`SPK`, `LIS`)

**Honesty rule:** the UI separates four kinds of feedback, and never shows one as another:
1. **Speech recognition:** what the system heard.
2. **Grammar:** analysis of the transcript.
3. **Fluency:** measurable proxies only: words per minute and the duration of long pauses where available.
4. **Pronunciation:** only "target-match" checks (did the system recognise the words you were asked to say). Explicitly labelled as *not* a phoneme-level assessment.

| ID | Requirement | Pri | Acceptance criteria |
|---|---|---|---|
| SPK-01 | **AI conversation partner** | P2 | Turn-based voice or text chat. The user records up to 60 s per turn, it is transcribed, and the AI replies in English at the user's level (≤ 60 words) with optional TTS. The user can always type instead of speaking. |
| SPK-02 | **Roleplay scenarios** | P2 | Six scenarios: Restaurant, Travel, Job Interview, Workplace, Academic Discussion, Daily Conversation. Each has a goal, a role card in Indonesian, and an end condition (goal reached or 12 turns). |
| SPK-03 | **Daily speaking challenge** | P2 | One prompt per day (deterministic per user and day). The user speaks 30-90 s. Feedback uses the four-way split. |
| SPK-04 | **Speech-to-text** | P2 | The transcript is shown to the user and editable *only* as "Koreksi transkrip" (marked as user-edited, and then excluded from recognition metrics). The provider is an OPEN DECISION (O-5, DESIGN §7.7). |
| SPK-05 | **Pronunciation feedback (limited)** | P2 | Available only in *Listen & Repeat* and daily-challenge read-aloud, where a target text exists. Words in the target that are missing or replaced in the transcript are listed as "tidak dikenali sistem: mungkin pelafalan, mungkin kualitas mikrofon". No scores per phoneme. Copy states the limitation. |
| SPK-06 | **Speaking history** | P2 | A list of sessions with date, mode, scenario, duration, transcript, and feedback. Audio is **not stored** by default. **OPEN DECISION O-6:** optional audio retention for self-review. *Consequence:* storage cost and more sensitive personal data. |
| LIS-01 | **Listen and repeat** | P2 | Sentences drawn from the user's corrected journals and the vocabulary examples. Play, record, and run the target-match check. |
| LIS-02 | **Dictation** | P2 | Play a sentence (replays allowed, at 0.75× and 1×). The user types it and gets a word-level diff. Errors are logged by type (spelling vs missing word). |
| LIS-03 | **Audio comprehension** | P2 | A short AI-generated passage (level-appropriate, ≤ 120 words) played via TTS, then 3 MCQ questions in Indonesian or English. The transcript is shown after answering. |
| LIS-04 | **Corrected journal audio** | P1 | From any evaluated journal: play the corrected full text, sentence by sentence, with the current sentence highlighted. Uses the same TTS as EVAL-16. |
| LIS-05 | **Different accents** | P2 | An accent preference among en-US, en-GB, en-AU, and en-IN. Only accents with an available voice on the user's device, or the server TTS if adopted (O-5), are listed. Unavailable accents are hidden, not faked. |

### Module 7: Learning Dashboard & Progression (`DASH`, `GAM`)

| ID | Requirement | Pri | Acceptance criteria |
|---|---|---|---|
| DASH-01 | **Dashboard** | P0 | Shows: today's next step (DASH-10), the streak, today's goal progress, journals completed, grammar accuracy (WEAK-02), top 3 weaknesses, vocabulary due and learned (P1), speaking activities (P2), and learning time. Every tile links to its source data. Every number has an empty or low-data state. |
| DASH-02 | **Current level and CEFR progress** | P1 | Shows (a) the **self-reported** level, and (b) the **Estimasi CEFR** = median of the `cefr_estimate` values from the last 5 evaluations with ≥ 80 words, with a range and confidence. Shown only when ≥ 3 such evaluations exist, and always labelled *"Perkiraan dari tulisanmu, bukan sertifikasi resmi."* A placement test is **OPEN DECISION O-7** (needs a validated item bank). *Consequence:* without one, the starting level is self-reported only. |
| DASH-03 | **Learning time** | P1 | Sum of *active* time: editor focus with input in the last 60 s (measured in the browser and reported with saves, capped server-side at the elapsed time and 3 h per journal per day), plus practice, review, and speaking session durations, capped at 30 minutes of inactivity per session. Labelled "perkiraan waktu aktif". Never affects XP or streak. |
| DASH-04 | **Weekly / monthly activity** | P1 | Bar charts of qualifying activities per day for the week and month, from `learning_activities`. |
| DASH-05 | **Learning goals** | P1 | Daily words goal (JRN-06), weekly journals goal (default 3), daily reviews goal (default 10). Editable in Preferences. |
| DASH-06 | **Personal weaknesses** | P0 | Embeds WEAK-06/07 with links to practice. |
| DASH-07 | **Achievements display** | P2 | Earned and locked achievements with criteria visible. |
| DASH-08 | **My Progress page** | P1 | The full WEAK-02…10 charts and tables. |
| DASH-09 | **Learning calendar** | P2 | Month grid. Each day shows qualifying activities by type, streak days, and a link to that day's journals and sessions. Timezone-correct. |
| DASH-10 | **Next recommended activity** | P0 | A deterministic rule engine (DESIGN §8.4), in priority order: (1) unfinished self-corrections from the last evaluation (≤ 3 days old), (2) vocabulary due ≥ 10, (3) a recurring weakness without practice in 2 days, (4) no journal today, (5) a speaking challenge not done today. Each recommendation shows its reason. Unit-tested. |
| GAM-01 | **XP for effort** | P0 | XP is awarded **only** by the server from recorded activities (table in DESIGN §8.3). Defaults: evaluated journal 20 + 1 per 10 English words (max +20), self-correction attempt 3 (max 30 per journal), exercise answered 2, practice session completed 10, vocabulary review 1 (max 50 per day), vocabulary session completed 5, speaking or listening session completed 15, all daily missions completed 30. Correctness never reduces XP, and accuracy bonuses are small (≤ 20%). Daily XP cap 400. Each activity is awarded at most once (idempotent). |
| GAM-02 | **Daily streak (approved rule)** | P0 | A local day (user timezone) counts if **at least one qualifying activity was completed**: (a) a journal evaluated successfully, (b) a practice session with ≥ 5 answered items, (c) a vocabulary session with ≥ 10 reviews, or ≥ 5 new words saved and reviewed once, or (d) a speaking or listening session completed (≥ 3 user turns, or ≥ 5 listening items). **Mistakes never break or block a streak.** A failed AI call doesn't count (nothing was completed). The streak is computed server-side from `learning_activities`. Unit tests cover the timezone boundary, a DST zone, a missed day, and the same day twice. |
| GAM-03 | **Levels** | P0 | Level derived from total XP: level *n* needs `50·n·(n+1)` total XP. The bar shows real XP. Replaces the hardcoded bar (audit C). Level names are a fixed list in Indonesian/English (UIUX §11.6). |
| GAM-04 | **Achievements** | P2 | A seeded list of ≥ 15 achievements with explicit, data-checkable criteria (for example, *First Evaluation*, *7-day streak*, *50 self-corrections*, *100 words learned*, *Present Perfect improved: error rate down ≥ 30% with n ≥ 20 in both windows*). Awarded once, idempotently. |
| GAM-05 | **Daily missions** | P2 | Three missions per local day, chosen deterministically from the user's state (for example, "Ulas 10 kartu" only if ≥ 10 are due). Progress comes from activities. Completing all three gives bonus XP of 30. |
| GAM-06 | **Weekly challenges** | P2 | One per week (Mon-Sun, local time), for example "4 jurnal minggu ini". Progress comes from activities. |
| GAM-07 | **Learning milestones** | P2 | Notifications for milestones (first 10 journals, first learned word, level up) shown in-app only. **OPEN DECISION O-8:** email or push reminders. *Consequence:* re-engagement versus notification fatigue and email deliverability setup. |

### Module 8: Personal AI Tutor (`TUT`)

| ID | Requirement | Pri | Acceptance criteria |
|---|---|---|---|
| TUT-01 | **Chat** | P1 | Text chat in Indonesian or English. Answers stream. Up to 2,000 characters per message. Conversations are stored and can be deleted. |
| TUT-02 | **Grounding** | P1 | Every request includes a server-built **Learner Context** (DESIGN §8.5): self-reported level, CEFR estimate (if any), top recurring skill_tags with counts and dates, accuracy metrics with sample sizes, vocabulary counts, recent exercise accuracy per skill, goals, and the current streak. Nothing else about the user is sent. |
| TUT-03 | **No invented memory** | P1 | When asked about data not in the Learner Context, the tutor says it doesn't have that data (golden test: "Apa kesalahanku minggu lalu?" with an empty profile → states there's no data). Claims about the user must cite figures that exist in the context (spot-checked in the golden set). |
| TUT-04 | **Capabilities** | P1 | Explain grammar, explain vocabulary differences, give contextual examples, identify recurring mistakes (from context), recommend priorities, and create a study plan. |
| TUT-05 | **Actions** | P1 | The tutor can return structured actions (`start_practice{skill_tags}`, `review_vocabulary`, `open_journal{id}`, `save_study_plan`). These render as buttons. The server validates that referenced IDs belong to the user. |
| TUT-06 | **Study plans** | P1 | A 7- or 14-day plan of daily tasks tied to skill_tags and goals. Saved and shown on the dashboard. Each task links to a real feature. |
| TUT-07 | **Scope guard** | P1 | Off-topic requests (unrelated to learning English) get a short redirect. The tutor won't write the user's journal translation for them (EVAL-12). |

### Cross-cutting: Account, privacy, and legacy import (`ACC`, `IMP`)

| ID | Requirement | Pri | Acceptance criteria |
|---|---|---|---|
| ACC-01 | **Sign-in** | P0 | Supabase Auth with **email magic link** and **Google**. Both identities with the same verified email resolve to **one** account (identity linking). |
| ACC-02 | **Account recovery** | P0 | (a) Lost Google access: sign in with a magic link to the same email. (b) Changed email: change it in Settings with confirmation to both old and new addresses. (c) Lost access to the email inbox: there is no self-serve path; a support contact is listed (**OPEN DECISION O-9:** support channel and identity-verification policy). Documented on the login help page. |
| ACC-03 | **Onboarding** | P0 | Self-reported level, goals, timezone (auto-detected), interface language fixed to Indonesian, and AI-processing consent (required to use AI features; journals still work without it). |
| ACC-04 | **Profile / Settings / Preferences** | P0 | Profile: display name, level, timezone. Preferences: theme (system/dark/light), font size, accent, spellcheck in the English editor, goals, TTS rate. Settings: email, linked identities, data export, account deletion. |
| ACC-05 | **Data export** | P0 | One click downloads a JSON of all user data (journals, evaluations, errors, vocabulary, attempts, sessions, activities) within 30 s for typical accounts. |
| ACC-06 | **Account deletion** | P0 | Requires typed confirmation. Deletes all user rows (cascade) and the auth user. Local drafts are cleared. The account is locked as soon as deletion starts. Deletion is shown as **complete only after verification** (0 rows + auth user absent). A partial failure shows "sedang diproses" with a reference and is retried automatically (DESIGN §9.7). An E2E test verifies no rows remain for that user ID. The privacy notice discloses that platform backups may hold data until they expire. |
| IMP-01 | **Detect legacy data** | P0 | After sign-in, on the **same origin as the old app**, the client checks for IndexedDB `EnglishJournalDB` (v1, store `journals`). If found and not yet fully imported, it offers *Impor jurnal lama*. It never imports automatically. |
| IMP-02 | **Consent and preview** | P0 | Shows the count, date range, and a preview list. The user can deselect entries. Nothing is sent until they confirm. |
| IMP-03 | **Fidelity** | P0 | For each entry: `idContent`, `enContent`, `date` → `written_at` (falls back to the import time and is flagged if missing or invalid), `isPinned`. The legacy `feedback` HTML is converted to **plain text** (tags stripped server-side) and stored as `legacy_feedback_text`, shown read-only as "Evaluasi lama (format lama)". It is **not** counted as an evaluation and creates no error records or XP. |
| IMP-04 | **Idempotency** | P0 | Each imported row carries `(legacy_source = 'indexeddb_v1', legacy_id = <old id>)`, unique per user. Re-running the import inserts 0 duplicates (E2E test: import twice → same count). |
| IMP-05 | **Afterwards** | P0 | Shows a result summary (imported / skipped as duplicate / failed). Optional: *Hapus data lama dari browser ini* (off by default). Legacy `localStorage` streak values are **not** imported (they were client-trusted, audit F8). |

## 10. Non-functional requirements (`NFR`)

| ID | Area | Requirement / AC |
|---|---|---|
| NFR-SEC-01 | Auth and authorization | Every data route requires a session. Postgres RLS on **every** user table (`user_id = auth.uid()`). An automated test proves user A can't read or write user B's rows via the API or directly via the Supabase client. |
| NFR-SEC-02 | AI endpoint safety | No endpoint accepts a raw prompt. The server builds all prompts from validated fields. Fixes audit F1. |
| NFR-SEC-03 | Rate limits and quotas | Per-user limits (defaults in DESIGN §9.4), plus a global daily AI spend cap with graceful degradation. Exceeding them returns 429 with an Indonesian message and a retry time. |
| NFR-SEC-04 | Input limits | Request bodies ≤ 64 KB (legacy-import batches ≤ 512 KB, audio upload ≤ 2 MB). Per-field limits are validated with Zod on the server. |
| NFR-SEC-05 | XSS | No `dangerouslySetInnerHTML` with user or AI content (enforced by a lint rule). AI output is text-only JSON. CSP with nonces. Fixes audit F2/F3. |
| NFR-SEC-06 | Secrets | The Gemini key and the Supabase service-role key exist only server-side. A CI check fails if they appear in the client bundle. |
| NFR-PRIV-01 | Privacy | (a) Journal text, prompts, and AI outputs are never written to logs. (b) A paid-tier Gemini project is required in production (on the free tier Google may use content to improve products). (c) API-side storage is disabled with `store:false` on every Interactions API call (DESIGN §7.1). (d) The privacy notice explains AI processing in Indonesian. |
| NFR-PRIV-02 | Data rights | Export (ACC-05) and deletion (ACC-06). **OPEN DECISION O-10:** retention of inactive accounts. |
| NFR-REL-01 | AI reliability | Timeouts (evaluation 45 s, others 20 s), 1 retry on invalid JSON or 5xx with jitter, circuit-breaker style degradation when the provider fails repeatedly. The user always keeps their text. |
| NFR-REL-02 | Data durability | Supabase Pro daily backups (7-day retention) **or**, if on the Free plan, a scheduled `db dump` off-site. **OPEN DECISION O-11:** Supabase plan. *Consequence:* the Free plan has no automatic backups. |
| NFR-PERF-01 | Performance | Dashboard LCP ≤ 2.5 s at p75 on a mid-range Android over 4G *(initial target)*. Journal list ≤ 1 s for 1,000 entries. |
| NFR-A11Y-01 | Accessibility | WCAG 2.2 AA: contrast, keyboard operability, focus visible, screen-reader labels, reduced motion (details in UIUX §12). Automated axe checks in E2E show 0 serious or critical violations on main pages. |
| NFR-I18N-01 | Language | UI copy and AI explanations in Indonesian. English learning content stays English. All technical docs in English. |
| NFR-COMPAT-01 | Browsers | Latest 2 versions of Chrome, Edge, Firefox, Safari (desktop and iOS), and Chrome Android. Speech features degrade gracefully where APIs are missing (feature-detected, with an explanation shown). |
| NFR-OBS-01 | Observability | Structured logs with request ID, route, user ID (hashed), model, tokens, latency, and outcome. No content. Error tracking: **OPEN DECISION O-12** (Sentry or similar). |
| NFR-COST-01 | AI cost | Token usage is recorded per call (`ai_usage`). An admin-only (owner) SQL view shows daily cost. The budget cap is set by environment variable. |

## 11. Feature dependencies

```mermaid
flowchart LR
    ACC[ACC Auth and profile] --> JRN[JRN Journal]
    ACC --> IMP[IMP Legacy import]
    JRN --> EVAL[EVAL AI coach]
    EVAL --> WEAK[WEAK Weakness tracker]
    EVAL --> VOC[VOC Vocabulary]
    WEAK --> PRAC[PRAC Grammar practice]
    PRAC --> WEAK
    VOC --> LIS[LIS Listening]
    EVAL --> LIS
    WEAK --> TUT[TUT AI tutor]
    VOC --> TUT
    PRAC --> TUT
    ACT[learning_activities log] --> GAM[GAM XP streak achievements]
    ACT --> DASH[DASH Dashboard]
    EVAL --> ACT
    PRAC --> ACT
    VOC --> ACT
    SPK[SPK Speaking] --> ACT
    WEAK --> DASH
```

**Key rule:** every module that represents learning writes to the single `learning_activities` log (DESIGN §6). XP, streak, calendar, learning time, missions, and achievements are all derived from it. No module keeps its own private counter.

## 12. Feature priorities and roadmap

The phases follow the owner's required order. No later phase starts before the earlier phase's AC pass.

| Phase | Content | Requirements |
|---|---|---|
| **A: Foundation** | Audit ✓, docs ✓ (this), Next.js scaffold, design tokens and components, responsive navigation, Supabase schema + RLS, auth, onboarding, security baseline (limits, CSP, rate limiting), legacy import | ACC-01..06, IMP-01..05, NFR-SEC-*, NFR-PRIV-01, NFR-A11Y-01 (foundation) |
| **B: Core learning (MVP)** | Journal workspace, AI coach with structured JSON, sentence comparison, self-correction, error recording, weakness tracker (core), dashboard (core), XP, level and streak (effort rule), model benchmark | JRN-01..05, 09, 12, 13, 16; EVAL-01..16; WEAK-01, 02, 06, 07; DASH-01, 06, 10; GAM-01..03 |
| **C: Adaptive learning** | CEFR estimate, vocabulary builder + SRS, grammar practice, tutor + study plans, remaining journal features, progress page | JRN-06..08, 10, 11, 14, 15; EVAL-17; WEAK-03..05, 08..10; VOC-*; PRAC-*; TUT-*; DASH-02..05, 08; LIS-04 |
| **D: Language fluency** | Conversation partner, roleplay, daily speaking challenge, STT, limited pronunciation feedback, listening (repeat, dictation, comprehension, accents) | SPK-*, LIS-01..03, 05 |
| **E: Product completion** | Achievements, missions, weekly challenges, milestones, calendar, advanced analytics, a11y audit, performance, full QA | GAM-04..07, DASH-07, 09, NFR-PERF-01, full NFR-A11Y-01 |

## 13. MVP definition

**MVP = Phase A + Phase B.** A user can:
1. sign in,
2. import old journals,
3. write and autosave a bilingual journal,
4. get a validated, sentence-by-sentence evaluation explained in Indonesian,
5. self-correct,
6. see their recurring errors and honest accuracy,
7. keep an effort-based streak and earn real XP,
8. export and delete their data,

on a secure backend. **Out of MVP:** vocabulary SRS, practice, tutor, speaking/listening, achievements, calendar. These are required and planned, but not MVP.

## 14. Acceptance and verification policy

- A requirement is **Done** only when its AC are covered by an automated test (unit, integration, or E2E) or a written manual E2E record with steps, date, and result. UI existence alone is never "done".
- These **E2E flows** are mandatory before MVP sign-off:
  - create a journal,
  - save an incomplete draft and recover it,
  - evaluate,
  - review corrections,
  - self-correct,
  - error records created,
  - progress updated,
  - history retrieval, search, and pin,
  - legacy import run twice (no duplicates),
  - export,
  - delete the account (no rows remain),
  - cross-user access denied.
- AI features are additionally checked against the **golden set** (§15) before a model or prompt change ships.
- Each phase ends with a status report: Completed / Partially completed / Not completed / Blocked / Known limitations.

## 15. Success metrics

**AI quality** (golden set, run on every prompt or model change; DESIGN §7.8):

| Metric | Target *(initial)* |
|---|---|
| Schema-valid responses (after ≤ 1 retry) | ≥ 99% |
| Error recall on annotated `grammar_error`s | ≥ 80% |
| False-positive rate (correct sentences flagged `grammar_error`) | ≤ 5% |
| Meaning-preservation agreement with annotator | ≥ 90% |
| Capitalisation issues reported | 0 |
| p95 evaluation latency | ≤ 20 s |
| Median cost per evaluation | Measured and reported (no target until benchmarked) |

**Learning outcomes** (product analytics, aggregated, no content):

| Metric | Definition | Target *(initial)* |
|---|---|---|
| Activation | % of new users with ≥ 1 successful evaluation within 24 h of sign-up | ≥ 60% |
| Self-correction engagement | % of evaluations with errors where ≥ 1 self-correction was attempted | ≥ 50% |
| Recurring-error reduction | For users with a recurring skill_tag and ≥ 8 weeks of activity: error rate weeks 5-8 vs weeks 1-4 | −25% median |
| Vocabulary retention | % of reviews of mature cards (interval ≥ 21 d) rated ≥ Good | ≥ 85% |
| Habit | % of weekly active users with ≥ 3 active days per week | ≥ 40% |
| Retention | D30 retention of activated users | ≥ 25% |

**OPEN DECISION O-13:** product analytics tool and consent (for example, self-hosted or privacy-friendly). *Consequence:* without one, only the learning metrics computed in Postgres are available.

## 16. Future development scope (not in this build)

Listed for traceability only. Nothing here is implemented without separate approval (owner directive §12-13):
- native mobile apps
- offline AI
- teacher or classroom accounts
- social or peer review
- certified CEFR placement
- phoneme-level pronunciation scoring (would need a specialised provider)
- payments or monetisation
- other source languages
- email/push reminders (O-8)

## 17. Open decisions register

Defaults in this table are what the implementation uses until the owner decides. They are **not** approvals. Status per item is tracked in `PROJECT_EXECUTION_STATUS.md` and DESIGN §15.


| ID | Decision | Default until decided | Consequence of default |
|---|---|---|---|
| O-1 | A1 guidance screen | None | A1 users may get overwhelming feedback |
| O-2 | Minimum age | 16+ in Terms | Under-16 consent flow out of scope |
| O-3 | Per-journal numeric score | Not shown | Less "gamey" feedback |
| O-4 | Licensed dictionary/IPA source | AI enrichment, IPA only at high confidence | Partial IPA coverage |
| O-5 | STT and server-TTS provider | Browser Web Speech API for STT and TTS, Gemini transcription as candidate | STT unavailable on Firefox without the server option |
| O-6 | Store speaking audio | No | No replay of own recordings |
| O-7 | Placement test item bank | Self-report + writing estimate | No objective start level |
| O-8 | Email/push reminders | In-app only | Lower re-engagement |
| O-9 | Support channel for account recovery | Owner email on the help page | Manual verification burden |
| O-10 | Inactive account retention | Keep until deleted | Storage grows |
| O-11 | Supabase plan | Pro (daily backups) recommended | Free plan needs manual dumps |
| O-12 | Error tracking tool | Vercel logs only | Harder debugging |
| O-13 | Product analytics | Postgres-derived metrics only | No funnel analytics |
| O-14 | **Final Gemini model(s)** | Benchmark candidates in DESIGN §7.2 before fixing | Cost and quality unknown until benchmarked |
| O-15 | Privacy policy and Terms text (legal review) | Draft by owner | Required before public launch |
