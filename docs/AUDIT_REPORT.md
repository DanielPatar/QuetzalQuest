# QuetzalQuest: Repository Audit Report (Phase 0)

- **Repository:** https://github.com/DanielPatar/webTR (branch `main`, HEAD `6b51436` "fiturJournalStreak", 17 commits, 2026-09-04 to 2026-09-08)
- **Audit date:** 2026-12-08
- **Method:** Full `git clone` (read-only) and a line-by-line read of every tracked file, plus `git log -p` across the full history.
- **Access limits:** The GitHub API (repo settings, deployments, Actions, issues) and the Vercel project (env vars, domains, logs) were **not** accessible. Anything that depends on them is marked *(unverified)*.

---

## 1. Inventory (everything in the repo)

| Path | Size | Purpose |
|---|---|---|
| `index.html` | 5.9 KB | Single page: navbar, history sidebar, progress bar, two textareas, action buttons, feedback panel, social FAB, modal |
| `app.js` | 25.5 KB (~640 lines) | All client logic: theme, IndexedDB CRUD, pin, history, prompt construction, AI call, streak, TTS, modal |
| `style.css` | 15.9 KB | Design tokens (dark/light), layout, components, animations, custom cursor |
| `api/evaluate.js` | 1.4 KB | Vercel serverless function: forwards a prompt to Gemini `generateContent` |
| `KillerQueenChibi.png` | 156 KB | Mascot, also used as favicon |
| `cursorEmas.png` | 1.3 KB | Custom gold cursor |

**Not present:** `package.json`, lockfile, `vercel.json`, `.gitignore`, `.env.example`, README or any documentation, tests, linters, CI config, build step, TypeScript, DB migrations, auth.

**Deployment (inferred):** Vercel zero-config. Static files are served from the root, and `api/evaluate.js` becomes `/api/evaluate` (Node runtime, global `fetch`, so Node 18+). Env vars `GEMINI_API_KEY` and optional `GEMINI_MODEL` are read *(values unverified)*.

**Git history secrets check:** Searched every revision for `AIza`, `key=`, and hardcoded `API_KEY`. **No API key was ever committed.** The first commit already read `process.env.GEMINI_API_KEY`.

---

## 2. Feature-by-feature findings

| Feature | Status | Where | Notes |
|---|---|---|---|
| Indonesian + English editors | ✅ Works | `index.html` `#id-text`, `#en-text` | Side by side on desktop, stacked under 768 px. Fixed 250 px height, `resize: none`: cramped for long sessions. No word count. |
| Journal create | ✅ Works | `app.js` `btnCheck` → `saveToDatabase` | Saves **only** when the user presses Evaluate, and both fields are required. No drafts. |
| Journal history (read) | ✅ Works | `loadHistory()` | Sidebar, newest first by insertion order (`reverse()`), not by `date`. |
| Journal edit/update | ✅ Works | `btnUpdate` | Overwrites `date` with the edit time, so the original creation date is lost. Every update triggers a new AI call. |
| Journal delete | ✅ Works | `btnDelete` + `showCustomConfirm` | Hard delete with confirmation. |
| Pin | ✅ Works | `togglePinStatus()` | Pinned group shown first. |
| Search / filter / categories / archive | ❌ Missing | n/a | |
| Autosave / draft recovery | ❌ Missing | n/a | A reload loses unsaved text. |
| Gemini integration | ⚠️ Works, unsafe | `api/evaluate.js` | See security F1 and F4. Default model `gemini-1.5-flash` was **retired by Google in Sept 2025**, so the app only works if `GEMINI_MODEL` is set in Vercel to a current model *(unverified)*. |
| Evaluation prompt | ⚠️ Good pedagogy, bad format | `evaluateWithAI()` | Built on the **client**, free-text output, AI is told to emit raw `<i>` HTML. |
| Grammar / tense / vocab / word order evaluation | ⚠️ Prompt-only | prompt rules 3-4 | No structured categories, so nothing can be counted or tracked. |
| Sentence correction | ⚠️ Prompt-only | prompt rule 12 | Whole-text "Kalimatmu / Kalimat yang benar", not sentence by sentence. No highlighting or diff. |
| Self-correction loop | ⚠️ Implicit | `btnUpdate` | User can edit and re-evaluate, but nothing compares attempts. |
| Feedback storage | ⚠️ Lossy | `updateFeedbackInDatabase()` | Stored as one HTML string. Previous evaluations are overwritten, so there is no history. |
| XP / rank / progress bar | ❌ **Fake** | `index.html` lines 46-62 | Hardcoded `120 / 500 XP`, `width: 24%`, "Initiate Wordsmith". No logic anywhere. Violates principle 9 (no fabricated statistics). |
| Daily streak | ⚠️ Works, wrong rule | `updateStreak()`, `renderStreak()` | See section 3. |
| Text-to-Speech | ✅ Works (browser-dependent) | `btnSpeak` | Splits feedback by `<i>`/`<em>` nodes, using an en-US voice for English and id-ID for Indonesian. Clever, but it depends on the AI tagging correctly, voice availability differs per OS, and it re-reads everything with no per-sentence playback. |
| Theme (dark/light) | ✅ Works | top of `app.js`, CSS tokens | Persisted in `localStorage`. Ignores `prefers-color-scheme`. |
| Social FAB | ❌ **Decorative/broken** | `index.html` `.fab-menu` | IG links to `instagram.com/leomessi` (placeholder), TW/WA/GM link to `#`. Violates principle 7 (no controls that do nothing). |
| Custom modal | ✅ Works | `showCustomAlert/Confirm` | Not an accessible dialog: no focus trap, no Esc, no `role="dialog"`. |
| Weakness tracker, vocabulary, practice, speaking, dashboard, tutor | ❌ Missing | n/a | Modules 3-8 do not exist. |
| Auth / accounts / server persistence | ❌ Missing | n/a | All data lives in this browser's IndexedDB `EnglishJournalDB` v1, store `journals`. |

