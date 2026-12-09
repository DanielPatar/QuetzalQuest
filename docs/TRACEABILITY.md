# Requirements traceability matrix

> Version 1.0 · 2026-12-08 · PRD v1.2 → code → tests. Status reflects the code in this delivery, checked by reading it and by the test runs in [`TEST_REPORT.md`](TEST_REPORT.md).
>
> **Status:** **Done** = built and covered by an automated test. **Built** = built and reachable in the UI, no dedicated automated test. **Partial** = some acceptance criteria missing (see note). **Not built** = not in this delivery. **Gated** = later phase by plan, hidden (no nav, route 404). **Blocked** = needs the owner's credentials to verify.
>
> **Test keys:** `U` unit (`tests/unit`), `R` DB/RLS (`tests/db/rls.test.ts`), `I` integration (`tests/integration/services.test.ts`), `E` E2E in Chrome (`tests/e2e`).

## Document consistency audit (2026-12-08)

The four documents were cross-checked before implementation and again after it.

| # | Finding | Resolution |
|---|---|---|
| DA-1 | DESIGN S-15 required RLS "enabled + forced", which conflicts with the owner-role `withSystem` path | DESIGN v1.3: enabled, not forced. Every owner-role statement is scoped by `user_id`, enforced by a static guard test |
| DA-2 | DESIGN §8.1 counted stats from `revision = 1`, so a failed first evaluation would hide all stats for that journal | DESIGN v1.3: first *successful* evaluation (`counts_for_stats`). Test `I` "first failed then succeeded" |
| DA-3 | DESIGN still named `record_evaluation_result` (a `SECURITY DEFINER` function) after v1.2 removed such functions | Replaced by the server transaction `storeResult` (DESIGN §6.2, §8.1, §20 D-6) |
| DA-4 | PRD JRN-05 (`Intl.Segmenter` word count) can't match the database word count | PRD v1.2 JRN-05 + DESIGN §20 D-4 |
| DA-5 | DESIGN described a streamed tutor and rolling minute windows | DESIGN §20 D-1, D-3 |
| DA-6 | DESIGN API table listed `POST /api/tutor/plans` as if planned for this phase | Marked ⚠️ not built (TUT-06 below) |
| DA-7 | DESIGN §1 status still said "no code until approval" | DESIGN v1.3 status updated |

## Journal (JRN)
| ID | P | Status | Implementation | Verification / note |
|---|---|---|---|---|
| JRN-01/02 | P0 | Done | `components/journal/editor.tsx` | E core-flow |
| JRN-03 | P0 | Done | IndexedDB + CAS sync (`lib/drafts/store.ts`, `server/journals.ts`) | I A-05, 409 conflict, snapshot · E offline→online |
| JRN-04 | P0 | Done | Local drafts list, conflict dialog | I conflict · E reload keeps text |
| JRN-05 | P0 | Done | `lib/text/words.ts` = DB `word_count()` | U text · R word counts |
| JRN-06 | P1 | Built | Daily word goal in profile, shown on dashboard | — |
| JRN-07 | P1 | **Not built** | `writing_prompts` table seeded with 10 prompts, `journals.prompt_id` exists. No prompt-of-the-day or shuffle UI. PRD asks for ≥ 60 prompts | Gap, listed in status |
| JRN-08 | P1 | Built | Categories API + workspace selector, composite same-owner FK | R S-04 |
| JRN-09 | P0 | Done | `/journal` list | E core-flow |
| JRN-10 | P1 | Done | Case-insensitive search over both texts | I search |
| JRN-11 | P1 | Built | Filters on `/journal` (status, category, difficulty, archived) | — |
| JRN-12 | P0 | Built | Pin toggle | — |
| JRN-13 | P0 | Done | Edit, archive, delete | E user B gets 404 on delete · I isolation |
| JRN-14 | P1 | Done | Word-level hints, max 10 per journal | I hints |
| JRN-15 | P1 | Built | Difficulty per journal | — |
| JRN-16 | P0 | Built | Large resizable editors (12 rows, font-size preference) | The `spellcheck_en` preference is saved but the editor doesn't apply it yet (minor gap) |

