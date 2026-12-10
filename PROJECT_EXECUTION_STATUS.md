# Project execution status

> Single status file for the QuetzalQuest transformation. Last updated **2026-12-08**.
> The assistant has **no write access** to `DanielPatar/webTR`: nothing was committed, pushed or deployed. The owner applies the delivered files manually (`docs/DEPLOYMENT.md` §1).

## Verdict: **PARTIALLY COMPLETE**

- **All P0 requirements are built and tested** against local test doubles, except the parts that need real credentials (below).
- It is **not** "complete, awaiting credentials" because five P1 items are still missing or partial, independent of credentials: JRN-07 prompt-of-the-day UI, VOC-05 vocabulary categories UI, VOC-10 vocabulary recommendations, TUT-06 study plans, WEAK-04 verb-form accuracy figure.
- It is **not production-ready**: real Supabase, real Gemini, the AI Quality Gate and model choice, legal texts, and backups are unverified.

## Done
| Area | State |
|---|---|
| Docs | PRD v1.2, UIUX_DESIGN v1.2, DESIGN v1.3 (as built, §20 deviations), AUDIT_REPORT + §7 follow-up, TRACEABILITY, TEST_REPORT, CREDENTIALS, DEPLOYMENT |
| Phase A–C features | Auth (magic link, Google button), onboarding with AI consent, journal with offline-first autosave and conflict handling, AI evaluation, self-correction, hints, learning profile and metrics, vocabulary + SRS + quiz, grammar practice (8 types), grounded tutor, dashboard, progress, settings, export, account deletion, legacy import |
| Security | RLS on every table, owner-role SQL scoped by `user_id` (static guard), strict bodies, same-origin writes, rate limits, global AI budget, nonce CSP, no HTML rendering of AI output, secret scan of the client bundle |
| Tests (all run) | Typecheck ✓ · lint ✓ · 45 unit ✓ · 60 DB/RLS + integration ✓ · 17 E2E in Chrome ✓ (incl. axe a11y light/dark, dead-link crawl, mobile) · build ✓ · bundle secret scan ✓. Details: `docs/TEST_REPORT.md` |
| Deployment readiness | `.env.example`, startup env validation, `/api/health`, security headers, `vercel.json` cron, migrations, cutover and restore-drill steps |

## BLOCKED (needs the owner)
| # | Blocker | What the owner does | Unblocks |
|---|---|---|---|
| B-1 | No Supabase project credentials | Create staging project, set env vars, apply migrations (DEPLOYMENT §2) | Real Auth, real DB, role-membership check, pooler test |
| B-2 | No Gemini API key (paid tier) | Create a key on a billing-enabled project, set `GEMINI_API_KEY` | Real AI calls |
| B-3 | ~~Model choice G-B1~~ **Decided by owner 2026-12-10: `gemini-3.5-flash-lite` for both `GEMINI_MODEL_EVAL` and `GEMINI_MODEL_LITE`** (free tier, thinking level low). Benchmark golden.v1: 40/40 valid, 100% errors fixed, 0% false alarms, 3/4 meaning mismatches caught, p50 1.6 s. Flash models: 20 req/day free and 12–60 s latency | Owner checks Indonesian explanation quality in the app; re-run `npm run benchmark` when changing model, prompt or tier | AI Quality Gate (first pass done) |
| B-4 | Google OAuth client | Google Cloud credentials → Supabase provider | ACC-01 Google sign-in |
| B-5 | Custom SMTP | Supabase SMTP settings | Reliable magic-link delivery |
| B-6 | Legal texts O-15 | Approve or replace the draft `/privacy` and `/terms` (marked as drafts in the UI) | Public launch |
| B-7 | Retention of inactive accounts O-10 | Decide a period (or none) | NFR-PRIV-02 |
| B-8 | Backups / restore drill | Pick the plan, run DEPLOYMENT §6 | NFR-REL-02 |

## Not built yet (no credentials needed)
| ID | Gap | Next step |
|---|---|---|
| JRN-07 | Prompt of the day + shuffle UI; only 10 seeded prompts (PRD asks ≥ 60) | Add prompts (content needs owner review) and a picker on `/journal/new` |
| VOC-05 | Vocabulary categories UI (`tags` column exists) | Tag editor on `/vocabulary` |
| VOC-10 | "Kata yang sering keliru" recommendations | Query `error_records` (word_choice, 30 days) on `/vocabulary` |
| TUT-06 | Study plans (`study_plans` table only) | Plan generation + dashboard card |
| WEAK-04 | Separate verb-form accuracy figure | Add to `/progress` with the n ≥ 10 gate |
| Minor | `spellcheck_en` preference not applied; hashed user ID not in request logs; owner cost SQL view (NFR-COST-01) | Small follow-ups |
| Phase D/E | Speaking/listening, achievements, calendar, missions | Gated by plan: hidden, routes 404, tables ready |

## Applied defaults, pending confirmation
These are reversible choices the implementation needed. None is treated as approved.
- Rate limits per bucket (`src/lib/server/limits.ts`) and `AI_DAILY_BUDGET_USD` example value 5.
- XP table with a daily cap of 400; level = max n with 50·n·(n+1) ≤ XP.
- Metric gates: accuracy n ≥ 20, tense/skill n ≥ 10; recurring = ≥ 3 errors from ≥ 2 sources in 30 days.
- Skill taxonomy (55 skills) is a draft (G-B5).
- Self-correction: 3 attempts, then the correction is shown.
- Deviations D-1..D-7 in DESIGN §20 (tutor not streamed, metrics in SQL, fixed minute windows, whitespace word count, naturalness not counted as an error).
- Account deletion reconciled by a daily cron at 03:17 UTC.

## Owner checklist before go-live
1. Apply the files and do the cutover (delete old root files, including `api/`).
2. Clear B-1 … B-8.
3. Run `DEPLOYMENT.md` §4 and §5 on staging, then production.
4. Decide whether the five P1 gaps must ship before launch.