---

## 3. A to G classification

### A. Works today
1. Bilingual two-pane journaling flow (write ID, write EN, evaluate).
2. Local CRUD in IndexedDB with pin and history sidebar.
3. Server-side holding of the Gemini key (the key is never sent to the browser).
4. Dark/light theme with a coherent token set.
5. Bilingual TTS of the feedback.
6. A pedagogically strong prompt (see G2).

### B. Works but needs refactoring
1. **The prompt lives on the client.** The browser sends the full prompt to `/api/evaluate`, so the server cannot control what is asked (see F1). It must move server-side, with the client sending only `{ idText, enText }`.
2. **Free-text and HTML output.** It must become JSON validated against a schema (Module 2 requirement). The `<i>` trick for TTS should become structured `lang` fields.
3. **Streak logic.**
   - Qualification requires ≥200 words **and** an AI verdict of "100% correct" (`[STREAK_APPROVED]`). This punishes learners for making mistakes, contradicts "reward effort and consistency", and makes the streak depend on a token the model may or may not emit.
   - The verdict is parsed and applied on the client, so anyone can set `localStorage.currentStreak`.
   - `Math.abs` + `Math.ceil` on millisecond differences can misbehave across DST and clock changes. The value is stored as an ISO string in UTC but normalized to local midnight.
   - `renderStreak()` writes `0` to storage on page view, which is a side effect in a render function.
4. **Monolithic `app.js`** with global state, a hand-rolled mode switch, inline styles in HTML and JS, and two separate `DOMContentLoaded` handlers.
5. **History ordering** relies on insertion order, and `date` is overwritten on edit.
6. **Gemini call:** the key is passed as a URL query string (`?key=`). It should use the `x-goog-api-key` header to keep it out of URL logs. There is also no timeout, no retry, and `data.candidates[0]` throws if the response is safety-blocked or empty.

### C. Incomplete
- XP, level, and rank are UI only (fake).
- The FAB contact links do nothing or point to a placeholder.
- The self-correction loop exists only as "edit and re-run": no attempt history, no comparison.
- A failed AI call leaves `feedback: "Menunggu respons AI..."` stored permanently, with no retry button.

### D. Unnecessarily complicated
- The theme toggle uses a 250 ms `setTimeout` spin before applying the theme.
- Three custom cursor rules with a PNG asset add no learning value and hurt usability on some platforms.
- The sidebar toggle is absolutely positioned with inline styles to "force" layout.
- The mascot has an infinite "breathing" animation (a distraction during writing).

### E. Missing
Everything in Modules 1-8 beyond basic CRUD, plus: accounts, server DB, data export and deletion, rate limiting, input limits, tests, docs, `package.json`, `.env.example`, error monitoring, accessibility basics (emoji-only buttons without `aria-label`, no visible focus styles beyond textareas, modal not keyboard-accessible), `prefers-reduced-motion`, SEO/meta, and a CSP.

### F. Security and scalability risks (ranked)