## AI evaluation (EVAL)
| ID | P | Status | Implementation | Verification / note |
|---|---|---|---|---|
| EVAL-01 | P0 | Done | `POST /api/journals/[id]/evaluate`, `server/evaluation.ts` | I lifecycle · E core-flow |
| EVAL-02/03/06/07 | P0 | Done | Schema `ai/schemas/evaluation.ts`, prompt `evaluate.v1` | I structured output · E feedback view |
| EVAL-04 | P0 | Done | Server segmentation, sentence count must match | I wrong count rejected |
| EVAL-05 | P0 | Done | Span relocation, highlighted spans | I |
| EVAL-08 | P0 | Done | Rewrites of correct sentences / fresh translations rejected (`validate-evaluation.ts`) | I "AI that rewrites the learner's sentences" |
| EVAL-09 | P0 | Done | Only high/medium confidence counts | I stats |
| EVAL-10 | P0 | Done | Summary card | E "Ringkasan" |
| EVAL-11 | P0 | Done | 3 attempts, then reveal | I self-correction · E attempt recorded |
| EVAL-12 | P0 | Done (app) / Blocked (model) | No translate endpoint. Hints return words only. Tutor rule 3. Fresh translations rejected | I hints + rewrite rejection. Real-model behaviour needs the golden set (Blocked) |
| EVAL-13 | P0 | Done | Revisions, outdated banner, stats from first success | I |
| EVAL-14 | P0 | Done | Suggestions → save to vocabulary | E vocabulary |
| EVAL-15 | P0 | Done | Failed status, retry, no invented result | I provider errors · E AI outage |
| EVAL-16 | P0 | Built | Browser `speechSynthesis` | Needs a real browser with voices; not automated |
| EVAL-17 | P1 | Built | CEFR estimate kept only for ≥ 80 words | I (validator) |

## Weakness tracker (WEAK)
| ID | P | Status | Note |
|---|---|---|---|
| WEAK-01 | P0 | Done | I evaluation stats |
| WEAK-02 | P0 | Done | U metric gates · I dashboard (hidden below n = 20) |
| WEAK-03 | P1 | Built | Tense accuracy on `/progress` (n ≥ 10) |
| WEAK-04 | P1 | **Partial** | Verb-form skills feed practice selection, but `/progress` has no separate verb-form accuracy figure |
| WEAK-05 | P1 | Built | Saved / learned counts, `word_choice` per 100 words (30 days) |
| WEAK-06 | P0 | Done | Top skills · I dashboard |
| WEAK-07 | P0 | Done | U recurring (≥ 3 errors, ≥ 2 sources, 30 days) |
| WEAK-08/09/10 | P1 | Built | 30-day vs previous 30 days, skill rates, monthly table · E `/progress` loads (an E2E run found and fixed an SQL error here) |

## Vocabulary (VOC)
| ID | P | Status | Note |
|---|---|---|---|
| VOC-01/02 | P1 | Done | I save/merge · E save from evaluation and manual add |
| VOC-03 | P1 | Done | I validated enrichment, failure saves the word without invented details |
| VOC-04 | P1 | Built | IPA (with confidence) + TTS |
| VOC-05 | P1 | **Partial** | `tags` column exists; no UI to create or assign categories |
| VOC-06 | P1 | Done | E flashcard review |
| VOC-07 | P1 | Built | `/vocabulary/quiz` |
| VOC-08/09 | P1 | Done | U SM-2 · I reviews scheduled server-side |
| VOC-10 | P1 | **Not built** | No "Kata yang sering keliru" recommendation list |

## Practice (PRAC)
| ID | P | Status | Note |
|---|---|---|---|
| PRAC-01 | P1 | Built | 8 types rendered and validated (`validate-exercise.ts`); E covers multiple choice only |
| PRAC-02 | P1 | Built | Plan from recent errors and weak skills |
| PRAC-03 | P1 | Done | I items carry no answer keys; shared items carry no user data (S-11) |
| PRAC-04/05/06 | P1 | Done | I grading and completion · E score 100% |
| PRAC-07 | P1 | Built | Items answered correctly in the last 3 days are skipped |
| PRAC-08 | P1 | Built | Per-item explanation and rule |

## Speaking and listening (SPK, LIS)
| ID | P | Status | Note |
|---|---|---|---|
| SPK-01..06, LIS-01..03, LIS-05 | P2 | Gated | Phase D. Tables exist, no UI, routes 404 (E gated) |
| LIS-04 | P1 | Built | "Dengarkan seluruh teks yang sudah dikoreksi" |

