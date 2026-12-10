# Test report

> Version 1.0 · run on 2026-12-08 in the assistant's Linux container (Node 22.23, Google Chrome stable, embedded PostgreSQL 17). **No real credentials were used.** Supabase Auth and Gemini were replaced by test doubles that are clearly marked in the code (`tests/support/fake-gemini.ts`, `tests/e2e/support/stack.ts`). These doubles test *our* code paths; they do not prove anything about the real services.

## Results

| Suite | Command | Result | What it covers |
|---|---|---|---|
| Typecheck | `npm run typecheck` | **PASS** (0 errors) | Whole project incl. tests |
| Lint | `npm run lint` | **PASS** (0 errors, 0 warnings) | ESLint Next config + bans on `dangerouslySetInnerHTML`/`innerHTML` |
| Unit | `npx vitest run --project unit` | **PASS 45/45** | Text segmentation and word count, XP/level/streak, SM-2, next step, metric gates, static security guards (client/server boundary, secret-key references, owner-role SQL scoped by `user_id`, `.env.example` completeness) |
| DB / RLS | `npx vitest run --project db` (`tests/db`) | **PASS 20/20** | S-01..S-08, S-13..S-15, D-03, D-04, single pending evaluation, shared exercises carry no personal data. Real migrations on Postgres 17 with a Supabase shim |
| Integration | same project (`tests/integration`) | **PASS 40/40** | Services against the real schema + fake Gemini over the SDK fetch seam + fake Auth admin HTTP server: autosave CAS, evaluation lifecycle (idempotency, single flight, lease timeout, late results, invalid output, AI translation rejected, HTML rejected, budget, rate limit, consent), self-correction, hints, vocabulary, practice, tutor grounding, dashboard/progress metrics, import/export, account deletion |
| Build | `npm run build` | **PASS** | All routes dynamic; proxy (Next 16) active |
| Bundle secret scan | `npm run scan-bundle` | **PASS** (45 files, 4 test secret values checked) | S-16 / NFR-SEC-06 |
| E2E | `npm run test:e2e` | **PASS 18/18** (2.4 min, re-run 2026-12-09) | Chrome against `next start` + GoTrue/Gemini test doubles + embedded Postgres (list below) |
| Accessibility | inside E2E (`@axe-core/playwright`) | **PASS**: 0 serious/critical violations | WCAG 2.1 A/AA rules on 5 public pages and 13 app pages, light and dark |
| Responsive | inside E2E (Pixel 7 viewport) | **PASS** | No horizontal overflow on 8 pages, bottom navigation works |

Total automated tests: **123** (45 unit + 60 DB/integration + 18 E2E). All were run; none were skipped or weakened to pass.

### E2E list
1. Public pages: no serious/critical axe violations.
2. App pages light/dark: no serious/critical axe violations, and no dead internal links (every `<a href>` found returns < 400).
3. Phase D/E routes return 404 and have no nav entries (no placeholder pages).
4. Magic link → onboarding → journal autosave → evaluation → self-correction → dashboard.
5. Autosave offline, then sync when back online.
6. AI outage: honest error, no fabricated evaluation, retry works.
7. Without AI consent, AI features are blocked and explained.
8. Vocabulary: save from evaluation, manual add, flashcard review.
9. Practice: generated session, 5 answers, completion with a real score.
10. Tutor: grounded reply with a validated action link.
11. User B can't read, delete or evaluate user A's journal over HTTP (404), and A's page shows nothing to B.
12. Anonymous API → 401; app pages redirect to login.
13. Cross-site write (foreign `Origin`) → 403.
14. Stored `<img onerror>` in journal text is shown as text and never runs.
15. Security headers and a different CSP nonce per request.
16. Health endpoint leaks no configuration.
17. Mobile layout.
18. Sign-in with the one-time email code (added 2026-12-09: school mailbox scanners consumed magic links, `otp_expired`).

## Defects found by the tests and fixed in this delivery
| # | Found by | Defect | Fix |
|---|---|---|---|
| T-1 | Integration | A failed tutor AI call rolled back the learner's message and the `ai_usage` row (throw inside the transaction) | Commit usage + message first, then return the error (`server/tutor.ts`); same pattern fixed in `server/hints.ts` |
| T-2 | E2E (dead-link crawl) | `/progress` returned 500: `month` used as a bare column alias is a Postgres syntax error | `as month` (`server/insights.ts`) + new integration test that runs every progress query |
| T-4 | Owner's benchmark preflight on real Gemini (2026-12-10) | HTTP 400 "schema produces a constraint that has too many states": the provider schema carried every length/count limit | Provider gets the shape only; limits stay enforced by Zod + post-validation (`ai/client.ts`, `tests/unit/provider-schema.test.ts`) |
| T-3 | Dependency review | `pg` was a dev dependency although the server needs it at runtime; two unused packages (`radix-ui`, `recharts`) | Moved / removed |

## Not run (BLOCKED or out of reach)
| Item | Reason |
|---|---|
| Real Supabase project (migrations on Supabase, Auth emails, Google OAuth, `postgres` → `authenticated` role membership, pooler behaviour) | No credentials. Steps in `DEPLOYMENT.md` §2 and §5 |
| Real Gemini calls and the AI Quality Gate golden set (DESIGN §7.8) | No API key. Model choice (G-B1) depends on it |
| Firefox, Safari, iOS | Only Chrome is installed here |
| Manual screen-reader pass, performance (NFR-PERF-01) | Needs a person and a deployed URL |
| Legacy import UI against a real `EnglishJournalDB` in a browser | Server side is integration-tested; the browser reader is not E2E-tested |

## How to reproduce
```bash
npm ci
npm run typecheck && npm run lint
npx vitest run            # unit + db (downloads nothing; embedded Postgres ships with the dev dependency)
npm run test:e2e          # builds with test-double URLs, starts the stack, runs Playwright (channel "chrome")
npm run build && npm run scan-bundle
```