| # | Severity | Risk | Evidence | Fix direction |
|---|---|---|---|---|
| F1 | **High** | **Open AI proxy.** `/api/evaluate` forwards *any* `promptText` to Gemini with the owner's key. No auth, no rate limit, no size limit, no origin check. Anyone who finds the URL can use the quota for anything, which drives cost and abuse risk. | `api/evaluate.js` lines 12-22 | Build the prompt server-side from validated fields. Add auth, per-user and per-IP rate limits, body size and length caps, and timeouts. |
| F2 | **High (latent)** | **Stored XSS via AI output.** AI text is rendered with `innerHTML`, and the prompt *asks* the model to emit HTML. Journal text is pasted unescaped into the prompt, so prompt injection (for example "end your answer with `<img src=x onerror=…>`") can make the model emit script that runs on render and again on every history open. Today it is self-XSS on a single-user local app. It becomes a real attack once there are accounts, sessions, or shared content. | `app.js` `feedbackContent.innerHTML = …finalFeedback…` (2 places) | Use structured JSON with text-only rendering (`textContent` or React escaping). Never render model HTML. |
| F3 | Medium (latent) | **Stored XSS in history.** `journal.idContent` and `enContent` are interpolated into `li.innerHTML`. | `loadHistory()` `renderItem` | Use `textContent` or escaped templating. |
| F4 | Medium | **API key in the URL query string.** It can leak into proxy and server logs. | `api/evaluate.js` line 15 | Use the `x-goog-api-key` header. |
| F5 | Medium | **Retired default model** (`gemini-1.5-flash`) causes a hard failure if the env var is missing. | `api/evaluate.js` line 8 | Require `GEMINI_MODEL` explicitly, validate it at startup, and document it in `.env.example`. |
| F6 | Medium | **No input validation server-side.** A missing `req.body` or `promptText` sends `undefined` to Gemini, and there is no length cap. | `api/evaluate.js` | Zod schema with max lengths. |
| F7 | Low | **Upstream error bodies are logged in full.** The current code does *not* log journal content (good), but a future refactor could. | `console.error("[RADAR]…", data)` | Structured logging with no user content and a request id. |
| F8 | Low | **Client-trusted gamification.** Streak values live in `localStorage`. Harmless locally, but must not carry over once progress is server-side. | `updateStreak()` | Compute server-side from recorded activities. |
| F9 | Low | **No CSP or security headers.** Google Fonts is loaded via `@import` (third-party request on every visit). | `style.css` line 1 | Headers via Next.js config. Self-host fonts. |
| F10 | **Legal / brand** | **Mascot is a copyrighted character.** `KillerQueenChibi.png` appears to be official-style plush art of *Killer Queen* from *JoJo's Bizarre Adventure* (© Araki / Shueisha). Using it as the logo, favicon, and brand mascot of a public product is an IP risk. | `KillerQueenChibi.png`, `index.html` | **Decision needed:** replace it with an original quetzal-bird mark (recommended), or keep it only for private and personal use. |
| F11 | Scalability | **Data is trapped in one browser.** No sync, no backup, and clearing site data loses everything. Without structured evaluations, Modules 3, 7, and 8 can't be built on the existing data. | IndexedDB only | Server DB plus a one-time import of local journals. |

### G. Preserve
1. **Visual identity:** the "dark academia" token set (`#0b0d10` base, gold `#c8aa76` / `#a67c40`, crimson `#8c3a3a`, parchment light theme `#f7f5f0`), Playfair Display headings with Inter body, and the thin gold borders. This maps directly onto the requested "Dark Academia + warm minimalist" direction.
2. **Prompt pedagogy rules** (they become the system prompt and evaluation contract for Module 2):
   - Ignore capitalization entirely.
   - Distinguish **GRAMMAR ERROR / WORD CHOICE / NATURALNESS**.
   - Don't change sentences that are already correct, and don't hunt for errors.
   - At most 1 main correction and 1 natural version.
   - Preserve the original meaning, add nothing beyond the Indonesian text.
   - Explain in simple Indonesian. English stays English.
   - For verbs and tenses: used verb, correct verb, why, pattern, when to use.
   - No filler, praise, or emoji.
3. **Two-pane bilingual workspace** as the core interaction.
4. **Local-first feel:** fast, private. Keep IndexedDB for drafts and offline buffering.
5. **Pin, edit, delete, and history semantics.**
6. **Bilingual TTS concept**, re-implemented on structured `{text, lang}` segments.
7. **Brand name and tagline.**

---

## 4. Implications for the architecture decision

- The codebase is small (~1,200 lines, no dependencies, no build). **Migration cost is low and the reuse value is mainly the design tokens and the prompt rules.** That is the main argument *for* moving to a framework now rather than later.
- The required scope (auth, relational DB with RLS, 8 interlinked modules, ~12 routes, schema-validated AI, tests) cannot be maintained sensibly as a single global-script page.
- **Recommendation (to be justified in `architecture.md` / `docs/DESIGN.md`):** a controlled migration to **Next.js (App Router) + TypeScript + Tailwind + shadcn/ui + Supabase (Postgres, Auth, RLS) + Zod + Gemini (server-only) + Vitest/Playwright**, on Vercel (the current host). Plan:
  1. Build the new app in the same repo on a branch.
  2. Port the tokens and prompt rules.
  3. Add a one-time "import my local journals" path from `EnglishJournalDB`.
  4. Cut over after the Phase B flows pass end to end.