## Dashboard and gamification (DASH, GAM)
| ID | P | Status | Note |
|---|---|---|---|
| DASH-01 | P0 | Done | E dashboard · I real data only |
| DASH-02..05, DASH-08 | P1 | Built | Level from XP, CEFR distribution, learning time, monthly activity, goals |
| DASH-06 | P0 | Done | I |
| DASH-07, DASH-09 | P2 | Gated | Phase E |
| DASH-10 | P0 | Done | U next step · I |
| GAM-01/02/03 | P0 | Done | U XP, cap 400/day, streak, level · R S-14 users can't forge XP |
| GAM-04..07 | P2 | Gated | Phase E |

## Tutor (TUT)
| ID | P | Status | Note |
|---|---|---|---|
| TUT-01 | P1 | Done | E tutor reply |
| TUT-02/03 | P1 | Done (app) / Blocked (model) | Learner Context only, `used_context_fields` stored. I context has no identity. Real-model grounding needs the golden set |
| TUT-04/05 | P1 | Done | Actions validated against the user's data · I foreign journal IDs dropped · E action link |
| TUT-06 | P1 | **Not built** | Study plans: `study_plans` table only |
| TUT-07 | P1 | Partial | Prompt rule only; not measured against a real model |

## Account and import (ACC, IMP)
| ID | P | Status | Note |
|---|---|---|---|
| ACC-01 | P0 | Done (magic link, test double) / Blocked (Google, real email) | E magic-link flow against a GoTrue test double |
| ACC-02 | P0 | Built | `/help/login`, re-auth flow |
| ACC-03 | P0 | Done | E onboarding, consent |
| ACC-04 | P0 | Built | Profile, preferences, account pages |
| ACC-05 | P0 | Done | I export contains only own data |
| ACC-06 | P0 | Done | I D-01, D-02 · R D-03 |
| IMP-01..05 | P0 | Done (server) / Built (UI) | I idempotent, dates kept, HTML stripped with a parser. The `/import` UI reading a real `EnglishJournalDB` is not E2E-tested |

## Non-functional (NFR)
| ID | Status | Evidence |
|---|---|---|
| NFR-SEC-01 | Done | R S-01..S-08, S-13..S-15 · I user B cases · E HTTP user A vs B, 401 |
| NFR-SEC-02 | Done | No raw-prompt endpoint; strict Zod bodies (I S-10). Old `api/evaluate.js` must be deleted at cutover (DEPLOYMENT §1) |
| NFR-SEC-03 | Done | I S-20 rate limit, budget |
| NFR-SEC-04 | Done | `readJson` size limits, strict schemas |
| NFR-SEC-05 | Done | ESLint bans; U static guard; E S-19; CSP nonce E |
| NFR-SEC-06 | Done | `scripts/scan-bundle.mjs` (names, key patterns and current values); U secret-key reference guard |
| NFR-PRIV-01 | Built / Blocked | Logs carry no content (`lib/log.ts`). Paid-tier Gemini is an owner setup step |
| NFR-PRIV-02 | Done | ACC-05/06. O-10 retention still open |
| NFR-REL-01 | Done | Timeouts, 1 retry, breaker (`ai/client.ts`); I provider errors |
| NFR-REL-02 | Blocked | Backups and restore drill need the real project (DEPLOYMENT §6) |
| NFR-PERF-01 | Not measured | Needs a deployed URL and field data |
| NFR-A11Y-01 | Done (automated part) | E axe WCAG 2.1 A/AA, light and dark, 0 serious/critical. Manual screen-reader pass not done |
| NFR-I18N-01 | Done | UI Indonesian, docs English |
| NFR-COMPAT-01 | Partial | Chrome desktop and a Pixel 7 viewport only. Firefox, Safari, iOS not run |
| NFR-OBS-01 | Partial | Structured JSON logs with route, status and latency, no content. The hashed user ID helper (`userHash`) exists but isn't added to request logs yet. Model and tokens are recorded in `ai_usage`, not in logs |
| NFR-COST-01 | Partial | `ai_usage` recorded per call, budget guard. The owner SQL view for daily cost isn't added |