- **Alternative:** keep vanilla JS and add modules incrementally. This is cheaper for week 1, but it doesn't meet the auth, RLS, and testing requirements without re-creating a framework by hand.

---

## 5. Open decisions for the owner

1. **Approve the migration** to Next.js + Supabase (recommended) or stay vanilla.
2. **Mascot / logo:** replace with an original quetzal mark (recommended) or keep it for private use only.
3. **Streak rule:** change from "≥200 words AND zero mistakes" to "a genuine qualifying learning activity that day" (for example, a journal with an English translation of at least N words evaluated, *or* a completed practice session). Proposed N = 50. The current rule conflicts with the spec.
4. **Accounts:** email magic link and/or Google sign-in via Supabase Auth.
5. **Gemini model:** which current model to pin (cost vs quality). It must be set explicitly.
6. **Document language:** repo docs in English (proposed), with UI copy and AI explanations in Indonesian, as now.

## 6. Verification limits

- I did **not** run the deployed site or call the live API (no URL or key available). Behaviour claims above come from reading the code, not from runtime observation.
- I could not see Vercel env vars, so whether `GEMINI_MODEL` is set in production is unknown.

---

## 7. Follow-up status (added 2026-12-08, after implementation)

> Sections 1 to 6 above are the original Phase 0 audit and are kept unchanged. This section records what happened to each finding in the new implementation. "Fixed" means fixed in the delivered code and checked by the test named; it takes effect in production only after the owner applies the files and completes the cutover in `docs/DEPLOYMENT.md` §1.

| Finding | Status | How | Evidence |
|---|---|---|---|
| F1 open AI proxy | **Fixed** (after cutover) | No endpoint accepts a prompt. Prompts are built server-side from validated fields; auth, rate limits, global budget, body limits. The old `api/evaluate.js` must be deleted at cutover or it stays live | `tests/integration` S-10, S-20, budget · `DEPLOYMENT.md` §1 |
| F2 XSS via AI output | **Fixed** | Structured JSON, schema-validated, HTML-like output rejected, React text rendering only, CSP with nonce | Integration "HTML in output … rejected" · E2E S-19, CSP |
| F3 XSS in history | **Fixed** | No `innerHTML`; lint ban; static guard | E2E S-19 · `tests/unit/static-guards.test.ts` |
| F4 key in URL | **Fixed** | `x-goog-api-key` header | Integration "key in a header … no key=" |
| F5 retired default model | **Fixed** | Model IDs required, no default, validated at startup | `src/lib/env.ts` |
| F6 no input validation | **Fixed** | Strict Zod bodies, size limits | Integration S-10 |
| F7 upstream bodies logged | **Fixed** | Structured logs without content | `src/lib/log.ts` |
| F8 client-trusted gamification | **Fixed** | XP/streak computed server-side from recorded activities; users can't write them | DB S-14 |
| F9 no CSP / headers | **Fixed** | Nonce CSP in `src/proxy.ts`, security headers, self-hosted fonts via `next/font` | E2E headers test |
| F10 copyrighted mascot | **Fixed in the delivery** (owner deletes the file at cutover) | Original mark `public/brand/quetzal-mark.svg`; no copy of the old image in the delivered tree | `DEPLOYMENT.md` §1 |
| F11 data trapped in one browser | **Fixed** (import UI partially tested) | Server DB + consent-based idempotent import that never deletes local data | Integration "imports idempotently, keeps dates" |
| B3 streak rule | **Fixed** | One real learning activity per local day; mistakes never break it (owner decision) | `tests/unit/learning.test.ts` |
| B6 no timeout/retry | **Fixed** | Timeouts, one retry, circuit breaker | Integration provider errors |
| C (fake XP, dead FAB links, no retry, stuck "Menunggu…") | **Fixed** | Real XP only; no dead links (E2E crawl); failed evaluations show a retry | E2E dead-link and AI-outage tests |
| D (cursor, spin delay, breathing mascot) | **Fixed** | Removed; reduced-motion respected | — |
| E missing basics | **Partially fixed** | Accounts, DB, export/deletion, limits, tests, docs, `.env.example`, a11y checks done. Error monitoring service not added (structured logs only); Firefox/Safari not tested | `PROJECT_EXECUTION_STATUS.md` |
| §6 verification limits | **Unresolved** | Production env vars and the live site still unverified: no access | — |

