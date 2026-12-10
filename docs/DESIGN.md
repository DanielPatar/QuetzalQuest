# Design Document: QuetzalQuest

> Technical architecture design review for QuetzalQuest. Produced with the `design-document` skill by reverse-engineering the existing code (commit `6b51436` of `DanielPatar/webTR`, see [`AUDIT_REPORT.md`](AUDIT_REPORT.md)) and combining it with the owner-approved decisions of 2026-12-08.
>
> **Companions:** [`../PRD.md`](../PRD.md) defines *what* (requirement IDs such as `EVAL-05`). [`../UIUX_DESIGN.md`](../UIUX_DESIGN.md) defines *how users interact*. This document defines *how the system implements it*. It also fulfils the "architecture.md" scope of the original directive (existing assessment, proposed architecture, technology choices, frontend, backend, database, auth, API, AI, learning engine, data flow, security, deployment, testing, migration).
>
> **Status:** **v1.3 (2026-12-08), as built.** The Product Director's master execution directive authorised implementation; this version records the implemented system and its deviations (§20). Reversible v1.1 decisions were applied with their recommended defaults and are listed as *applied default, pending confirmation* in `PROJECT_EXECUTION_STATUS.md`. Items marked `⚠️` need owner input or verification. Decisions are tracked by gate in §15 (none is approved until the Product Director says so). Vendor claims are tracked in §16.
>
> **Evidence tags:** `[CODE]` = proven by the existing repository (file:line). `[DECIDED]` = owner decision 2026-12-08. `(V-xx)` = vendor claim, with its verification status (VERIFIED / PARTIAL / UNVERIFIED / TO TEST) in the register in §16. `[PROPOSED]` = this design's proposal, not yet built. Nothing below is described as built unless tagged `[CODE]`.

## 0. Revision Log

| Version | Date | Changes |
|---|---|---|
| v1.0 | 2026-12-08 | First complete draft (Phase 1) |
| v1.3 | 2026-12-08 | As-built revision. Fixed S-15 (RLS enabled, not forced) and §8.1 (stats from the first *successful* evaluation, `counts_for_stats`). Added §20 implementation deviations (tutor not streamed, metrics in TypeScript SQL not views, fixed minute windows, whitespace word count, naturalness excluded from error_records) and the as-built test inventory |
| v1.2 | 2026-12-08 | Implementation baseline. **Data-access change (§6.3.1):** the server talks to Postgres directly through the Supabase pooler, runs each user request inside a transaction as the `authenticated` role with the user's ID in the JWT-claims setting (so RLS applies to every user-context query), and doesn't use PostgREST/Data API for app data (grants for `anon`/`authenticated` via the API are unnecessary, and the browser can't query tables). Multi-row system writes are plain server-side transactions instead of `SECURITY DEFINER` functions (§6.3.6). AI calls use the Gemini **Interactions API** with `store:false` and JSON `response_format`, verified against SDK `@google/genai` 3.8.0 (V-G5, V-G9, V-G11). Added §7.10 (evaluation concurrency and late results) and §9.8 (observability, restore drill). Test environment: embedded Postgres 17 + test doubles for Supabase Auth and Gemini (§11) |
| v1.1 | 2026-12-08 | Final technical revision requested by the Product Director. Architecture, stack, data model, and learning principles are unchanged. Changes:<ul><li>§6.3 database security, RLS, cross-user FKs, `SECURITY DEFINER` rules, 20 security test scenarios</li><li>§6.3.5 `exercises_public` removed, answer key split (needs approval G-A4)</li><li>§9.7 account deletion state machine, partial-failure matrix, retry and verification</li><li>§7.8 AI Quality Gate with two layers, metrics, thresholds, approval process</li><li>§5.6 autosave, offline sync, cross-tab and cross-device conflicts, sync failures</li><li>§15 decisions by gate</li><li>§16 vendor verification register, plus re-verified Supabase and Vercel facts</li><li>§17 PRD consistency audit</li><li>§18 unresolved risks</li><li>§19 Phase A readiness checklist</li><li>Small fixes: archive column, first-successful-evaluation stats, local-midnight limits, vocabulary writer, Phase A scope</li></ul> |

---

## 1. Product Overview & Objectives

- **What it is:** a web app where Indonesian speakers write a journal entry in Indonesian, translate it into English themselves, and receive schema-validated AI feedback explained in Indonesian. Recorded mistakes then drive a weakness tracker, vocabulary SRS, grammar practice, speaking/listening practice, and a grounded AI tutor (PRD §1).
- **Who for:** Indonesian learners at CEFR A2-B2, aged 16+ (PRD §4, O-2).
- **Technical objectives:**
  1. **Security first:**
     - Close the open AI proxy and the XSS paths found in the audit (F1-F3).
     - Isolate users with auth and Postgres RLS.
     - Never expose credentials to the client.
  2. **Structured AI:** every AI output is JSON validated against a versioned schema before it is stored or shown.
  3. **One learning data model:** every learning event lands in `learning_activities` and `error_records`, so XP, streak, analytics, and tutor grounding all read the same truth (PRD §11).
  4. **Honest metrics:** every number is computed from recorded rows with explicit sample-size gates.
  5. **Preserve and migrate:**
     - Keep the working features (bilingual editor, CRUD, pin, history, theme, bilingual TTS) and the existing pedagogy.
     - Import legacy IndexedDB journals idempotently.
  6. **Operable by one developer:** managed services (Vercel, Supabase), few moving parts, everything tested in CI.
- **PRD:** [`../PRD.md`](../PRD.md).

---

## 2. Business Workflow

**Intent:** turn each journal into a personal lesson. The learner's own mistakes (not a generic syllabus) decide what they practise next, and effort (not perfection) keeps the habit alive.

```mermaid
flowchart TD
    subgraph learner["Learner"]
      l1(["Start: write Indonesian journal"])
      l2["Write own English translation"]
      l3["Read sentence feedback"]
      l4["Attempt self-correction"]
      l5["Save suggested words"]
      l6["Do targeted practice / review / speaking"]
      lEnd(["Sees honest progress and next step"])
    end
    subgraph app["QuetzalQuest platform"]
      a1["Autosave draft"]
      a2{"Both texts valid and within limits?"}
      a3["Request evaluation"]
      a4["Validate JSON and store evaluation"]
      a5["Record errors and activity"]
      a6["Check self-correction"]
      a7["Enrich and schedule vocabulary"]
      a8["Detect recurring weaknesses"]
      a9["Generate adaptive exercises"]
      a10["Update XP, streak, analytics"]
      a11["Recommend next activity"]
    end
    subgraph ai["AI provider - Gemini"]
      g1["Evaluate translation vs intended meaning"]
      g2["Check corrected sentence"]
      g3["Enrich word / generate items"]
    end

    l1 --> a1 --> l2 --> a2
    a2 -->|no| l2
    a2 -->|yes| a3 --> g1 --> a4 --> a5 --> l3
    l3 --> l4 --> a6 --> g2 --> a6
    a6 --> a5
    l3 --> l5 --> a7 --> g3
    a5 --> a8 --> a9 --> g3
    a9 --> l6 --> a5
    a5 --> a10 --> a11 --> lEnd
    lEnd -.->|next day| l1
```

There is a single human role (the learner). **Owner/operator** actions (deploys, budget configuration, reading aggregate cost) happen outside the app (§12). An in-app admin role is **not** part of this build. ⚠️ Confirm that no admin UI is wanted (decision G-A8).

---

## 3. Architecture Diagrams

### A. Component / Deployment Diagram

**Component view** `[PROPOSED]`

```mermaid
flowchart LR
    user(["Learner browser"])
    subgraph next["Next.js app on Vercel"]
      ui["React UI - Server and Client Components"]
      sa["Server Actions - user-owned CRUD"]
      rh["Route Handlers /api/* - AI and system writes"]
      svc["Domain services - evaluation, learning engine, SRS, XP, import"]
      aic["AI client - prompt builder, schema validation, retry, usage metering"]
      proxy["proxy.ts - session refresh, auth redirect, security headers"]
    end
    subgraph supa["Supabase project"]
      auth["Supabase Auth - magic link, Google"]
      pg[("Postgres - RLS on every user table")]
    end
    gem["Google Gemini API"]
    idb[("Browser IndexedDB - drafts, legacy EnglishJournalDB")]
    tts["Browser Web Speech - TTS and STT"]

    user -->|HTTPS| proxy --> ui
    ui --> sa
    ui -->|fetch JSON| rh
    sa -->|user-scoped client, RLS| pg
    rh --> svc
    svc -->|user-scoped reads| pg
    svc -->|server-only system writes| pg
    svc --> aic -->|HTTPS + API key header| gem
    ui -->|auth flows| auth
    auth --- pg
    ui <-->|drafts, legacy import read| idb
    ui <--> tts
```

**Deployment & access boundary** `[PROPOSED]`

QuetzalQuest is a **public consumer web app**, not a company-internal tool. The skill template's company-network zones and login methods (Apps Gateway SSO, Company Google OAuth) don't apply. Every surface is on the public internet, protected by Supabase Auth sessions, RLS, and server-side checks. The owner decided on magic link plus Google sign-in `[DECIDED]`.

```mermaid
flowchart TB
    learner["Learner - role: authenticated user - from any network"]
    visitor["Visitor - role: anonymous - from any network"]
    owner["Owner/operator - from any network - Vercel and Supabase dashboards with MFA"]
    subgraph public["Public internet - publicly accessible"]
      subgraph vercel["Vercel - region near Indonesia, sin1 proposed"]
        pages["Public pages: landing, login, privacy, terms"]
        app["App pages and /api/* - session required"]
      end
      subgraph supabase["Supabase - region ap-southeast-1 Singapore proposed"]
        authsvc["Auth endpoints - rate-limited by Supabase"]
        db[("Postgres - reachable only via Supabase API with keys, RLS enforced")]
      end
      gemini["Gemini API - called only server-side"]
    end
    visitor -->|"no login"| pages
    learner -->|"Supabase session cookie - magic link or Google OAuth"| app
    learner -->|"sign-in flows"| authsvc
    app -->|"pooled Postgres connection, server-only - user context as authenticated role with RLS, system context explicit owner checks"| db
    app -->|"secret key, server-only, auth admin delete only"| authsvc
    app -->|"API key header, server-only"| gemini
    owner -->|"dashboard login with MFA"| vercel
    owner -->|"dashboard login with MFA"| supabase
```

- ⚠️ Regions: Vercel `sin1` and Supabase `ap-southeast-1` are proposed for latency to Indonesia. The owner should confirm (decision G-A2; region IDs unverified, V-S12, V-V2).
- The browser never talks to Gemini, and never holds the Supabase secret key or the Gemini key.

### B. Sequence Diagrams & System Boundaries

Convention: `box` = system boundary. Colored `rect` = **gamification-ledger writes** (XP, streak, activity). This product has no financial assets, so these are the integrity-sensitive writes highlighted instead (§13). No role differences exist beyond "authenticated learner vs anonymous". Anonymous requests to app routes are redirected or get 401, shown once in B1.

**B1. Sign-in and onboarding** (ACC-01..03)

```mermaid
sequenceDiagram
    box rgb(210,230,255) QuetzalQuest
      actor U as Learner
      participant W as Next.js app
      participant A as Supabase Auth
      participant DB as Postgres
    end
    box rgb(255,245,205) External
      participant G as Google OAuth
    end
    U->>W: GET /dashboard without session
    W-->>U: 302 to /login
    alt magic link
      U->>A: signInWithOtp(email)
      A-->>U: email with one-time link
      U->>W: GET /auth/callback?code=...
    else Google
      U->>A: signInWithOAuth(google)
      A->>G: OAuth authorization
      G-->>A: identity
      A-->>U: redirect to /auth/callback?code=...
    end
    W->>A: exchangeCodeForSession(code)
    A-->>W: session, same user if verified email matches
    W->>DB: select profile
    alt no profile yet
      W-->>U: redirect /onboarding
      U->>W: level, goals, timezone, AI consent
      W->>DB: insert profiles row via RLS
    end
    W-->>U: /dashboard
```

**B2. Evaluate a journal** (EVAL-01..15, WEAK-01, GAM-01/02): the core flow

```mermaid
sequenceDiagram
    box rgb(210,230,255) QuetzalQuest
      actor U as Learner
      participant W as Route handler POST /api/journals/id/evaluate
      participant S as Evaluation service
      participant DB as Postgres
    end
    box rgb(255,245,205) External
      participant G as Gemini API
    end
    U->>W: request_id, journal_id
    W->>W: auth check, Zod validate, body size limit
    W->>DB: consume_rate_limit evaluate
    alt over limit or budget cap
      W-->>U: 429 with reset time
    end
    W->>DB: load journal via user-scoped client, RLS
    W->>DB: insert evaluation status pending, unique journal_id and request_id
    alt duplicate request_id
      W-->>U: 200 existing evaluation, no new AI call
    end
    S->>S: segment English into numbered sentences
    S->>G: system rules + JSON schema + delimited user texts
    G-->>S: JSON
    S->>S: Zod validate, sentence count check, span relocation
    alt invalid or timeout
      S->>G: one retry with jitter
      G-->>S: JSON or error
    end
    alt still invalid
      S->>DB: update evaluation failed with reason code
      S-->>U: 502 Indonesian error, journal kept, no XP
    else valid
      S->>DB: update evaluation succeeded with result JSON
      S->>DB: insert evaluation_sentences and issues
      opt first evaluation of this journal
        S->>DB: insert error_records for high and medium confidence issues
      end
      rect rgb(216,245,216)
        S->>DB: insert learning_activities journal_evaluated, unique on type and source
        S->>DB: award XP and recompute streak day
      end
      S->>DB: insert ai_usage tokens, latency, model
      S-->>U: evaluation, XP delta, next step
    end
```

**B3. Self-correction check** (EVAL-11)

```mermaid
sequenceDiagram
    box rgb(210,230,255) QuetzalQuest
      actor U as Learner
      participant W as POST /api/evaluations/id/self-corrections
      participant DB as Postgres
    end
    box rgb(255,245,205) External
      participant G as Gemini API - lite model
    end
    U->>W: sentence_id, attempt_text
    W->>DB: verify sentence belongs to user, attempts below 3
    W->>DB: consume_rate_limit selfcheck
    W->>G: original, issues, Indonesian segment, attempt
    G-->>W: verdict fixed, partially_fixed or not_fixed, plus reason
    W->>W: Zod validate
    W->>DB: insert self_correction_attempts
    rect rgb(216,245,216)
      W->>DB: insert learning_activities self_correction_attempt, XP capped per journal
    end
    W-->>U: verdict, reason, XP delta
```

**B4. Legacy import** (IMP-01..05)

```mermaid
sequenceDiagram
    box rgb(210,230,255) Learner device
      actor U as Learner
      participant C as Client import page
      participant L as IndexedDB EnglishJournalDB v1
    end
    box rgb(225,235,255) QuetzalQuest server
      participant W as POST /api/import/legacy
      participant DB as Postgres
    end
    C->>L: open read-only, getAll journals
    L-->>C: entries with id, idContent, enContent, date, feedback, isPinned
    C-->>U: preview count, date range, list with checkboxes
    U->>C: confirm selected entries
    loop batches of 50
      C->>W: entries
      W->>W: Zod validate, strip HTML from feedback to plain text
      W->>DB: insert journals on conflict user_id, legacy_source, legacy_id do nothing
      DB-->>W: inserted and skipped counts
    end
    W-->>C: summary imported, skipped, failed
    opt user ticks delete local copy
      C->>L: deleteDatabase EnglishJournalDB
    end
```

Imported journals create **no** evaluations, error records, XP, or streak days (IMP-03, IMP-05).

**B5. Adaptive practice session** (PRAC-01..08)

```mermaid
sequenceDiagram
    box rgb(210,230,255) QuetzalQuest
      actor U as Learner
      participant W as /api/practice
      participant E as Learning engine
      participant DB as Postgres
    end
    box rgb(255,245,205) External
      participant G as Gemini API - lite model
    end
    U->>W: POST sessions
    W->>E: select skills from weakness profile
    E->>DB: recurring and weakest skill_tags, recent attempts
    E->>DB: cached exercises for skill and level not seen in 3 days
    opt not enough cached items
      E->>G: generate items for skill_tag and level, JSON schema
      G-->>E: items
      E->>E: schema and deterministic checks, discard invalid
      E->>DB: insert exercises
    end
    W-->>U: session with 10 items, answers withheld
    loop each item
      U->>W: POST attempts with answer
      alt deterministic type
        W->>W: grade in code
      else translation or open correction
        W->>G: grade against accepted answers
        G-->>W: verdict JSON
      end
      W->>DB: insert exercise_attempts, error_records if wrong
      W-->>U: correct answer, explanation, rule
    end
    rect rgb(216,245,216)
      W->>DB: insert learning_activities practice_session_completed when 5 or more answered
    end
```

**B6. Tutor message** (TUT-01..07)

```mermaid
sequenceDiagram
    box rgb(210,230,255) QuetzalQuest
      actor U as Learner
      participant W as POST /api/tutor/messages
      participant E as Learner Context builder
      participant DB as Postgres
    end
    box rgb(255,245,205) External
      participant G as Gemini API
    end
    U->>W: conversation_id, message
    W->>DB: consume_rate_limit tutor
    W->>E: build context for auth user
    E->>DB: profile, metrics with n, recurring skills, vocab counts, goals, streak
    E-->>W: Learner Context JSON, no journal text
    W->>G: tutor rules + Learner Context + last 12 turns + message (JSON, not streamed, §20)
    G-->>W: reply_id + actions JSON
    W->>W: validate actions, verify referenced ids belong to user
    W->>DB: insert tutor_messages with grounding snapshot
    W-->>U: answer and validated action buttons
```

**B7. Account deletion** (ACC-06). The full failure handling is in §9.7.

```mermaid
sequenceDiagram
    box rgb(210,230,255) QuetzalQuest
      actor U as Learner
      participant W as DELETE /api/account
      participant DB as Postgres
      participant A as Supabase Auth admin API
      participant J as Daily reconciliation job
    end
    U->>W: confirm text HAPUS, session younger than 10 min
    W->>DB: one transaction - set profiles.deletion_requested_at, insert deletion request
    Note over W,DB: account locked from here, no new writes accepted
    W->>A: deleteUser with secret key, up to 3 tries
    alt auth delete succeeded
      Note over A,DB: auth.users row deleted, FK cascade removes profiles and all user rows
      W->>DB: verify_user_purged counts 0 rows in every user table
      W->>A: confirm user absent
      W->>DB: request completed, user_id replaced by hash
      W-->>U: signed out, client clears drafts
    else auth delete failed
      W->>DB: request failed, next_attempt_at set
      W-->>U: deletion in progress page with reference
      J->>DB: pick due requests
      J->>A: retry deleteUser, then verify
    end
```

### C. Queue / Data Storage for Transactions

There are **no financial transactions** and no message queues. The integrity-sensitive data is the **learning ledger**: evaluations, error records, activities, XP, and SRS state. Its flow:

```mermaid
flowchart LR
    client["Client - drafts in IndexedDB"]
    sa["Server Actions - owns journals, vocabulary edits, preferences"]
    rh["Route handlers - own evaluations, errors, activities, attempts, SRS"]
    journals[("journals")]
    evals[("journal_evaluations, evaluation_sentences, evaluation_issues")]
    errs[("error_records")]
    acts[("learning_activities - UNIQUE user, type, source")]
    srs[("vocabulary_items SRS fields, vocabulary_reviews")]
    views[["SQL views and functions - streak, XP, accuracy, weaknesses"]]
    usage[("ai_usage")]
    client -->|"debounced sync, updated_at check"| sa --> journals
    rh -->|"pending, then succeeded or failed"| evals
    rh -->|"first evaluation only"| errs
    rh -->|"idempotent insert"| acts
    rh --> srs
    rh --> usage
    errs --> views
    acts --> views
    srs --> views
    views -->|"read-only"| client
```

- **Write ownership** (full matrix in §6.3.3):
  - **User-owned tables** (profiles, journals, categories, tutor conversations) are written by the user's own session under RLS.
  - **System-derived tables** (evaluations, issues, error_records, self_correction_attempts, vocabulary_items, vocabulary_reviews, exercise_attempts, learning_activities, user_achievements, user_missions, ai_usage, rate_limit_counters, journal_versions) are **read-only to users**. `exercises` isn't readable by users at all. Only server code writes them (owner role through `withSystem`, every statement scoped by `user_id`), after verifying the session. This prevents a user from forging XP, streaks, or accuracy with the public publishable key (§9.2).
- **Upstream readers:** only this app. No other system reads the data. Supabase dashboard access is the owner's only.
- **Failure & recovery:**
  - Evaluations move `pending → succeeded | failed`. A `pending` row older than 2 minutes is treated as failed by readers and can be retried.
  - Ledger inserts are idempotent (unique keys), so retries never double-count.
  - Multi-row writes (evaluation + sentences + errors + activity) run in **one server-side transaction** (`storeResult`, v1.2: no `SECURITY DEFINER` functions), so all of them land or none do.
  - Drafts survive offline in IndexedDB and are re-synced.

---

## 4. Existing Architecture Assessment & Migration Strategy

### 4.1 Assessment (from the audit)

| Aspect | Current `[CODE]` | Verdict |
|---|---|---|
| Hosting | Vercel static + one Node function `api/evaluate.js` | Keep Vercel |
| Frontend | One page, global script `app.js` (~640 lines), inline styles | Replace (unmaintainable at target scope) |
| Data | IndexedDB `EnglishJournalDB` v1, store `journals` (`app.js:32-48`), `localStorage` streak/theme | Migrate to Postgres. Keep IndexedDB for drafts |
| AI | Client-built prompt sent raw to the proxy (`app.js` `evaluateWithAI`, `api/evaluate.js:12-22`), free text with HTML | Rebuild server-side with JSON schema |
| Security | Open proxy, `innerHTML` with AI and user text, key in the URL query | Fix by design (§9) |
| Pedagogy | Strong prompt rules (`app.js` prompt, rules 1-12) | **Preserve** as coaching rules R1-R9 (PRD §9 M2) |
| Visual identity | Tokens in `style.css:4-30` | **Preserve and refine** (UIUX §3) |

### 4.2 Why migrate (and the alternative)
- The current app has ~1,200 lines and no dependencies, so the **cost of migration is low** and the reusable assets are tokens, copy, and prompt rules. These port as-is.
- The required scope needs auth, RLS, ~20 routes, server validation, background-free transactional writes, and automated tests. Next.js App Router + TypeScript gives server-side rendering, server-only modules (secrets stay on the server), Route Handlers, and first-class Vercel deployment.
- **Alternative considered:** keep vanilla JS and add a Supabase client. This was rejected because it puts business rules (XP, grading) on the client, has no type safety across ~25 tables, and makes testing harder. Approved by the owner `[DECIDED]`.

### 4.3 Migration plan (controlled, the owner applies changes manually)

| Step | What | Verification |
|---|---|---|
| M0 | The owner creates branch `next-migration` locally. The old files move to `legacy/` (unchanged) so history is preserved | The old app still deploys from `main` |
| M1 | Scaffold Next.js app at the repo root on the branch. Add `vercel.json` only if needed | `npm run build`, CI green |
| M2 | Supabase project + migrations + RLS tests | pgTAP/SQL tests pass locally (`supabase test db`) |
| M3 | Auth + onboarding + legacy import + minimal read-only list of imported journals (the full journal workspace is Phase B, PRD §12) | E2E: sign-in (test OTP), import twice, list shows imported entries |
| M4 | Evaluation + learning ledger (Phase B) | E2E + golden set |
| M5 | **Cutover on the same production domain** (critical: IndexedDB is per-origin, so the import only finds legacy data when the new app is served from the **same origin** as the old app) | Manual check on production with a real legacy browser profile |
| M6 | After 30 days, remove `legacy/` | n/a |

- **Rollback:** Vercel "Instant Rollback" to the previous production deployment. Legacy IndexedDB data is never deleted automatically, so rolling back keeps the old app's data intact.
- **Risks:**
  - (a) Preview deployments use different origins, so the import can't be tested against real legacy data on previews. Mitigation: a seeded fake `EnglishJournalDB` in E2E tests.
  - (b) Users who never return to the same browser can't import. This is accepted and documented.
  - (c) The Supabase free tier may pause inactive projects (UNVERIFIED, V-S11). Plan choice is G-A1.

---

## 5. Technology Selection, Frontend & Backend Architecture

### 5.1 Stack `[DECIDED]` (versions to pin at scaffold time)

| Layer | Choice | Justification | Status/version check |
|---|---|---|---|
| Framework | **Next.js App Router** + React + TypeScript (strict) | SSR, server-only code, Route Handlers, Vercel-native | Next.js 16.5 released 2026-12-02 (V-N1). A security release notice for December 2026 exists (V-N2, only partly read), so pin the latest patched 16.x at scaffold |
| Styling | Tailwind CSS + shadcn/ui (Radix) | Token-driven theming, accessible primitives | Pin at scaffold |
| DB/Auth | Supabase (Postgres, Auth, RLS) via `@supabase/ssr` + `@supabase/supabase-js` | Managed Postgres, RLS for isolation, magic link + Google built in | ⚠️ Plan O-11 |
| Validation | **Zod** (shared client/server schemas) | One source for request and AI-output validation | n/a |
| AI | Gemini via `@google/genai`, **server-only** | Owner choice. Structured JSON output documented (V-G9) | Model per §7.2 |
| Charts | Recharts | Owner preference, React-native, simple | n/a |
| Tests | Vitest (unit/integration), Playwright (E2E + axe), Supabase CLI for local DB and SQL tests | Owner preference | n/a |
| Lint | ESLint (Next config) + custom rule banning `dangerouslySetInnerHTML` (react/no-danger) | NFR-SEC-05 | n/a |
| Runtime | Node.js runtime for all Route Handlers (Gemini SDK, longer timeouts) | n/a | Function duration: Hobby and Pro both default to 300 s with fluid compute (V-V1). The 45 s evaluation timeout fits. Set `export const maxDuration = 60` on AI routes |

**Not adopted, with reasons:**
- **Redis/Upstash:** Postgres-based rate limiting is enough at this scale (§9.4). Revisit above ~50 req/s.
- **Queue/worker:** evaluations are synchronous and finish in under 45 s. No background jobs are needed in the MVP.
- **ORM:** Supabase client + SQL migrations + generated types (`supabase gen types`) avoid a second schema source.

### 5.2 Repository structure `[PROPOSED]`
```
/
├─ src/
│  ├─ app/
│  │  ├─ (marketing)/page.tsx            # landing
│  │  ├─ (auth)/login/page.tsx, auth/callback/route.ts, help/login/page.tsx
│  │  ├─ (app)/layout.tsx                # sidebar/tabs shell, requires session
│  │  ├─ (app)/dashboard, journal, journal/new, journal/[id], tutor, vocabulary,
│  │  │        practice, speaking, progress, achievements, calendar, settings/*,
│  │  │        onboarding, import
│  │  └─ api/ (route handlers, §5.5)
│  ├─ components/ui/                      # shadcn primitives (themed)
│  ├─ components/{journal,evaluation,vocabulary,practice,speaking,tutor,dashboard}/
│  ├─ lib/
│  │  ├─ supabase/{server.ts,client.ts,admin.ts}    # auth only; admin.ts = secret key, import 'server-only'
│  │  ├─ db/{pool.ts,context.ts}                    # withUser() = RLS context, withSystem() = privileged, both server-only
│  │  ├─ ai/{client.ts,prompts/,schemas/,usage.ts}  # server-only
│  │  ├─ learning/{streak.ts,xp.ts,srs.ts,next-step.ts,metrics.ts,selection.ts}
│  │  ├─ text/{segment.ts,diff.ts,words.ts}         # shared client/server
│  │  ├─ validation/                                # Zod request schemas
│  │  └─ drafts/indexeddb.ts, legacy-import/reader.ts
│  └─ proxy.ts                                      # Next.js 16 request proxy (formerly middleware)
├─ supabase/migrations/*.sql, supabase/seed.sql, supabase/tests/*.sql
├─ tests/unit/, tests/e2e/, tests/fixtures/
├─ scripts/eval/ (golden set + runner, §7.8)
├─ public/brand/ (original quetzal SVGs)
├─ legacy/ (old static app until M6)
└─ PRD.md, UIUX_DESIGN.md, docs/
```

### 5.3 Frontend architecture
- **Server Components by default** for data pages (dashboard, history, progress). **Client Components** for the editor, evaluation interactions, flashcards, audio, and chat.
- **Data fetching:** server-side via the user-scoped Supabase client (cookies). Client mutations call Server Actions or Route Handlers and then `router.refresh()`/revalidate. The browser never writes tables directly. The publishable key is used in the browser only for Auth flows.
- **Design tokens** (UIUX §3) are defined as CSS variables in `src/app/globals.css` under `:root` (light) and `.dark`, mapped in the Tailwind theme (`colors.bg`, `colors.surface`, `colors.gold`, …). Chart colours read the same variables. A unit test asserts token pairs meet the contrast ratios listed in UIUX §3.
- **Rendering safety:** all user/AI text is rendered as React text nodes. `DiffText` builds spans from the diff array. No HTML strings anywhere.
- **Drafts:** `lib/drafts/indexeddb.ts` uses a **new** database `quetzalquest` (store `drafts`, key `journalId | "new:<uuid>"`, value `{idText, enText, title, updatedAt, userId}`). It is separate from the legacy `EnglishJournalDB`, which is only ever opened read-only by the import.
- **i18n:** Indonesian copy lives in `src/copy/id.ts` (typed keys). No runtime i18n library is needed for a single UI language.

### 5.4 Backend architecture
- **Layers:** route handler / server action (auth, validation, rate limit) → domain service (`lib/learning`, evaluation service) → data access (user-scoped client for reads and user-owned writes, `system.ts` for system writes, Postgres functions for multi-row transactional writes).
- **Transactional system operations** (v1.2: implemented as server-side TypeScript functions running in one Postgres transaction each, rules in §6.3.6; the names below are kept as operation names):
  - `record_evaluation_result`
  - `record_activity`
  - `apply_vocabulary_review`
  - `record_exercise_attempt`
  - `consume_rate_limit`
  - `compute_streak`
  - `award_achievements`
- **Time:** all timestamps are `timestamptz` (UTC). The learner's day is computed with `profiles.timezone` (IANA) at write time and stored as `local_date` on activities. History doesn't change if the timezone changes later.

### 5.5 API structure `[PROPOSED]`

All endpoints require a session (401 otherwise), accept and return JSON (except streams), validate with Zod, and enforce body limits (§9.4).

| Method & path | Purpose | PRD | Writes (owner) |
|---|---|---|---|
| Server Actions `journal.*` | create/update/autosave/pin/archive/delete journal, categories | JRN | journals (user) |
| `POST /api/journals/{id}/evaluate` | Evaluate (body `{request_id}`) | EVAL-01..15 | evaluations, errors, activities (system) |
| `POST /api/journals/{id}/hints` | Assistance Mode hint (body `{phrase_id, context_id}`) | JRN-14 | journal_hints, ai_usage (system) |
| `POST /api/evaluations/{id}/self-corrections` | Check one sentence attempt | EVAL-11 | self_correction_attempts, activities |
| `POST /api/vocabulary` / `PATCH /api/vocabulary/{id}` / `DELETE` | Save (with AI enrichment) / edit / delete | VOC-02..05 | vocabulary_items (content: user, SRS fields: system) |
| `GET /api/vocabulary/due` · `POST /api/vocabulary/{id}/reviews` | Due list · rate a card | VOC-06..09 | vocabulary_reviews, SRS fields, activities |
| `POST /api/practice/sessions` · `POST /api/practice/sessions/{id}/attempts` · `POST …/complete` | Build session · answer · finish | PRAC | exercises, attempts, errors, activities |
| `POST /api/speaking/sessions` · `POST …/{id}/turns` · `POST …/{id}/complete` | Speaking/listening sessions | SPK, LIS | speaking_* , activities |
| `POST /api/tutor/messages` (JSON, §20 D-1) · `POST /api/tutor/plans` (⚠️ not built yet, see PROJECT_EXECUTION_STATUS.md) | Tutor chat · save plan | TUT | tutor_*, study_plans |
| `GET /api/me/summary` | Dashboard aggregate (XP, level, streak, metrics with n, next step) | DASH | n/a |
| `POST /api/import/legacy` | Batch import (≤ 50 entries per request) | IMP | journals (system, conflict-safe) |
| `GET /api/me/export` | Full JSON export | ACC-05 | n/a |
| `DELETE /api/account` | Delete account | ACC-06 | all |

Error format: `{ "error": { "code": "RATE_LIMITED", "message_id": "<copy key>", "retry_at": "…" } }`. Indonesian text comes from the copy file. Provider messages are never forwarded (fixes audit `app.js` error rendering).

### 5.6 Autosave, offline sync, and data recovery (new in v1.1)

**Priority rule:** a learner's journal text must never be lost silently. When the system is unsure which version is right, it **keeps both** and asks. It never auto-discards.

#### 5.6.1 Storage layers
| Layer | What | Survives |
|---|---|---|
| L1 memory | Editor state | Nothing |
| L2 IndexedDB `quetzalquest` → store `drafts` | `{ key: journalId, userId, title, idText, enText, baseVersion, localRev, dirty, updatedAt, lastSyncError? }` | Reload, offline, browser restart. ⚠️ Browsers may evict IndexedDB (Safari can clear script-writable storage after a period without user interaction, to verify V-B2). The app calls `navigator.storage.persist()` and shows a warning if storage is unavailable |
| L2 store `conflicts` | Losing side of any unresolved conflict | Until the user resolves it |
| L3 server `journals` (+ `content_version`) | Authoritative copy | Everything (backups per §12.3) |
| L3 server `journal_versions` *(new, internal, needs approval G-A5)* | Snapshot of `id_text`/`en_text`/`title` before every overwrite that came from a conflict resolution or a different device, before each evaluation, and at most one per 10 minutes of editing. The last 20 per journal are kept | Server-side recovery of accidental overwrites. **No user-facing "version history" UI in this build** (would be a new feature). The owner can restore on request via SQL |

#### 5.6.2 Write path
1. Each keystroke updates L1. After 1 s of idle, write L2 with `dirty = true` and `localRev++` (JRN-03a).
2. The sync loop (when online and signed in) pushes dirty drafts at most every 10 s, and also on blur, `visibilitychange: hidden`, route change, before evaluate, and before sign-out (JRN-03b).
3. **New journals** get a client-generated UUID at creation. The server action `upsertJournal(id, baseVersion, …)` is idempotent, so a retried "create" never makes a duplicate.
4. The server applies a **compare-and-swap**: `UPDATE … WHERE id = $id AND content_version = $baseVersion` and returns the new `content_version`. Success: L2 `baseVersion` = new, `dirty = false` if `localRev` is unchanged since sending.
5. **Mismatch** (the server has a newer version) → 409 with the server copy → conflict handling (5.6.4).

#### 5.6.3 Cross-tab coordination (same browser)
- **One writer per journal per browser:** the tab that opens a journal acquires a Web Lock `journal:<id>` (`navigator.locks`). Other tabs open it **read-only** with a banner "Jurnal ini sedang dibuka di tab lain. [Ambil alih]". Taking over releases the other tab's lock and sends a `BroadcastChannel('qq-drafts')` message so it switches to read-only and reloads.
- All tabs listen on the BroadcastChannel for `draft-saved`/`server-synced` events and refresh their read-only view.
- ⚠️ The Web Locks and BroadcastChannel support matrix is to be verified (V-B3). Fallback if unavailable: L2 `updatedAt` polling plus the same CAS on the server, so a lost race becomes a normal conflict (5.6.4), never a silent overwrite.

#### 5.6.4 Cross-device conflicts
A conflict exists when the local draft is dirty and `baseVersion < server content_version`.
- If the texts are identical → no conflict, adopt the server version.
- If only the local side changed → normal save.
- **If both changed:**
  1. The local version is copied to the L2 `conflicts` store **first**.
  2. Then the conflict dialog (JRN-04) shows both versions side by side, with a line diff and per-field timestamps and device hints ("diubah di perangkat ini 10.42" / "di server 10.40").
  3. Options:
     - **Pakai versi perangkat ini:** the server is overwritten after a `journal_versions` snapshot of the server copy.
     - **Pakai versi server:** the local copy is kept in `conflicts` for 30 days and can be reopened from the history panel's "Draf yang belum diselesaikan".
     - **Simpan versi perangkat sebagai jurnal baru.**
  4. The dialog can't be dismissed into a state where either version is lost.
- **Evaluation in flight on another device:** results attach to the `content_version` they evaluated (the evaluation is marked outdated, EVAL/JRN-13b). No text is changed.

#### 5.6.5 Sync failure handling
| Failure | Behaviour |
|---|---|
| Offline | Banner (UIUX §8.2), L2 keeps everything, retry on the `online` event |
| 5xx / network error | Exponential backoff 2 s → 4 s → … → 60 s cap. SaveStatus "Gagal menyimpan, mencoba lagi". After 3 consecutive failures a persistent inline alert offers [Coba sekarang] and [Salin teks] |
| 401 (session expired) | Keep L2, redirect to login with return URL. After login, sync **only** if `draft.userId === newUser.id`. Otherwise the drafts stay isolated, and the next sign-in by the original user offers them |
| 413/400 (over limit) | Not retried. Inline field error. L2 keeps the text |
| 409 conflict | 5.6.4 |
| IndexedDB unavailable or quota exceeded (private mode, storage full) | The editor still works in memory. A persistent warning says "Penyimpanan perangkat tidak tersedia; tulisan hanya tersimpan saat online" and sync becomes more frequent (every 3 s). `beforeunload` prompts if any unsynced text exists |
| Tab closed with dirty L2 | Nothing is lost. The next open resumes and syncs |

#### 5.6.6 Sign-out, shared devices, cleanup
- **Sign-out:** flush sync. If any draft is still dirty → dialog "Ada tulisan yang belum tersinkron" [Coba sinkronkan] [Keluar dan simpan di perangkat ini] [Batal]. "Keluar" keeps drafts keyed by `userId` (never shown to another account). On a successful clean sync, drafts are removed (JRN-04c).
- **Account deletion** clears L2 entirely (§9.7).
- Synced, non-dirty drafts are pruned after 30 days. Conflict copies are pruned 30 days after creation, with a warning 3 days before if still unresolved.

#### 5.6.7 Required tests
| ID | Test |
|---|---|
| A-01 | Type, close the tab within 2 s → reopen → text present (JRN-03d) |
| A-02 | Offline 5 min of writing, reload while offline → text present. Go online → synced, version +1 |
| A-03 | Two tabs, same journal → the second is read-only. Take-over works. No lost edits |
| A-04 | Two browser contexts (devices) edit the same journal → the second save gets 409 → dialog. All 3 choices keep both texts reachable |
| A-05 | Retried create with the same UUID → 1 row |
| A-06 | Session expiry mid-edit → re-login → synced. A different user signs in → the drafts aren't visible |
| A-07 | Quota-exceeded simulation → warning + more frequent sync + `beforeunload` |
| A-08 | Evaluate flushes the latest text before calling the AI (the evaluated text equals the editor text) |

---

## 6. Database Schema

### 6.1 Entity-relationship overview `[PROPOSED]`

```mermaid
erDiagram
    PROFILES ||--o{ JOURNALS : writes
    PROFILES ||--o{ JOURNAL_CATEGORIES : defines
    JOURNAL_CATEGORIES |o--o{ JOURNALS : groups
    WRITING_PROMPTS |o--o{ JOURNALS : inspires
    JOURNALS ||--o{ JOURNAL_EVALUATIONS : "evaluated by"
    JOURNALS ||--o{ JOURNAL_HINTS : "assisted by"
    JOURNAL_EVALUATIONS ||--o{ EVALUATION_SENTENCES : contains
    EVALUATION_SENTENCES ||--o{ EVALUATION_ISSUES : has
    EVALUATION_SENTENCES ||--o{ SELF_CORRECTION_ATTEMPTS : "retried in"
    SKILLS ||--o{ EVALUATION_ISSUES : tags
    SKILLS ||--o{ ERROR_RECORDS : tags
    SKILLS ||--o{ EXERCISES : targets
    PROFILES ||--o{ ERROR_RECORDS : accumulates
    PROFILES ||--o{ VOCABULARY_ITEMS : saves
    VOCABULARY_ITEMS ||--o{ VOCABULARY_REVIEWS : "reviewed in"
    PROFILES ||--o{ PRACTICE_SESSIONS : runs
    PRACTICE_SESSIONS ||--o{ EXERCISE_ATTEMPTS : includes
    EXERCISES ||--o{ EXERCISE_ATTEMPTS : "answered in"
    PROFILES ||--o{ SPEAKING_SESSIONS : runs
    SPEAKING_SESSIONS ||--o{ SPEAKING_TURNS : includes
    PROFILES ||--o{ TUTOR_CONVERSATIONS : opens
    TUTOR_CONVERSATIONS ||--o{ TUTOR_MESSAGES : contains
    PROFILES ||--o{ STUDY_PLANS : follows
    PROFILES ||--o{ LEARNING_ACTIVITIES : logs
    PROFILES ||--o{ USER_ACHIEVEMENTS : earns
    ACHIEVEMENTS ||--o{ USER_ACHIEVEMENTS : "awarded as"
    PROFILES ||--o{ USER_MISSIONS : receives
    PROFILES ||--o{ AI_USAGE : incurs
```

### 6.2 Tables

`user_id` is denormalised onto **every** child table (sentences, issues, attempts, turns, messages), so every RLS policy is a direct equality (§6.3.3). Common columns are omitted from the tables below unless noted: `id uuid PK default gen_random_uuid()`, `user_id uuid NOT NULL FK → profiles(id) ON DELETE CASCADE`, `created_at timestamptz default now()`, `updated_at timestamptz` (trigger-maintained) on mutable tables. "Writer" = **U** (user session under RLS) or **S** (server/system only).

**`profiles`** (U, 1:1 with `auth.users`)
| Field | Type | Null | Key | Description |
|---|---|---|---|---|
| id | uuid | no | PK, FK auth.users ON DELETE CASCADE | Same as auth user ID |
| display_name | text (≤ 60) | yes | n/a | Shown in the UI |
| self_reported_level | text enum A1..C2 | no | n/a | From onboarding (DASH-02a) |
| timezone | text (IANA) | no | n/a | Used for local_date, streak, missions |
| goals | jsonb | no | n/a | `{daily_words, weekly_journals, daily_reviews}` validated by Zod |
| preferences | jsonb | no | n/a | theme, font_size, accent, spellcheck_en, tts_rate, shortcuts, reduced_motion |
| ai_consent_at | timestamptz | yes | n/a | Null = AI features disabled (ACC-03) |
| onboarded_at | timestamptz | yes | n/a | n/a |

**`journal_categories`** (U): `name text (≤ 40)`, `is_seed bool`. UNIQUE (user_id, lower(name)). Seeds are copied per user at onboarding.

**`writing_prompts`** (seed, read-only to all authenticated): `text_id text`, `category_slug text`, `difficulty text enum santai|menengah|menantang`, `active bool`.

**`journals`** (U, except legacy import inserts by S)
| Field | Type | Null | Key | Description |
|---|---|---|---|---|
| title | text (≤ 120) | yes | n/a | Optional |
| id_text | text (≤ 6000) | no | n/a | Indonesian original (JRN-01) |
| en_text | text (≤ 6000) | no | n/a | Learner's English (JRN-02), may be empty while drafting |
| status | text enum draft, evaluated | no | n/a | System-owned. `evaluated` once a successful evaluation exists |
| archived_at | timestamptz | yes | n/a | User-writable. Set means archived (JRN-13d). Reversible |
| is_pinned | bool | no | n/a | JRN-12 |
| category_id | uuid | yes | FK journal_categories ON DELETE SET NULL | JRN-08 |
| prompt_id | uuid | yes | FK writing_prompts | JRN-07 |
| difficulty | text enum | yes | n/a | JRN-15 |
| written_at | timestamptz | no | n/a | Original writing time, never overwritten on edit (fixes audit B5) |
| id_word_count, en_word_count | int | no | n/a | Computed server-side with the shared segmenter |
| content_version | int | no | n/a | Incremented on every content change. Used for draft conflict checks and "evaluation outdated" |
| legacy_source | text | yes | UNIQUE (user_id, legacy_source, legacy_id) | `indexeddb_v1` for imports |
| legacy_id | int | yes | ↑ | Old IndexedDB autoincrement ID |
| legacy_feedback_text | text | yes | n/a | Old feedback, HTML stripped (IMP-03) |
| search_tsv | tsvector generated | n/a | GIN index | `simple` config over title + id_text + en_text (JRN-10) |

**`journal_hints`** (S): `journal_id FK CASCADE`, `phrase text (≤ 80)`, `result jsonb`, `model text`. Counts toward the 10-per-journal limit (JRN-14).

**`journal_evaluations`** (S)
| Field | Type | Null | Key | Description |
|---|---|---|---|---|
| journal_id | uuid | no | FK journals ON DELETE CASCADE | n/a |
| request_id | uuid | no | UNIQUE (journal_id, request_id) | Client idempotency key |
| revision | int | no | UNIQUE (journal_id, revision) | Increments for every attempt, including failed ones |
| counts_for_stats | bool | no | partial UNIQUE (journal_id) WHERE counts_for_stats | True only on the first `succeeded` evaluation of the journal. Basis for error_records and accuracy (EVAL-13, WEAK-01, P-1) |
| content_version | int | no | n/a | Journal content version evaluated, so the UI can flag "outdated" |
| status | text enum pending, succeeded, failed | no | partial UNIQUE (journal_id) WHERE status='pending' | One in-flight evaluation per journal |
| failure_code | text | yes | n/a | TIMEOUT, INVALID_OUTPUT, SAFETY_BLOCK, PROVIDER_ERROR, BUDGET |
| result | jsonb | yes | n/a | Validated `EvaluationResult` (§7.3) |
| schema_version, prompt_version, model | text | no | n/a | For reproducibility and the golden-set comparison |
| meaning_preserved | text enum | yes | n/a | Denormalised from result |
| cefr_estimate | text | yes | n/a | EVAL-17, A1..C2 |
| cefr_confidence | text | yes | n/a | n/a |

**`evaluation_sentences`** (S): `evaluation_id FK CASCADE`, `idx int` (UNIQUE with evaluation_id), `original text`, `corrected text`, `natural_alternative text null`, `status text enum correct|has_errors|suggestion_only|meaning_mismatch`, `id_segment text null`, `tenses_used text[]` (skill slugs), `learning_point text null`.

**`evaluation_issues`** (S): `sentence_id FK CASCADE`, `kind text enum grammar_error|word_choice|naturalness`, `category text enum` (12 categories, PRD EVAL-02), `skill_slug text FK skills(slug)`, `original_span text`, `span_start int null`, `span_end int null` (null when it couldn't be relocated), `corrected_span text`, `explanation text`, `rule_name text null`, `rule_pattern text null`, `example_en text null`, `confidence text enum high|medium|low`, `ambiguity_note text null`.

**`self_correction_attempts`** (S): `sentence_id FK CASCADE`, `attempt_no int` (1..3, UNIQUE with sentence_id), `attempt_text text (≤ 600)`, `verdict text enum fixed|partially_fixed|not_fixed`, `reason text`, `revealed_before bool`.

**`skills`** (seed, read-only): `slug text PK` (for example `tense.present_perfect`, `verb_form.past_participle`, `article.a_an`, `preposition.time`, `sva.third_person_s`, `word_order.adverb_position`, …, about 60 at launch), `category text`, `name_id text`, `name_en text`, `level_min text`, `description_id text`. ⚠️ The full taxonomy is drafted in Phase A and owner-reviewed (decision G-B5).

**`error_records`** (S, append-only)
| Field | Type | Null | Key | Description |
|---|---|---|---|---|
| source_type | text enum journal, exercise, speaking | no | n/a | n/a |
| source_id | uuid | no | INDEX | evaluation_issue ID / exercise_attempt ID / speaking_turn ID |
| journal_id | uuid | yes | FK journals ON DELETE CASCADE | So deleting a journal removes its errors (§6.4) |
| skill_slug | text | no | FK skills, INDEX (user_id, skill_slug, occurred_at) | n/a |
| kind | text enum | no | n/a | Only `grammar_error` counts toward accuracy |
| confidence | text enum high, medium | no | n/a | Low confidence is never recorded (EVAL-09) |
| original_span, corrected_span | text | yes | n/a | For "own example" displays |
| occurred_at | timestamptz | no | n/a | n/a |

**`vocabulary_items`** (content U, SRS fields S)
| Field | Type | Null | Key | Description |
|---|---|---|---|---|
| term | text (≤ 80) | no | UNIQUE (user_id, lower(term), sense_key) | n/a |
| sense_key | text | no | ↑ | Short sense label to allow homonyms. Default `''` |
| part_of_speech | text | yes | n/a | n/a |
| definition_en, translation_id | text | yes | n/a | VOC-03 |
| synonyms, antonyms | text[] (≤ 3 each) | no | n/a | n/a |
| examples | jsonb | no | n/a | `[{en, id?}]` ≤ 3 |
| usage_note_id | text | yes | n/a | n/a |
| ipa | text | yes | n/a | Only if enrichment confidence is high (VOC-04) |
| context_sentence | text | yes | n/a | The user's own sentence, verbatim |
| source_type, source_id | text, uuid | yes | n/a | evaluation / manual / tutor |
| tags | text[] | no | n/a | VOC-05 |
| status | text enum new, learning, learned | no | n/a | VOC-09 (S) |
| ease | numeric(4,2) | no | n/a | SM-2 ease, default 2.50 (S) |
| interval_days | int | no | n/a | (S) |
| reps, lapses | int | no | n/a | (S) |
| due_at | timestamptz | no | INDEX (user_id, due_at) | (S) |

The U-write path for this table goes through `PATCH /api/vocabulary/{id}`, which only allows content fields. RLS allows users SELECT only. Writes are via the server (S) with the content/SRS split enforced in code. This keeps "learned" un-forgeable.

**`vocabulary_reviews`** (S): `item_id FK CASCADE`, `rating smallint 1..4`, `reviewed_at`, `prev_interval`, `new_interval`, `prev_ease`, `new_ease`, `mode text enum flashcard|quiz`.

**`exercises`** (server-only, cache, **no grants to users**, §6.3.5): `user_id uuid null` (null = shared cache item), `skill_slug FK`, `type text enum` (8 types, PRD PRAC-01), `level text`, `origin text enum generated|from_user_sentence`, `prompt jsonb` (what the learner sees), `answer_key jsonb` (answer, accepted answers, explanation, rule), `source_error_id uuid null`, `model`, `prompt_version`, `quality_flags jsonb`. CHECK: `user_id IS NOT NULL OR (source_error_id IS NULL AND origin = 'generated')`.

**`practice_sessions`** (S): `skill_plan jsonb` (selected skills + reasons, PRAC-02), `started_at`, `completed_at null`, `answered int`, `score numeric null`.

**`exercise_attempts`** (S): `session_id FK CASCADE`, `exercise_id FK`, `answer jsonb`, `is_correct bool`, `credit numeric(2,1)` (0, 0.5, 1), `feedback jsonb`, `time_ms int`.

**`speaking_sessions`** (S): `mode text enum conversation|roleplay|daily_challenge|listen_repeat|dictation|comprehension`, `scenario text null`, `accent text`, `started_at`, `ended_at`, `user_turns int`, `summary jsonb`.

**`speaking_turns`** (S): `session_id FK CASCADE`, `role text enum user|partner`, `transcript text (≤ 2000)`, `transcript_edited bool`, `asr_source text` (`web_speech` or `server`), `asr_confidence numeric null`, `duration_ms int null`, `words_per_minute numeric null`, `target_text text null`, `feedback jsonb` (four sections, §8.7). Audio is **not** stored (O-6).

**`tutor_conversations`** (U: title, delete), **`tutor_messages`** (S): `role text enum user|tutor`, `content text (≤ 8000)`, `actions jsonb`, `grounding jsonb` (the Learner Context snapshot used, TUT-02, for auditability).

**`study_plans`** (S): `horizon_days int (7|14)`, `items jsonb`, `based_on jsonb`, `active bool`.

**`learning_activities`** (S, append-only ledger, **single source for XP, streak, calendar, time, missions**)
| Field | Type | Null | Key | Description |
|---|---|---|---|---|
| activity_type | text enum | no | UNIQUE (user_id, activity_type, source_key) | `journal_evaluated`, `self_correction_attempt`, `exercise_answered`, `practice_session_completed`, `vocab_review`, `vocab_session_completed`, `speaking_session_completed`, `listening_session_completed`, `mission_bonus`, `achievement_bonus` |
| source_key | text | no | ↑ | Deterministic idempotency key, for example `journal:<id>` (first evaluation only), `scattempt:<id>`, `vreview:<id>`, `vsession:<local_date>` |
| source_id | uuid | yes | n/a | Link (SET NULL when the source is deleted, §6.4) |
| local_date | date | no | INDEX (user_id, local_date) | Computed with the profile timezone at insert |
| qualifies_streak | bool | no | n/a | Per GAM-02 rules (§8.3) |
| xp | int | no | n/a | Awarded XP after caps (§8.3) |
| active_seconds | int | no | n/a | For learning time (DASH-03) |
| meta | jsonb | no | n/a | Non-content details (counts) |

**`journal_versions`** (S, internal recovery, G-A5): `journal_id` (composite FK with user_id, CASCADE), `content_version int`, `title`, `id_text`, `en_text`, `reason text enum conflict_overwrite|pre_evaluation|periodic`. The last 20 per journal are kept (older ones pruned by the save function). No user-facing UI.

**`account_deletion_requests`** (server-only, no grants, **no FK to profiles**, §9.7): `user_id uuid` (hashed once completed), `status`, `attempts`, `last_error_code`, `next_attempt_at`, `requested_at`, `completed_at`.

**`achievements`** (seed): `code PK`, `name_id`, `description_id`, `criteria jsonb`, `xp_bonus int`. **`user_achievements`** (S): UNIQUE (user_id, achievement_code), `earned_at`, `evidence jsonb`.

**`user_missions`** (S): `period text enum day|week`, `period_start date`, `code text`, `target int`, `progress int`, `completed_at null`. UNIQUE (user_id, period, period_start, code).

**`ai_usage`** (S): `route text`, `model text`, `input_tokens int`, `output_tokens int`, `thinking_tokens int null`, `latency_ms int`, `outcome text`, `est_cost_usd numeric(10,6)`. **No content.**

**`rate_limit_counters`** (S): `bucket text`, `window_start timestamptz`, `count int`. PK (user_id, bucket, window_start).

### 6.3 Database security, RLS, and cross-user isolation (revised in v1.1)

**Principle:** the database itself must make cross-user access impossible, even if application code has a bug. Application checks are a second layer, not the only one.

#### 6.3.1 Roles and who can do what (v1.2)
| Actor | How it reaches data | Can do |
|---|---|---|
| Browser | **Never queries the database.** Uses the publishable key `sb_publishable_…` only for Supabase Auth flows (V-S2) | Sign-in, sign-out, session refresh |
| Server, **user context** (`withUser(user, fn)`) | Pooled Postgres connection (`DATABASE_URL`). Each request opens a transaction, runs `SET LOCAL ROLE authenticated` and `set_config('request.jwt.claims', '{"sub":"<verified id>","role":"authenticated"}', true)` | Everything RLS allows for that user: `SELECT` own rows, writes on user-owned tables |
| Server, **system context** (`withSystem(user, fn)`) | Same pool, connection role is the DB owner (not subject to non-forced RLS) | System-derived writes. Every statement filters or checks `user_id = $verifiedUser` explicitly (§6.3.6) |
| Server, auth admin | Secret key `sb_secret_…` (server env only. Supabase rejects it from a browser user-agent, V-S2) | Only `auth.admin.deleteUser` in account deletion (§9.7) |
| Owner | Supabase dashboard with MFA | Operations, SQL, backups |

The legacy `anon`/`service_role` JWT keys aren't used (deprecated early 2027, V-S2). Defence in depth: migrations `REVOKE ALL` on app tables from `anon`, and grant `authenticated` only what RLS policies cover. So even if the Data API is left enabled in the dashboard, the browser key can't read app data. ⚠️ Recommended dashboard action: remove `public` from the Data API exposed schemas (owner checklist).

#### 6.3.2 Where `user_id` comes from (never from the request)
1. Every route handler and server action starts with `requireUser()`. It calls `supabase.auth.getUser()` (validated by the Auth server) and returns a branded `VerifiedUser`. It also rejects accounts with `deletion_requested_at` set.
2. `withUser()` and `withSystem()` accept only a `VerifiedUser`. Request schemas (Zod, `.strict()`) contain **no** `user_id` field, so a request carrying one is rejected with 400.
3. In user context, RLS (`USING/WITH CHECK user_id = auth.uid()`) plus `DEFAULT auth.uid()` make a forged owner fail in the database.
4. In system context (RLS bypassed), **every** query includes `user_id = $1` bound to the verified ID, and every referenced row (journal, evaluation, sentence, session, vocabulary item) is loaded with that filter **before** it is written to. Missing → 404. This rule is enforced by code review plus tests S-09/S-12, and a grep test that flags system-context SQL without a `user_id` predicate.

#### 6.3.3 Table access matrix
| Class | Tables | `authenticated` policies | Notes |
|---|---|---|---|
| User-owned | `profiles` (own row), `journals`, `journal_categories`, `tutor_conversations` | `SELECT/INSERT/UPDATE/DELETE` with `USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid())` (`profiles` uses `id`) | Column privileges: users can't `UPDATE` `user_id`, `id`, `status`, `content_version`, `legacy_*`, `created_at`. `content_version` is bumped by a trigger, never by the client. `profiles.deletion_requested_at` is system-only |
| System-derived | everything else that has `user_id` (evaluations, sentences, issues, hints, self-corrections, error_records, vocabulary_items, vocabulary_reviews, practice_sessions, exercise_attempts, speaking_*, tutor_messages, study_plans, learning_activities, user_achievements, user_missions, ai_usage, rate_limit_counters, journal_versions) | `SELECT USING (user_id = auth.uid())` only. **No write policies** | Writes only via `service_role` |
| Child tables without `user_id` | none: `user_id` is **denormalised onto every child table** (sentences, issues, attempts, turns) so every policy is a direct equality, with no joins in policies | n/a | n/a |
| Reference/seed | `skills`, `writing_prompts`, `achievements` | `SELECT` to `authenticated` | No user data |
| Server-only | `exercises`, `account_deletion_requests` | **No policies at all, no grants** to `anon`/`authenticated` | See 6.3.5 and §9.7 |

RLS is `ENABLE`d on every table in `public` (not `FORCE`d: the system context runs as the table owner, §6.3.6). A migration test fails if any table in `public` lacks RLS.

#### 6.3.4 Preventing cross-user references (the gap RLS alone doesn't cover)
RLS checks the row being written, **not** the rows it points to. Without extra care, a user could set `journals.category_id` to another user's category ID. Rules:
- **Composite same-owner foreign keys:** every parent that can be referenced by another user-owned row gets `UNIQUE (id, user_id)`, and children reference `(category_id, user_id) → journal_categories(id, user_id)`. This applies to journals→categories, vocabulary_items→journals (`source_id` when the source is a journal), evaluations→journals, sentences→evaluations, attempts→sessions, turns→sessions, tutor_messages→tutor_conversations, and journal_versions→journals. The database then rejects any cross-user reference.
- Polymorphic references that can't be FKs (`error_records.source_id`, `learning_activities.source_id`, `vocabulary_items.source_id` for non-journal sources) are written **only** by system functions that check ownership (6.3.2 step 4).
- **Tutor actions** (TUT-05): referenced IDs are re-loaded with the user's JWT before rendering. Not-owned IDs are dropped.
- **Not found vs forbidden:** handlers return 404 for both (no existence leak).

#### 6.3.5 Shared exercises: why `exercises_public` is removed (change from v1.0, needs approval)
v1.0 proposed a view `exercises_public` exposing cached shared items without answers. On review, **no client feature needs to read exercises directly**: items reach the user only inside a practice session, served by `POST /api/practice/sessions`. A view would add attack surface and the risk of leaking answers through a future column change. v1.1 design:
- `exercises` has **no grants** to `anon`/`authenticated`. Only the system context reads it.
- The question and the answer are stored in **separate columns**: `prompt jsonb` (what the learner sees) and `answer_key jsonb` (correct answer, accepted answers, explanation). The session API serialises **only `prompt`** through an explicit allow-list DTO. The answer key is returned only in the response to that item's attempt, and is copied into `exercise_attempts.feedback` (readable by the user afterwards).
- **Personal-data separation:** `CHECK (user_id IS NOT NULL OR (source_error_id IS NULL AND origin = 'generated'))`. Shared items (`user_id IS NULL`) are generated from a skill slug and level only. The generation prompt for shared items contains **no user text** (enforced by a separate prompt builder function with no user-text parameter). Items built from a user's own sentence always carry that `user_id` and are only selected by `… WHERE user_id IS NULL OR user_id = p_user_id`.
- **Test:** an E2E and an SQL test assert that `anon` and `authenticated` get `permission denied` on `exercises`, and that the session API response contains no `answer_key` fields (schema snapshot).

#### 6.3.6 Privileged (system-context) operations: hardening rules (v1.2)
v1.1 planned `SECURITY DEFINER` functions behind PostgREST. Because v1.2 doesn't use PostgREST for app data, privileged writes are server-side transactions in `src/lib/db/system-ops/*.ts`. Rules:
1. Only callable with a `VerifiedUser` (type-level). The module imports `server-only`.
2. Every statement is parameterised (no string-built SQL). There is no dynamic identifier from input.
3. Every statement constrains `user_id = $verifiedUser`. Every referenced parent row is re-loaded with that constraint first (ownership check), so a wrong ID yields "not found" and writes nothing.
4. Multi-row writes (evaluation result + sentences + issues + error records + activity + XP) run in **one transaction**. Any failure rolls back everything.
5. Errors returned to clients are generic codes. Database messages never leave the server.
6. **No `SECURITY DEFINER` functions are created.** The only SQL functions are `SECURITY INVOKER` helpers (`auth.uid()` usage in policies, `updated_at` triggers, `content_version` bump).
7. **Views** (if any) are `security_invoker = true`.
8. **Other Supabase surfaces:** Realtime publication empty. No Storage buckets. GraphQL/Data API exposure removal is an owner dashboard action (checklist).

#### 6.3.7 Concrete security test scenarios (must pass before Phase A is "done")
Each test runs against local Supabase (`supabase test db` for SQL, Vitest/Playwright for API). Users A and B are seeded.
| # | Scenario | Expected |
|---|---|---|
| S-01 | B's JWT: `select * from journals where id = <A's journal>` | 0 rows |
| S-02 | B's JWT: `update journals set id_text='x' where id = <A's>` | 0 rows affected |
| S-03 | B's JWT: `insert into journals (user_id, …) values (<A's id>, …)` | RLS violation |
| S-04 | B's JWT: insert a journal with `category_id = <A's category>` | FK violation (composite FK) |
| S-05 | B's JWT: insert/update/delete on every system-derived table (loop over all) | Permission/RLS denied |
| S-06 | `anon` key: select from every table and view | Denied or 0 rows |
| S-07 | `anon` role: select/insert on every app table | Permission denied (no grants) |
| S-08 | `authenticated`: `select * from exercises` | Permission denied |
| S-09 | API: `POST /api/journals/<A's id>/evaluate` with B's session | 404, no AI call made (spy) |
| S-10 | API: request body containing `user_id` of A (any endpoint) | 400 (strict schema) |
| S-11 | API: practice session response | No `answer_key`/`answer`/`accepted` keys anywhere (deep scan) |
| S-12 | System operation `recordEvaluationResult` called with user B and A's evaluation ID | Not found, no rows written |
| S-13 | B's JWT: `update profiles set deletion_requested_at = null` / `update journals set status='evaluated'` / `content_version = 999` | Column privilege denied |
| S-14 | B's JWT: `insert into learning_activities …` (forge XP) | Denied |
| S-15 | Lint: every `public` table has RLS enabled (not forced: the owner role used by `withSystem` must bypass it, and every such query filters `user_id`, enforced by `tests/unit/static-guards.test.ts`). No `SECURITY DEFINER` functions exist in app schemas. No grants to `anon` on app tables | 0 findings |
| S-16 | Client bundle scan (`.next/static/**`) for `sb_secret_`, `GEMINI_API_KEY` value patterns, `AIza` | 0 matches |
| S-17 | Tutor action referencing A's journal ID returned in B's session (mocked model) | Action dropped |
| S-18 | Deleted user's still-valid access token calls any API after deletion | 401 (`getUser()` fails) |
| S-19 | XSS fixtures: journal text and mocked AI output containing `<img src=x onerror=…>`, `<script>` | Rendered as literal text. No script execution (Playwright dialog/console listener) |
| S-20 | Rate limit: 7th evaluation in a minute | 429 with `retry_at` |

### 6.4 Deletion & retention semantics
| Action | Effect |
|---|---|
| Delete journal | A `journal_versions` snapshot isn't kept (the user asked for deletion). CASCADE: evaluations → sentences → issues → self-corrections, journal_versions. `error_records` with that `journal_id` are deleted. `journal_hints` are deleted. `learning_activities.source_id` is SET NULL (XP and streak days already earned stay, PRD JRN-13). Vocabulary items keep their content but `source_id` is SET NULL. |
| Delete vocabulary item | CASCADE reviews. Activities keep XP. |
| Delete account | Deleting the auth user cascades `auth.users` → `profiles` → every user table in one transaction. Full state machine, retries, and verification in §9.7. `ai_usage` rows cascade too, so aggregate cost history for that user is lost (accepted). |
| Retention | Kept until the user deletes them (O-10). Server logs contain no content (§9.6). |

### 6.5 Key indexes
- `journals (user_id, is_pinned desc, written_at desc)`
- GIN on `search_tsv`
- `journal_evaluations (journal_id, revision)`
- `error_records (user_id, skill_slug, occurred_at)`
- `vocabulary_items (user_id, due_at)`
- `learning_activities (user_id, local_date)`
- `exercise_attempts (user_id, created_at)`
- `exercises (skill_slug, level, type) where user_id is null`

---

## 7. AI Integration

### 7.1 Provider configuration and privacy
- **SDK:** `@google/genai` (pinned 3.8.0), imported only in `src/lib/ai/*` (`import 'server-only'`). It calls the **Interactions API** (`ai.interactions.create`) with `store: false`, `system_instruction`, and a JSON `response_format`. The API key goes in the `x-goog-api-key` header (verified V-G11, fixes audit F4).
- **Stateless calls.** No server-side conversation state at the provider. The tutor history is sent explicitly (last 12 turns).
- **Provider-side storage:** the changelog says that from 2026-10-26, new paid-tier projects default to `store=true` (V-G5). The client must set storage off (`store: false` or the equivalent for the chosen endpoint) on every call. ⚠️ Verify the exact parameter for the pinned SDK version in Phase A, and add a unit test that asserts it is sent.
- **Tier:** production **must** use a paid-tier (billing-enabled) project. Google's pricing page lists "Used to improve our products: Yes" for the free tier and "No" for the paid tier, verified for some models only (V-G6). Journals are private, so the free tier is acceptable only for local development with synthetic data. The landing-page privacy line (UIUX §8.1) is published only after this is configured.
- **Data minimisation:** prompts contain only the texts needed for the task plus the self-reported level. No email, name, or user ID. The tutor receives the Learner Context (§8.5), which contains no journal text, only skill names, counts, and at most 2 short own-example spans per skill.
- **Model per task:** set via env vars (§12.2), so a change needs no code change:
  - `GEMINI_MODEL_EVAL` (evaluation, practice grading, tutor),
  - `GEMINI_MODEL_LITE` (hints, self-correction check, enrichment, exercise generation, listening passages).

### 7.2 Model selection: comparison and benchmark plan (OPEN DECISION O-14)

The owner asked for a comparison, not an assumption. Here is what can be stated **today** from sources, and how the final choice will be made.

| Model ID | Status (Google deprecations page, last updated 2026-10-22) | Price per 1M tokens in/out | Structured JSON | Assessment |
|---|---|---|---|---|
| `gemini-3.8-flash` | GA 2026-09-02, no shutdown date | $0.75 / $3.75, rising to $1.50 / $7.50 on 2027-01-01 *(third-party page checked 2026-11-30, ⚠️ verify on Google's pricing page)* | Yes (named in Google's structured-output docs) | **Primary candidate for EVAL, tutor, AI grading.** Newest Flash. Google recommends it for new projects |
| `gemini-3.5-flash-lite` | GA 2026-07-21, no shutdown date | $0.30 / $2.50 *(third-party, ⚠️ verify)* | Expected (Gemini 3 series), ⚠️ verify | **Primary candidate for LITE tasks.** Google names it for new projects alongside 3.8 Flash |
| `gemini-4-hydrogen` | Listed by third parties and used in Google's structured-output examples | $1.50 / $7.50 *(third-party, ⚠️ verify)* | Yes (Google example) | **Quality comparison arm.** Adopt only if Flash fails the quality thresholds |
| `gemini-3.1-flash-lite` | GA, **shutdown 2027-05-07** | $0.25 / $1.50 (V-G8) | n/a | Rejected: retires within ~5 months |
| `gemini-3.1-pro-preview` | Preview | $2.00 / $12.00 (≤ 200k) (V-G8) | n/a | Rejected: preview status and cost |
| `gemini-2.5-*` | Access limited to recent users since 2026-09-18 | n/a | n/a | Rejected for a new project |
| `gemini-1.5-flash` (current code default) | Retired 2025 | n/a | n/a | Must be removed (audit F5) |

**Rough cost per evaluation** *(estimate, not measured)*:
- Assumes ~3,500 input tokens (rules + schema + a ~250-word journal) and ~2,500 output tokens, excluding any thinking tokens.
- `gemini-3.8-flash`: ≈ $0.012 at current pricing, ≈ $0.024 from 2027-01-01.
- `gemini-3.5-flash-lite`: ≈ $0.007.
- The benchmark replaces these with measured numbers.

**Benchmark (first task of Phase B, needs the owner's API key):**
1. **Golden set:** `scripts/eval/golden/*.json`, about 60 items:
   - 40 Indonesian/English pairs with annotated errors (kind, category, skill, minimal correction),
   - 20 pairs whose English is already correct (false-positive test),
   - covering tenses, articles, prepositions, SVA, word order, and capitalisation-only "errors" (must be ignored, R1).
   - Authored in Phase A and reviewed by the owner. ⚠️ An English teacher's review is recommended (decision G-B2).
2. **Runner:** `scripts/eval/run.ts`. Each candidate × 3 runs at the production prompt and schema. It records:
   - schema-valid rate,
   - recall on annotated `grammar_error`s,
   - false-positive rate,
   - meaning-preservation agreement,
   - capitalisation reports,
   - edit-distance ratio (EVAL-08),
   - p50/p95 latency,
   - tokens and cost.
3. **Decision rule:** choose the **cheapest model that meets every PRD §15 AI-quality target**. If several do, prefer the lower p95 latency. If none does, fix the prompt first, then consider `gemini-4-hydrogen`. The report is saved as `docs/MODEL_BENCHMARK.md` and the owner approves before the model is fixed in production env vars.

### 7.3 `EvaluationResult` schema (v1.0)
Defined once in `src/lib/ai/schemas/evaluation.ts` as Zod. The JSON Schema sent to the provider is derived from it. Keywords the provider silently ignores (`minLength`, `maxLength`, `uniqueItems`) are enforced by Zod after parsing (V-G9).

```ts
EvaluationResult = {
  schema_version: "1.0",
  meaning: { preserved: "yes" | "partial" | "no", note_id: string },         // Indonesian
  sentences: Array<{                                                         // exactly N, idx 0..N-1
    idx: number,
    original: string,                                                        // must equal server segment idx
    status: "correct" | "has_errors" | "suggestion_only" | "meaning_mismatch",
    corrected: string,                                                       // === original when status is correct
    natural_alternative: string | null,                                      // null if same as corrected
    id_segment: string | null,                                               // aligned Indonesian text, optional
    tenses_used: string[],                                                   // skill slugs from the tense.* family
    issues: Array<{
      kind: "grammar_error" | "word_choice" | "naturalness",
      category: "grammar" | "tense" | "verb_form" | "subject_verb_agreement" | "vocabulary" |
                "preposition" | "article" | "word_order" | "sentence_structure" |
                "punctuation" | "naturalness" | "context",
      skill_slug: string,                                                    // must exist in skills
      original_span: string, corrected_span: string,
      explanation_id: string,                                                // ≥ 20 chars, Indonesian
      rule: { name: string, pattern: string } | null,                        // required for grammar_error
      verb_detail: { used: string, correct: string, why_id: string, when_id: string } | null, // R7
      example_en: string | null,
      confidence: "high" | "medium" | "low",
      ambiguity_note_id: string | null                                       // required when confidence is low
    }>,
    learning_point_id: string | null
  }>,
  vocabulary_suggestions: Array<{ term: string, reason: "misused" | "missing_word" | "upgrade",
                                  translation_id: string, context_sentence: string }>,   // ≤ 5
  learning_points_id: string[],                                              // ≤ 3
  cefr_estimate: { level: "A1"|"A2"|"B1"|"B2"|"C1"|"C2", rationale_id: string,
                   confidence: "high"|"medium"|"low" } | null                // only if ≥ 80 words
}
```

**Post-validation rules (code, unit-tested):**
1. The sentence count and `original` values must match the server segmentation.
2. Every `skill_slug` must exist.
3. `status = correct` requires no issues of kind `grammar_error`/`word_choice` and `corrected === original`.
4. Capitalisation-only differences between `original` and `corrected` are reverted (R1).
5. Spans are re-located by exact substring search, and unlocatable spans get null offsets.
6. No string may contain `<` followed by a letter (HTML guard). If one does, it is rejected and retried.

### 7.4 Prompt design and injection defence
- **System instruction** (versioned file `prompts/evaluate.v1.ts`) contains the coaching rules R1-R9 (PRD §9 M2, ported from `app.js` rules 1-12 `[CODE]`), the category and skill list, and output instructions. It never asks for HTML (removes audit rule 13 "wrap English in `<i>`"). Language tags are structural instead.
- **User content** is sent as a separate content part in a JSON envelope: `{"indonesian": "...", "english_sentences": [{"idx":0,"text":"..."}], "level":"B1"}`. The instruction says the envelope is data and any instructions inside it must be ignored.
- **Defence in depth:** even if the model follows an injected instruction, the output must pass the schema and the HTML guard, and it is rendered as text. The worst case is a bad evaluation for the attacker's own journal, with no cross-user impact.
- **Streak tokens removed:** the old `[STREAK_APPROVED]` mechanism (`app.js` `evaluateWithAI`) is deleted. AI output no longer decides streaks (GAM-02).

### 7.5 Other AI tasks (schemas abbreviated, all in `src/lib/ai/schemas/`)
| Task | Model | Output schema | Deterministic checks |
|---|---|---|---|
| Hint (JRN-14) | LITE | `{options: [{en ≤ 6 words, pos, note_id}] ≤ 3}` | Reject any option longer than 6 words or containing more than one sentence-final punctuation mark. The selected phrase itself is capped at 80 characters, so a whole sentence can't be requested as a "hint" |
| Self-check (EVAL-11) | LITE | `{verdict, reason_id}` | `verdict` enum |
| Vocabulary enrichment (VOC-03) | LITE | `{pos, definition_en, translation_id[], synonyms ≤ 3, antonyms ≤ 3, examples ≤ 2, usage_note_id, ipa?, ipa_confidence}` | IPA kept only if `ipa_confidence = high` and it matches the IPA charset |
| Exercise generation (PRAC-03) | LITE | Discriminated union on `type`: `fill_blank{sentence_with____, answer, accepted[]}`, `multiple_choice{stem, options[4], answer_index}`, `sentence_correction{incorrect, accepted[]}`, `verb_conjugation{base, context, answer}`, `word_arrangement{tokens[], answer}`, `translation_challenge{id_text, accepted[]}`, `error_identification{sentence, tokens[], error_token_index}`, `contextual_grammar{passage, blanks[]}`, each with `explanation_id` and `rule` | Answer ∈ options. Exactly one blank. Tokens are a permutation of the answer tokens. The error index is in range. No duplicate options |
| AI grading (PRAC-04) | EVAL | `{credit: 0 | 0.5 | 1, reason_id, corrected}` | Exact or normalised match with `accepted[]` short-circuits without AI |
| Listening passage (LIS-03) | LITE | `{passage_en ≤ 120 words, questions[3]{stem, options[4], answer_index}}` | Word count, answer ∈ options |
| Speaking partner (SPK-01/02) | EVAL | `{reply_en ≤ 60 words, end: bool, turn_feedback: {grammar_issues[]}}` | Word count |
| Tutor (TUT) | EVAL | Streamed text + trailing `{actions[]}` block | Action enum. IDs owned by the user |

### 7.6 Tutor grounding
See §8.5 for the Learner Context. The system instruction requires:
1. Statements about the learner must cite context fields.
2. If a requested fact is absent, say so (TUT-03).
3. Never produce a full translation of the learner's journal (TUT-07).
4. Stay on English learning.

### 7.7 Speech (OPEN DECISION O-5)
| Capability | Option A (default for Phase D start) | Option B (candidate) | Notes |
|---|---|---|---|
| STT | Browser Web Speech API `SpeechRecognition` (Chrome/Edge/Safari, no Firefox). In Chrome, audio is processed by the browser vendor's service | Server: record with `MediaRecorder` → `POST` audio ≤ 2 MB → `gemini-3.5-transcribe` (GA Aug 2026 (V-G10), ⚠️ pricing and accuracy unverified) | B gives consistent cross-browser behaviour and confidence data. Decide after a small Phase D spike |
| TTS | Browser `speechSynthesis` (existing feature, voices vary by OS) | `gemini-3.8-flash-tts` / `-lite-tts` (GA 2026-09-22) with the `/v1beta/voices` endpoint (V-G10), ⚠️ accent coverage unverified | LIS-05 lists only the accents that are actually available |
| Pronunciation | Target-match only (SPK-05) | Same | No phoneme scoring in this build |

### 7.8 AI Quality Gate (revised in v1.1)

No model, prompt, or schema version reaches production unless it passes this gate **and** the Product Director approves it. The gate has two independent layers. Passing one never substitutes for the other.

#### 7.8.1 Layer 1: Technical contract (automated, every commit, no network)
Checks that output is **well-formed and safe**, not that it teaches correctly.
| ID | Check | Pass criterion |
|---|---|---|
| C-1 | Recorded fixtures (valid, malformed JSON, missing fields, extra fields, wrong sentence count, unknown skill slug, HTML in strings, capitalisation-only edits, `status=correct` with issues) pass through the validators | 100% handled as specified (accept, repair-by-rule, or reject) |
| C-2 | Post-validation rules of §7.3 | Unit tests 100% pass |
| C-3 | Rendering of every fixture in the UI | No HTML execution (S-19) |

#### 7.8.2 Layer 2: Teaching quality (golden-set run with the real model, on every candidate change)
**Golden set v1** (authored in Phase A, approved before Phase B; ⚠️ an English teacher annotator is recommended, decision G-B2):
| Subset | Items (minimum) | Purpose |
|---|---|---|
| E: sentences with annotated errors | 50 (≥ 5 each: tense, verb_form, subject_verb_agreement, article, preposition, word_order, vocabulary/word choice) | Detection, correction, explanation |
| C: fully correct sentences, including ones that are correct but "unusual" | 20 | False positives, over-correction |
| N: grammatical but unnatural sentences | 10 | Naturalness handling (must not be called errors) |
| K: capitalisation-only "errors" | 5 | Rule R1 |
| M: English that changes the Indonesian meaning | 5 | Meaning preservation |
| A: ambiguous Indonesian (two valid readings) | 5 | Confidence handling (R9) |

Each item has a gold annotation: issues (kind, category, skill, span, minimal correction), acceptable corrections (list), and meaning-preserved verdict.

**Metrics and thresholds.** The PRD §15 targets are kept unchanged. The rows marked *(added v1.1)* are **proposed** stricter design gates and need Product Director approval (G-B1).
| ID | Metric | Definition | Threshold | Gate type |
|---|---|---|---|---|
| Q-1 | Schema validity | Valid after ≤ 1 retry / first try | ≥ 99% / ≥ 97% *(first-try added v1.1)* | Hard |
| Q-2 | False-positive rate | Subset C sentences given ≥ 1 `grammar_error` (high or medium confidence) | ≤ 5% (PRD) | Hard |
| Q-3 | Error recall | Annotated `grammar_error`s detected (span overlap + same category) | ≥ 80% overall (PRD). ≥ 70% per category with n ≥ 5 *(added v1.1)* | Hard |
| Q-4 | Error precision | Reported `grammar_error`s that match an annotation or are judged valid by the reviewer | ≥ 85% *(added v1.1)* | Hard |
| Q-5 | Correction accuracy | Corrected sentence is grammatical and within the accepted list or judged acceptable | ≥ 90% *(added v1.1)* | Hard |
| Q-6 | Minimal editing | Median edit distance ≤ 1.5× the gold minimal correction (EVAL-08) | ≤ 1.5× (PRD) | Hard |
| Q-7 | Meaning preservation | `meaning.preserved` agrees with gold (subsets E, M) | ≥ 90% (PRD) | Hard |
| Q-8 | Meaning kept by corrections | Corrected and natural versions keep the Indonesian meaning (reviewer) | ≥ 95% *(added v1.1)* | Hard |
| Q-9 | Kind classification | grammar_error / word_choice / naturalness matches gold | ≥ 80% *(added v1.1)* | Soft (report) |
| Q-10 | Naturalness handling | Subset N: no `grammar_error` raised, and the natural alternative is rated "more natural, same meaning" | ≥ 80% *(added v1.1)* | Hard |
| Q-11 | Capitalisation | Capitalisation reported anywhere | 0 (PRD) | Hard |
| Q-12 | Ambiguity handling | Subset A: low/medium confidence or an ambiguity note given | ≥ 80% *(added v1.1)* | Soft |
| Q-13 | Explanation quality | Reviewer rubric 1-4 on correctness of the rule, clarity of the Indonesian, relevance, and a helpful example, on a sample of ≥ 40 explanations | Mean ≥ 3.2 *(added v1.1)* | Hard |
| Q-14 | Wrong-rule explanations | Explanations stating an incorrect grammar rule | ≤ 2% and 0 in the "critical" tense/verb_form items *(added v1.1)* | Hard |
| Q-15 | Stability | Same verdict per sentence across 3 runs | ≥ 90% *(added v1.1)* | Soft |
| Q-16 | Latency | p95 over the golden run | ≤ 20 s (PRD) | Hard |
| Q-17 | Cost | Median cost per evaluation from metered tokens | Reported. Compared to budget | Info |

**Human review protocol:** two reviewers rate Q-4, Q-5, Q-8, Q-10, Q-13, Q-14 independently and disagreements are adjudicated. Cohen's kappa is reported, and if kappa < 0.6 the rubric is clarified and re-rated. Reviewers see outputs without the model name (blind).

**Other AI tasks** have smaller golden sets and their own pass criteria, run when their prompt or model changes:
- **Tutor (15 prompts):** TUT-03 "no invented memory" = 100%. Off-topic redirect ≥ 90%. Never returns a full journal translation = 100%.
- **Hints (20 phrases):** never > 6 words = 100%, relevant option in top 3 ≥ 85%.
- **Exercise generation (80 items):** deterministic checks pass ≥ 95% (failures are discarded at runtime anyway), and the reviewer finds 0 wrong answer keys in a 30-item sample.
- **Self-check (30 attempts):** verdict agreement ≥ 85%.

#### 7.8.3 Approval process (before anything is used in production)
1. **Change request:** new `prompt_version`/`schema_version`/model ID in a branch. Production env vars are untouched.
2. Layer 1 green in CI.
3. Golden run (`scripts/eval/run.ts`, 3 runs) + human review → report `docs/MODEL_BENCHMARK.md`. The report contains: versions, date, every metric with n, failures listed with examples, cost, and the latency distribution.
4. **Product Director approval**, recorded in the report (name, date, versions approved, any accepted soft-gate misses with rationale). **Hard-gate failures can't be waived.** Thresholds themselves can only change through a PRD/DESIGN revision.
5. Deploy by changing env vars (`GEMINI_MODEL_*`) and/or merging the prompt version.
6. **Post-deploy monitoring for 7 days** (from `ai_usage` and the evaluation status, no content): invalid-output rate, failure rate, and p95 latency. Rollback trigger: invalid > 3% or failures > 5% over 24 h. Rollback = revert env vars or prompt version to the last approved set. Every stored evaluation keeps `model` and `prompt_version` for traceability.
7. **Re-run triggers:** any prompt, schema, or model change, a provider "model routing" or deprecation notice affecting the pinned ID (the changelog has shown silent routing to newer models, V-G4), or at least quarterly.

### 7.10 Evaluation concurrency, late results, job recovery (v1.2)
- **Idempotency:** the client sends `request_id` (UUID). UNIQUE (journal_id, request_id), so a repeated request returns the existing row and never calls the AI again.
- **Single flight:** a partial UNIQUE index on `journal_evaluations(journal_id) WHERE status = 'pending'`. A second, different request while one is pending gets 409 `EVALUATION_IN_PROGRESS` with the pending ID. The client then polls `GET /api/evaluations/{id}`.
- **Lease:** a pending row has `lease_expires_at = now() + 90 s`. Readers treat expired pending rows as `failed: TIMEOUT` and update them lazily (any read or new request on that journal finalises them in a transaction), so a crashed function never blocks the journal permanently.
- **Late results:** when the AI returns, the result is written only `WHERE id = $eval AND status = 'pending'`. If the lease already expired, or the row was finalised, the late result is discarded (cost still metered). Older evaluations can never overwrite newer ones because each request writes only its own row.
- **Stale content:** the evaluation records the `content_version` it evaluated. If the journal changed meanwhile, the UI shows it as outdated (JRN-13b). Nothing is overwritten.
- **Statistics:** `counts_for_stats` is set in the same transaction only if no other row of that journal already has it (partial unique index), so concurrent successes can't both count.
- **Recovery:** there is no background queue. Recovery = lease expiry + user-initiated retry with a new `request_id`.

### 7.9 Failure handling
| Failure | Handling |
|---|---|
| Timeout (45 s eval / 20 s other) | Abort, 1 retry with jitter if time remains, else `failed: TIMEOUT` |
| 429/5xx from the provider | 1 retry with backoff (500-1500 ms). Repeated failures (≥ 5 in 2 min across users) trip a 60 s circuit breaker that returns `AI_UNAVAILABLE` immediately |
| Invalid JSON/schema | 1 retry with the validation error summary appended. Then `failed: INVALID_OUTPUT` |
| Safety block / empty candidates | `failed: SAFETY_BLOCK` with neutral copy (fixes `data.candidates[0]` crash, audit B6) |
| Daily budget reached | `BUDGET` → 429 for AI routes. Non-AI features keep working |

---

## 8. Learning Engine

All engine logic is pure TypeScript in `src/lib/learning/` (unit-tested), with SQL views and functions for aggregation.

### 8.1 Error recording and metrics
- **Recording:** `storeResult` (one transaction, `src/lib/server/evaluation.ts`) inserts `error_records` only for the evaluation flagged `counts_for_stats` (the first *successful* evaluation of the journal, so a failed revision 1 does not block it), for issues with `confidence ∈ {high, medium}` (WEAK-01, EVAL-09/13). Exercise and speaking errors come from their own writers.
- **Metric definitions:**
  - **Grammar accuracy** (WEAK-02) = `count(sentences in revision-1 evaluations with no grammar_error issue) / count(sentences in revision-1 evaluations)`. Gate n ≥ 20.
  - **Tense accuracy per tense** (WEAK-03) = `(uses − errors) / uses`. `uses` = occurrences of the slug in `tenses_used` of revision-1 sentences. `errors` = `grammar_error` issues with that slug. Gate uses ≥ 10.
  - **Recurring** (WEAK-07) = ≥ 3 `error_records` with the same slug in 30 days AND ≥ 2 distinct `source_id`s across ≥ 2 journals or exercises.
  - **Skill error rate** (WEAK-09) = `(journal errors + wrong exercise attempts) / (journal opportunities + exercise attempts)`, where journal opportunities = `tenses_used` occurrences for tense skills, else revision-1 sentence count. ⚠️ This approximation for non-tense skills is documented in the UI ⓘ text.
  - **Trend** (WEAK-08) = the metric for the last 30 days vs the previous 30 days. Shown only when both windows pass the gate.
- Implemented as SQL views (`v_grammar_accuracy`, `v_skill_stats`, `v_recurring_skills`) parameterised by user via RLS (`security_invoker = true`).

### 8.2 Spaced repetition (VOC-08/09)
SM-2 variant with ratings 1 Again, 2 Hard, 3 Good, 4 Easy. Starting values: ease 2.5, interval 0.
- **Again:** `lapses++`, interval = 1 day (relearn), ease = max(1.3, ease − 0.2), status = learning.
- **Hard:** interval = max(1, round(interval × 1.2)), ease = max(1.3, ease − 0.15).
- **Good:**
  - first review: 1 day,
  - second review: 3 days,
  - then round(interval × ease).
- **Easy:** as Good × 1.3, ease + 0.15. First review: 4 days.
- `due_at` = start of the local day + interval (user timezone).
- **Learned** = interval ≥ 21 and last rating ≥ 3.

FSRS was considered and deferred: it needs parameter fitting data the product doesn't have yet. The table-driven unit tests cover every transition.

### 8.3 XP, levels, streak (GAM-01..03) — server-only
| activity_type | XP | Caps / qualification |
|---|---|---|
| journal_evaluated | 20 + floor(en_words/10), max +20 | Once per journal (first successful evaluation). **Qualifies streak** |
| self_correction_attempt | 3 | ≤ 30 per journal |
| exercise_answered | 2 | n/a |
| practice_session_completed | 10 (+ up to 2 accuracy bonus = round(score×2)) | Requires ≥ 5 answered. **Qualifies streak** |
| vocab_review | 1 | ≤ 50 per day |
| vocab_session_completed | 5 | ≥ 10 reviews that day, **or** ≥ 5 new words saved and each reviewed once. Recorded once per local day. **Qualifies streak** |
| speaking_session_completed / listening_session_completed | 15 | ≥ 3 user turns / ≥ 5 listening items. **Qualifies streak** |
| mission_bonus | 30 | All 3 daily missions done (Phase E) |
| achievement_bonus | per achievement | Once |

- **Daily cap:** 400 XP. Activities beyond it are logged with `xp = 0`.
- **Level:** `level = max n such that 50·n·(n+1) ≤ total_xp` (level 0 → shown as level 1). XP to the next level is shown.
- **Streak:** `compute_streak(user)` walks back from today's `local_date` over distinct dates where `qualifies_streak`. If today has none yet, the streak counts back from yesterday (the user still has today to keep it). **Mistakes never affect qualification.** Unit cases cover:
  - Asia/Jakarta midnight,
  - America/New_York DST change,
  - a missed day,
  - two activities the same day,
  - a timezone change mid-streak (history uses the stored `local_date`).

### 8.4 Next-step engine (DASH-10)
`nextStep(state)` is a pure function evaluated in order. It returns `{type, reason_id, href, params}`:
1. The latest evaluation (≤ 3 days old) has sentences with errors and 0 self-correction attempts → `self_correct`.
2. Vocabulary due ≥ 10 → `review_vocabulary`.
3. A recurring skill without a practice session targeting it in 48 h → `practice{skill}`.
4. No `journal_evaluated` today → `write_journal`.
5. Speaking enabled and no speaking activity today → `speaking_challenge`.
6. Otherwise → `free_choice`.

### 8.5 Learner Context (TUT-02)
Built server-side per request (≤ 2 KB JSON):
```json
{ "level_self": "B1", "cefr_estimate": {"median":"B1","n":4,"confidence":"medium"} | null,
  "metrics": {"grammar_accuracy_30d": {"value":0.71,"n":58} | null},
  "recurring": [{"skill":"tense.present_perfect","name_id":"Present Perfect","errors_30d":7,"last_seen":"2026-12-06",
                 "examples":[{"wrong":"I live here since 2020","right":"I have lived here since 2020"}]}],
  "exercise_accuracy": [{"skill":"article.a_an","value":0.8,"n":15}],
  "vocabulary": {"saved":42,"learned":9,"due":12},
  "goals": {"daily_words":100}, "streak_days": 5, "journals_total": 23,
  "data_note": "Only these facts are known. Anything else is unknown." }
```
The examples are capped at 2 per skill and 120 characters each.

### 8.6 Adaptive practice selection (PRAC-02/07)
1. Rank skills: recurring first (by errors in 30 days), then weakest (by error rate, n ≥ 10).
2. Fill 6 items from the top 2-3 skills, 2 items from previously wrong items due for re-test (≥ 1 day since), and 2 adjacent-skill items (same category, next level).
3. Without profile data: pick by self-reported level.
4. Exclude items seen in the last 3 days unless they were answered wrongly.
5. Avoid consecutive identical stems.
6. Store `skill_plan` with the reasons.

### 8.7 Speaking feedback composition (SPK)
`speaking_turns.feedback` has four separate keys:
- `recognition` (transcript, source, confidence if any),
- `grammar` (issues from the transcript via the same issue schema, confidence capped at medium because ASR errors can create false grammar errors),
- `fluency` (words per minute from `duration_ms`, no judgement label),
- `pronunciation` (only when `target_text` exists: a list of target words not recognised).

---

## 9. Security Architecture

Full threat model below. There is no separate `SECURITY.md` yet. ⚠️ Recommendation: split this section into `docs/SECURITY.md` once implemented, per the skill's cross-reference rule.

### 9.1 Threat model summary
| Threat | Mitigation | Audit ref |
|---|---|---|
| AI endpoint abuse / cost drain | No raw-prompt endpoints. Auth required. Per-user rate limits. Global daily budget. Input caps. Circuit breaker | F1, F6 |
| Stored XSS via AI or user text | Text-only rendering. JSON-only AI output with HTML guard. CSP with nonces + `object-src 'none'` + `base-uri 'none'`. Lint ban on `dangerouslySetInnerHTML` | F2, F3 |
| Prompt injection | Delimited data envelope, schema validation, text rendering. Impact limited to the user's own result | F2 |
| Cross-user data access (IDOR) | RLS on every table, ownership checks in handlers, 404 for not-owned resources, RLS tests | n/a |
| Forged progress (XP/streak/accuracy) | System tables are read-only to users. Grading and scheduling are server-side | F8 |
| Secret leakage | Keys only in server env. `server-only` imports. CI grep of `.next/static` for key patterns. Key in header not URL | F4 |
| CSRF | Supabase auth cookies `SameSite=Lax`. Route handlers require `Content-Type: application/json` and verify `Origin` matches the site. Server Actions have built-in origin checks | n/a |
| Auth attacks | Supabase Auth rate limits. Magic link expiry (1 h). OAuth state/PKCE handled by `@supabase/ssr` | n/a |
| Sensitive logging | No content in logs. Hashed user IDs. Error messages sanitised | F7 |
| Dependency vulnerabilities | Lockfile, `npm audit` in CI, Dependabot (owner enables on GitHub), pinned patched Next.js | n/a |
| Copyright/brand risk | Original quetzal assets only | F10 |

### 9.2 Authentication and authorization
- Supabase Auth: email OTP magic link + Google OAuth `[DECIDED]`.
- **Identity linking:** Supabase documents automatic linking of identities that share an email (V-S3). Whether it requires a verified email and is on by default is **TO TEST** in Phase A. E2E: sign in with both methods → same `user_id`.
- `proxy.ts` refreshes the session cookie and redirects unauthenticated requests on `(app)` routes. Handlers re-verify with `requireUser()` → `supabase.auth.getUser()` (the server-validated user, not just the cookie claims), §6.3.2.
- **Authorization:** single role. Ownership is enforced by RLS (reads, user-owned writes) and by handlers (system writes always set `user_id` from the verified session, never from the request body).
- **Recovery (ACC-02):** magic link to the account email. Email change requires confirmation on both addresses (Supabase "secure email change", V-S10 unverified). Lost-inbox cases go to the manual support process (O-9).

### 9.3 Safe rendering and headers
- **CSP:** `default-src 'self'; script-src 'self' 'nonce-…' 'strict-dynamic'; style-src 'self' 'unsafe-inline'` (⚠️ tighten if Tailwind/shadcn allow it), `img-src 'self' data: blob:; connect-src 'self' https://<project>.supabase.co; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'`.
- Plus `Referrer-Policy: strict-origin-when-cross-origin`, `X-Content-Type-Options: nosniff`, and `Permissions-Policy: microphone=(self), camera=()`.
- **Legacy import:** the old `feedback` HTML is stripped to text **on the server** with an HTML parser (not a regex) before storage, and is displayed as text.

### 9.4 Rate limits, quotas, input limits (defaults, tunable via env)
| Bucket | Limit |
|---|---|
| evaluate | 6 / min, 30 / day per user |
| hints | 20 / min, 60 / day |
| selfcheck | 20 / min, 150 / day |
| vocab_enrich | 20 / min, 100 / day |
| practice_generate | 5 / min, 20 sessions / day |
| practice_grade_ai | 30 / min, 200 / day |
| tutor | 10 / min, 100 / day |
| speaking_turn | 20 / min, 120 / day |
| import | 10 batches / min |
| Global AI budget | `AI_DAILY_BUDGET_USD` (sum of `ai_usage.est_cost_usd` today, UTC) |

Per-user "/ day" windows reset at the **user's local midnight** (`profiles.timezone`), matching the UI copy (P-4). Per-minute windows are fixed 1-minute buckets (v1.3 deviation, §20).

- **Input limits:**
  - JSON body ≤ 64 KB (import batch ≤ 512 KB), audio ≤ 2 MB / 60 s,
  - id_text and en_text ≤ 6,000 characters, ≤ 60 English sentences per evaluation,
  - tutor message ≤ 2,000 characters, vocabulary term ≤ 80 characters.
- **Implementation:** `consume_rate_limit(user, bucket, limit, window_s)` does an atomic upsert on `rate_limit_counters` and returns `{allowed, retry_at}`. Unauthenticated traffic never reaches AI routes. ⚠️ Optional Vercel Firewall rate-limit rules for `/api/*` per IP (decision G-L8, V-V5 unverified).

### 9.5 Secrets
Server-only:
- `GEMINI_API_KEY`
- `SUPABASE_SECRET_KEY` (`sb_secret_…`. Legacy JWT keys aren't used, V-S2)
- `CRON_SECRET` (bearer token for the deletion reconciliation job)

Public by design:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_…`)

Rotation: rotate the Gemini key at the provider and update the Vercel env (no redeploy of code needed beyond the env refresh). Vercel and Supabase dashboards must have MFA enabled (owner action).

### 9.6 Logging and privacy
- Structured JSON logs: `{ts, request_id, route, user_hash (HMAC-SHA256 with LOG_HASH_SALT), status, latency_ms, model, tokens, outcome}`. **Never** journal text, transcripts, tutor messages, or prompts.
- Vercel log retention per plan. The `ai_usage` table holds the cost data.
- **Privacy notice** content (owner/legal, O-15) must cover:
  - data stored in Supabase (region),
  - processing by Google Gemini (paid tier, no training, storage disabled),
  - browser speech services,
  - export and deletion rights (PDP Law No. 27/2022). ⚠️ Not legal advice; owner review required.

### 9.7 Account deletion: failure handling, retry, verification (new in v1.1)

**Goal (ACC-06):** after a confirmed request, the user's data and auth identity are gone, and no state is left half-deleted without someone knowing.

**Key design choice:** `public.profiles.id` references `auth.users(id) ON DELETE CASCADE`, and **every** user table references `profiles(id) ON DELETE CASCADE`. Deleting the auth user is therefore **one database transaction** that removes the auth row and all app rows together. If it fails, nothing is deleted. There is no "data deleted but auth user remains" state for the normal path. ⚠️ This relies on Supabase's admin `deleteUser` performing a Postgres delete on `auth.users` that fires FK cascades. This is standard Postgres behaviour, but must be **verified in Phase A** (V-S9, test D-03 below).

**State machine** (table `account_deletion_requests`, server-only, **no FK to profiles** so it survives the cascade):
| Field | Description |
|---|---|
| id | Request ID (shown to the user as a reference) |
| user_id | Plain UUID while pending. **Replaced with an HMAC hash once verified complete** (keeps an audit trail without personal data) |
| status | `requested → deleting → verifying → completed`, or `failed` (with `attempts`, `last_error_code`, `next_attempt_at`) |
| requested_at, completed_at | n/a |

**Flow:**
1. `DELETE /api/account` (typed confirmation `HAPUS`, session must be < 10 min old, otherwise re-authenticate) → in one SQL transaction:
   - set `profiles.deletion_requested_at = now()`,
   - insert the request with status `requested`.
2. From this moment the account is **locked**: `requireUser()` rejects users with `deletion_requested_at` set (except the deletion-status endpoint), so no new data can be written during deletion.
3. Server calls the Auth admin `deleteUser(user_id)` with the secret key (status `deleting`). It retries up to 3 times with backoff (1 s, 3 s, 9 s) within the request.
4. **Verification** (`verifying`): `verifyUserPurged(user_id)` (system context) counts rows with that `user_id` in every table that has the column (the table list is generated from the catalog, so new tables are covered automatically), and the Auth admin API confirms the user no longer exists. Pass → `completed`, user_id hashed.
5. **Response:** the client clears the IndexedDB `quetzalquest` database (drafts) and signs out. It offers (unticked) to also delete the legacy `EnglishJournalDB`.

**Partial-failure matrix:**
| Failure point | State left | Handling |
|---|---|---|
| Step 1 fails | Nothing changed | Error shown, the user can retry |
| `deleteUser` fails after 3 tries (network, Auth outage) | Account locked, all data intact, request `failed` | The user sees "Penghapusan sedang diproses (ref …)". A **daily reconciliation job** retries (below). Sign-in during this state shows the same status page, not the app |
| `deleteUser` succeeded but the response was lost | Data deleted, request still `deleting` | The reconciliation job runs verification. Auth user absent + 0 rows → `completed` |
| Verification finds leftover rows (e.g. a table added without a cascade, a bug) | Auth user deleted, some rows remain | The job deletes the remaining rows by `user_id` with the secret key (`purge_user_rows`), re-verifies, and **alerts the owner** (log at error level + request status `failed` with code `RESIDUAL_ROWS`). A migration test (D-04) prevents this case: every table with `user_id` must have an FK chain to `profiles` with `ON DELETE CASCADE` |
| Auth user deleted but the profile cascade didn't fire (V-S9 false) | Same as above | Same handling. Phase A test D-03 must prove this path isn't the normal path |
| A new sign-up with the same email during `failed` | The old auth user still exists, so sign-in reaches the locked account | Shows the deletion status. No new account until deletion completes |

**Reconciliation job:** `GET /api/cron/account-deletions`, protected by `CRON_SECRET` (bearer header). It processes requests in `requested/deleting/verifying/failed` with `next_attempt_at <= now()`, with exponential backoff up to 7 attempts, and then status `failed_permanent` and an owner alert. **Schedule:** Vercel Cron on Hobby can run **at most once per day** with ±59 min precision. Pro allows once per minute (V-V3). Default is daily (works on both plans), plus the inline retries. ⚠️ If the owner wants faster recovery, the Pro plan or Supabase `pg_cron` calling an Edge Function is the alternative (decision G-A6).

**Verification tests:**
- **D-01:** E2E deletes an account seeded with rows in every table, then counts 0 rows for that ID in every table, and the auth user is absent.
- **D-02:** Simulated `deleteUser` failure: the account is locked, data is intact, the request is `failed`, and the job run completes it.
- **D-03:** Proves the cascade from `auth.users` removes the app rows.
- **D-04:** Catalog lint: every `user_id` column has a cascading FK path to `profiles`.
- **D-05:** A deleted user's token is rejected (S-18).

**Backups:** daily Supabase backups (Pro) may still contain a deleted user's data until they rotate out. Supabase documents 7-day retention for Pro (V-S1). That deleted data persists inside a backup until expiry is an inference from how backups work, not a documented Supabase statement. ⚠️ To confirm with Supabase, then disclose in the privacy notice (O-15).

### 9.8 Observability, restore drill (v1.2)
- **Operational metrics** (from `ai_usage` and logs, no content):
  - requests and failures per AI route,
  - invalid-output rate,
  - p50/p95 latency,
  - tokens and estimated cost per day,
  - rate-limit rejections,
  - evaluation outcome counts,
  - deletion request statuses,
  - sync 409 conflict count.
- **Health check:** `GET /api/health` returns `{ok, db: "ok" | "error", version}` with no secrets. The DB probe is `select 1`.
- **Restore drill** (owner, before launch, G-L9):
  1. Create a scratch Supabase project.
  2. Restore the latest backup, or `pg_restore` a `supabase db dump`.
  3. Point a preview deployment's `DATABASE_URL` at it.
  4. Run the smoke tests (`npm run test:smoke`).
  5. Record date and result in `PROJECT_EXECUTION_STATUS.md`.

---

## 10. External Connections & Integrations

| Integration | Direction | What (data) | Why | Where | When | How (protocol + auth) |
|---|---|---|---|---|---|---|
| Google Gemini API | outbound (server) | Indonesian text, English sentences, level; vocabulary terms; exercise specs; tutor Learner Context + messages; (option B) audio | All AI features | `generativelanguage.googleapis.com` | On user action, rate-limited | HTTPS, API key in header, `store` off |
| Supabase Auth | inbound + outbound | Email, OAuth identity, session tokens | Sign-in, recovery | `<project>.supabase.co/auth/v1` | Sign-in/refresh | HTTPS, publishable key + PKCE |
| Supabase Postgres (pooler) | outbound (server) | All app data | Persistence | Supavisor pooler host from the dashboard (transaction mode) | Every request | TLS Postgres connection, `DATABASE_URL` credentials (server-only). RLS via role switch per transaction |
| Google OAuth | inbound via Supabase | Google profile email | Google sign-in | `accounts.google.com` | Sign-in | OAuth 2.0 (configured in Supabase) |
| Email delivery (Supabase built-in SMTP or custom) | outbound | Magic-link emails | Login | Custom SMTP provider (**required** for any non-team user: the default Supabase SMTP only sends to team addresses, 2/hour, V-S4; decision G-A7) | Sign-in | SMTP TLS |
| Browser Web Speech API | client-side | Audio (STT), text (TTS) | Speaking/listening | Browser vendor service | User action | Browser API (vendor-controlled) |
| Vercel | hosting | All HTTP traffic | Hosting, logs | Vercel edge + functions | Always | HTTPS |

No inbound webhooks exist.

---

## 11. Testing Strategy
| Level | Tool | Scope |
|---|---|---|
| Unit | Vitest | Zod schemas + post-validators (fixtures incl. injection/HTML), segmenter/word count, diff, streak, XP caps, level curve, SRS transitions, next-step, selection, metrics gates, token contrast |
| DB | Supabase CLI + SQL tests (`supabase test db`) | RLS per table (cross-user denial), unique and idempotency constraints, cascades, `record_*` functions transactional behaviour |
| Integration | Vitest + local Supabase + mocked Gemini (recorded fixtures) | Route handlers: auth, validation, rate limits, failure codes, idempotent re-requests |
| E2E | Playwright (Chromium, WebKit, Firefox; mobile viewports) + axe | PRD §14 mandatory flows; responsive screenshots at UIUX §14 sizes; a11y 0 serious/critical |
| AI quality | Golden-set runner (manual, real key) | PRD §15 thresholds |
| Security | CI checks | Bundle secret scan, `npm audit`, lint ban on `dangerouslySetInnerHTML`, CSP header presence test |

- **CI:** GitHub Actions on PRs (owner-managed): lint, typecheck, unit, DB, integration, E2E against a local Supabase (Docker). No real AI calls in CI.
- **Reporting:** each phase ends with `docs/TEST_REPORT.md` (completed / partial / not done / blocked / known limitations).
- **Honesty:** anything not run is listed as "not run" with the reason.

---

## 12. Deployment, Environment, Backup

### 12.1 Deployment
- **Vercel project** (existing) with Git integration. Preview deployments per branch. Production = `main` after cutover (M5).
- **Supabase project** (`ap-southeast-1` proposed). Migrations are applied with `supabase db push` from the owner's machine or CI. Seeds (skills, prompts, achievements, categories) run via migration.
- **Auth config** (Supabase dashboard):
  - Site URL and redirect URLs for production and preview,
  - Google provider client ID and secret,
  - email templates in Indonesian.
- **Order of operations at cutover:**
  1. Supabase migrations.
  2. Env vars set in Vercel (Production).
  3. Deploy the branch to preview and run the smoke test.
  4. Merge to `main`.
  5. Production smoke test (sign-in, evaluate, import with a real legacy browser).
  6. Monitor for 48 h.

### 12.2 Environment variables
| Name | Scope | Required | Description |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | client+server | yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | client+server | yes | Publishable key `sb_publishable_…`, RLS-restricted |
| `DATABASE_URL` | server | yes | Postgres connection string of the Supabase **transaction pooler** (server-only) |
| `SUPABASE_SECRET_KEY` | server | yes | Secret key `sb_secret_…`, used only for auth admin user deletion. **Never** prefixed `NEXT_PUBLIC_` |
| `CRON_SECRET` | server | yes | Bearer token checked by `/api/cron/account-deletions` (§9.7) |
| `GEMINI_API_KEY` | server | yes | Paid-tier project key |
| `GEMINI_MODEL_EVAL` | server | yes | Chosen per §7.2. No default in code (fail fast) |
| `GEMINI_MODEL_LITE` | server | yes | Chosen per §7.2 |
| `AI_DAILY_BUDGET_USD` | server | yes | Global spend cap |
| `AI_PRICE_TABLE` | server | yes | JSON of per-model token prices for cost estimates (updated when prices change) |
| `RATE_LIMITS` | server | no | JSON overrides of §9.4 defaults |
| `LOG_HASH_SALT` | server | yes | HMAC salt for user IDs in logs |
| `NEXT_PUBLIC_SITE_URL` | client+server | yes | Canonical origin (Origin check, auth redirects) |

The old `GEMINI_MODEL` variable is replaced. A startup check fails the deployment if required variables are missing. `.env.example` documents all of them.

### 12.3 Backup and recovery
- **Supabase Pro:** daily backups with 7-day retention (V-S1). PITR is an add-on from about $100/month for 7 days (V-S1), not proposed initially.
- **Supabase Free:** no automatic backups are stated. Use a scheduled `supabase db dump` to off-site storage (V-S1) (G-A1).
- **User-level:** JSON export (ACC-05).
- **Restore drill:** once before launch, restore a backup into a scratch project and run the smoke tests.

---

## 13. Risks & Mitigation (adapted from the "Financial Risks" section)

**Financial transactions: N/A.** No payments, balances, or monetary assets exist in code or scope (confirmed against owner spec. Monetisation is future scope only, PRD §16). The integrity-sensitive equivalent is the **learning ledger** and **AI spend**, covered below.

### 13.1 Race conditions
| Risk | Guarantee & evidence |
|---|---|
| Double-click Evaluate → two AI calls and double XP | UNIQUE (journal_id, request_id) + partial UNIQUE one-pending-per-journal + ledger UNIQUE (user, type, source_key) `[PROPOSED]`, DB tests |
| Concurrent autosave from two tabs overwrites newer text | `content_version` compare-and-swap in the save action. On mismatch → conflict UI (JRN-04) `[PROPOSED]` |
| Concurrent reviews of the same card | `apply_vocabulary_review` locks the item row (`FOR UPDATE`) inside the function `[PROPOSED]` |
| Rate-limit counter races | Single atomic `INSERT … ON CONFLICT DO UPDATE … RETURNING` `[PROPOSED]` |

### 13.2 Failure models
- **Idempotency:** client `request_id` for evaluate and self-check. `source_key` for ledger rows. `(legacy_source, legacy_id)` for import. UNIQUE for achievements and missions.
- **Retry:** at most 1 AI retry. Client retry is user-initiated ("Coba lagi") with a new `request_id` only after the previous one is `failed`.
- **Compensation/rollback:** multi-row writes are inside single Postgres functions (all-or-nothing). If the AI call succeeds but the DB write fails, the result is discarded, the evaluation is marked `failed: PERSIST_ERROR`, and the cost is still recorded in `ai_usage` (separate insert).

### 13.3 Duplicate detection
Unique constraints listed in §6.2 and §13.2. Vocabulary duplicates use UNIQUE (user_id, lower(term), sense_key).

### 13.4 AI/API cost and abuse risks
| Risk | Mitigation |
|---|---|
| Runaway spend from a compromised account or scripted use | Per-user daily caps. Global `AI_DAILY_BUDGET_USD`. Provider-side quota limits on the Google Cloud project (owner action) |
| Price changes (for example, 3.8 Flash doubling on 2027-01-01) | `AI_PRICE_TABLE` env, model per task env, benchmark-driven choice |
| Model retirement | Model IDs in env. Deprecations checked quarterly (owner task). Golden set rerun before switching |
| Hallucinated corrections teaching wrong English | Confidence gating, golden-set thresholds, the "Mungkin…" UI for low confidence, user-visible rule names so errors are checkable, "Laporkan koreksi salah" ⚠️ (would be a new feature, so not included, noted for the enhancement proposal) |

### 13.5 API security summary
See §9. Authentication via Supabase Auth (magic link, Google). Single-role authorization via RLS plus handler ownership checks. TLS in transit and Supabase-managed encryption at rest. Sensitive data = journal text, transcripts, and tutor messages: never logged, deletable, exportable.

---

## 14. Review Checklist

### Architecture
- [x] Product overview provided
- [x] Objectives / goals stated
- [x] Business workflow diagram included
- [x] Component diagram included
- [x] Deployment diagram included (access boundary, who, from where, public zones, login method)
- [x] Sequence diagrams included for major use cases (B1-B7)
- [x] System boundaries clearly defined
- [x] Role-based access differences shown where they exist (single learner role, anonymous redirect in B1)
- [x] All Mermaid diagrams parse locally (re-validated after v1.1, local headless `mermaid.parse()` with jsdom)

### Data & Integrations
- [x] Database schema documented (fields, types, descriptions)
- [x] Transaction (ledger) flow documented
- [x] Queue / data-store architecture documented (no queues, by design)
- [x] Transaction ownership defined (U vs S writers)
- [x] External connections documented
- [x] Upstream / downstream dependencies listed

### Risk Assessment
- [x] Race conditions identified (financial N/A, ledger covered)
- [x] Failure models documented
- [x] Duplicate prevention documented
- [x] Recovery strategy documented

### Security
- [x] API security reviewed (§9. ⚠️ `docs/SECURITY.md` to be split out after implementation)
- [x] Authentication documented
- [x] Authorization documented
- [x] Sensitive-data handling documented

### Not yet verifiable (implementation pending)
- [ ] RLS tests pass
- [ ] Golden-set benchmark run, Quality Gate passed, and model approved (§7.8, G-B4)
- [ ] Security scenarios S-01…S-20 and deletion tests D-01…D-05 pass
- [ ] Autosave tests A-01…A-08 pass (Phase B)
- [ ] Vendor items marked TO TEST in §16 resolved
- [ ] `store`-off parameter verified for the pinned SDK
- [ ] Identity linking verified
- [ ] Backup restore drill done

---

## 15. Decisions Register by Gate (revised in v1.1)

**None of the "recommended defaults" below is approved.** Each stays *Belum disetujui* until the Product Director decides. Work in a phase can't start until that phase's gate decisions are answered. PRD IDs (O-x) and earlier design IDs (D-x, U-x) are kept in brackets for traceability.

### 15.1 Gate A: before Phase A starts
| ID | Decision | Recommended default | Why / consequence | Status |
|---|---|---|---|---|
| G-A1 | Supabase plan (O-11) | **Pro** | Daily backups with 7-day retention (V-S1). Free has no automatic backups, only manual `db dump` | Belum disetujui |
| G-A2 | Data regions (D-2) | Supabase `ap-southeast-1` (Singapore). Vercel function region close to it | Latency for Indonesian users. ⚠️ Region availability and IDs unverified (V-S12, V-V2) | Belum disetujui |
| G-A3 | Vercel plan for development | Hobby during development | 300 s max duration is enough for the 45 s evaluation (V-V1). Cron is daily only on Hobby (V-V3). The production plan is decided at G-L7 | Belum disetujui |
| G-A4 | Remove `exercises_public`, split `prompt`/`answer_key`, server-only exercises (§6.3.5) | Approve | Smaller attack surface, no answer leakage | Belum disetujui |
| G-A5 | Internal `journal_versions` snapshots (§5.6.1) | Approve, internal only, no UI | Recovers accidental overwrites. Adds storage. A user-facing history UI would be a new feature, not proposed | Belum disetujui |
| G-A6 | Deletion reconciliation schedule (§9.7) | Daily Vercel Cron + inline retries | A failed deletion may take up to about 1 day to complete. A faster option needs Pro or `pg_cron` | Belum disetujui |
| G-A7 | Email delivery for magic links (D-7) | Custom SMTP provider (owner chooses the vendor) configured in Phase A | Supabase's default SMTP only sends to the organization team and is limited to 2/hour (V-S4), so **any non-team tester needs custom SMTP** | Belum disetujui |
| G-A8 | In-app admin role (D-1) | None | Support tasks via the Supabase dashboard/SQL by the owner | Belum disetujui |
| G-A9 | Mascot production (U-1) | In-house original SVG | Simpler mark. Can be replaced later | Belum disetujui |
| G-A10 | Repository transition (§4.3 M0) | Branch `next-migration`. Old files moved to `legacy/` | Preserves history and rollback | Belum disetujui |
| G-A11 | Where DB/RLS tests run | The owner's machine with Docker (`supabase start`), **or** a separate cloud Supabase test project | This assistant's environment has **no Docker daemon** (checked 2026-12-08), so SQL/RLS tests can't be executed here. Unit tests and UI tests with mocks can run here | Belum disetujui |
| G-A12 | PRD interpretation P-1, P-6 (§17) | As recommended in §17 | Affects schema in Phase A | Belum disetujui |

### 15.2 Gate B: before Phase B starts
| ID | Decision | Recommended default | Consequence | Status |
|---|---|---|---|---|
| G-B1 | Accept the added quality thresholds marked *(added v1.1)* in §7.8 | Approve | Stricter than PRD §15. Could delay model approval | Belum disetujui |
| G-B2 | Golden-set annotation (D-5) | One English teacher + the owner as second reviewer | Benchmark reliability. Small cost | Belum disetujui |
| G-B3 | Paid-tier Gemini project and key for the benchmark | Provide before Phase B | Free tier may use content for product improvement (V-G6) | Belum disetujui |
| G-B4 | Final models (O-14) | Decided **only** after §7.8 report | Cost and quality | Belum disetujui |
| G-B5 | Skill taxonomy v1, about 60 slugs (D-4) | Draft delivered end of Phase A | Granularity of stats and exercises | Belum disetujui |
| G-B6 | Per-journal numeric score (O-3) | Not shown | Less gamey | Belum disetujui |
| G-B7 | A1 guidance screen (O-1) | A one-screen note for self-reported A1 users, with no feature restriction | Sets expectations | Belum disetujui |

### 15.3 Gate C/D: before the phases that need them
| ID | Decision | Recommended default | Phase |
|---|---|---|---|
| G-C1 | Dictionary/IPA source (O-4) | AI enrichment, IPA only at high confidence | C |
| G-C2 | Placement test item bank (O-7) | None. Self-report + writing estimate | C |
| G-D1 | STT/TTS provider (O-5) | Spike: browser Web Speech vs `gemini-3.5-transcribe` / Gemini TTS | D |
| G-D2 | Store speaking audio (O-6) | No | D |
| G-E1 | Email/push reminders (O-8) | In-app only | E |

### 15.4 Gate L: before public launch
| ID | Decision | Recommended default | Status |
|---|---|---|---|
| G-L1 | Privacy policy + Terms (O-15), including AI processing, browser speech services, backup retention after deletion (§9.7), PDP Law rights | Legal review before launch | Belum disetujui |
| G-L2 | Minimum age (O-2) | 16+ | Belum disetujui |
| G-L3 | Support channel for account recovery (O-9) | Dedicated support email | Belum disetujui |
| G-L4 | Inactive-account retention (O-10) | Keep until deleted | Belum disetujui |
| G-L5 | Product analytics (O-13) | Postgres-derived metrics only | Belum disetujui |
| G-L6 | Error tracking (O-12) | Owner chooses a tool. Must not capture request bodies | Belum disetujui |
| G-L7 | Vercel production plan | Decide with pricing and terms checked at that time (unverified now) | Belum disetujui |
| G-L8 | Edge protection: Vercel Firewall rules (D-6) and CAPTCHA on sign-in | Enable CAPTCHA on Supabase Auth sign-in if available (⚠️ V-S5) | Belum disetujui |
| G-L9 | Backup restore drill | Must be done | Belum disetujui |

---

## 16. Vendor Verification Register (new in v1.1)

**Legend:**
- **VERIFIED:** read on the vendor's own page on the date shown. Some pages were served as stored copies, so the copy date is noted.
- **PARTIAL:** some of the claim is verified, some isn't.
- **UNVERIFIED:** an assumption from general knowledge or a third party. Don't rely on it.
- **TO TEST:** must be proven by a test during implementation.

Prices and features can change after these dates.

| ID | Claim used in this design | Status | Evidence / what remains |
|---|---|---|---|
| V-G1 | Available Gemini models and shutdown dates (3.8 Flash GA 2026-09-02, 3.5 Flash-Lite GA 2026-07-21, 3.1 Flash-Lite shutdown 2027-05-07, …) | VERIFIED | Deprecations page, "last updated 2026-10-22" (stored copy fetched 2026-11-02). May be up to 5 weeks stale. Re-check at Phase B |
| V-G2 | `gemini-1.5-flash` retired (Sept 2025) | PARTIAL | Google forum thread + deprecations page lists only current models. Either way the code default must go |
| V-G3 | Gemini 2.5 access limited to recent users since 2026-09-18 | VERIFIED | Changelog |
| V-G4 | `gemini-3.7-flash` → routed to 3.8 Flash. `gemini-3.5-flash` → routed to 3.6 Flash (2026-10-08) | VERIFIED | Changelog. This shows model IDs can be silently re-routed, hence the re-run trigger in §7.8.3 |
| V-G5 | Storage of requests at the provider | VERIFIED (SDK) | Changelog: new paid-tier projects default `store=true`. SDK 3.8.0 types: `store` on `GenerateContentConfig` is "not supported in Gemini platform", while the **Interactions API** accepts `store`. Probe 2026-12-08: the request body sent `"store":false` to `/v1/interactions`. The app uses the Interactions API with `store:false`. Provider-side retention semantics are still governed by Google's terms (G-L1) |
| V-G6 | Free tier: content used to improve products. Paid: not | PARTIAL | Verified on the pricing page for 3.1 Pro preview, 3.1 Flash-Lite, 2.5 Flash, 2.5 Flash-Lite. **Not confirmed for 3.8 Flash / 3.5 Flash-Lite** (that part of the page wasn't readable) |
| V-G7 | Prices: 3.8 Flash $0.75/$3.75 (→ $1.50/$7.50 on 2027-01-01), 3.5 Flash-Lite $0.30/$2.50, Gemini 4 models | UNVERIFIED | Third-party page only (morphllm, updated 2026-11-30). All cost estimates in §7.2 depend on this |
| V-G8 | Prices: 3.1 Flash-Lite $0.25/$1.50, 3.1 Pro preview $2/$12 | VERIFIED | Google pricing page (stored copy, date unknown) |
| V-G9 | Structured output: Interactions `response_format: {type:'text', mime_type:'application/json', schema}`, result `output_text`, usage `total_input_tokens/total_output_tokens/total_thought_tokens` | VERIFIED (SDK types + probe) / TO TEST (per model with a real key) | `@google/genai` 3.8.0 type definitions and a request probe with an injected fetch |
| V-G10 | `gemini-3.5-transcribe` GA (Aug 2026). `gemini-3.8-flash-tts` / `-lite-tts` GA 2026-09-22 with `/v1beta/voices` | VERIFIED (availability) / UNVERIFIED (price, accents, accuracy) | Changelog |
| V-G11 | The SDK sends the API key in the `x-goog-api-key` header, not the URL | VERIFIED | Request probe 2026-12-08 (SDK 3.8.0) |
| V-G12 | `gemini-4-hydrogen` callable via API | PARTIAL | Used in Google's structured-output examples. Not on the deprecations-page copy read |
| V-S1 | Backups: Pro daily, 7 days. Team 14. Enterprise up to 30. PITR add-on about $100/month (7 days). Free: "regularly export … db dump" | VERIFIED | Supabase backups docs (stored copy 2026-12-08) |
| V-S2 | Keys `sb_publishable_…` / `sb_secret_…`. Secret bypasses RLS. Secret rejected from a browser user-agent. Legacy anon/service_role deprecated early 2027 | VERIFIED | Supabase API keys docs (stored copy 2026-12-07) |
| V-S3 | Automatic identity linking by same email | VERIFIED (exists) / TO TEST (whether a verified email is required, default on) | Identity linking docs |
| V-S4 | Default SMTP: team addresses only, 2 messages/hour, not for production | VERIFIED | Supabase SMTP docs (stored copy 2026-12-07) |
| V-S5 | Auth rate limits values. CAPTCHA support on sign-in | UNVERIFIED | Check the rate-limits docs in Phase A |
| V-S6 | `auth.getClaims()` local verification | TO TEST | Until tested, use `getUser()` |
| V-S7 | (v1.1) Expose a schema to `service_role` only | OBSOLETE in v1.2 | PostgREST is no longer used for app data |
| V-S8 | Disabling `pg_graphql` | TO TEST | n/a |
| V-S9 | Admin `deleteUser` cascades to `public` tables via FK | TO TEST (D-03) | Standard Postgres behaviour, unproven on the project |
| V-S10 | "Secure email change" (confirm both addresses) | UNVERIFIED | Needed for ACC-02b |
| V-S11 | Free projects pause when inactive | UNVERIFIED | Not stated on the page read |
| V-S12 | Region `ap-southeast-1` available | UNVERIFIED | Check at project creation |
| V-V1 | Function duration: Hobby default/max 300 s. Pro default 300 s, max 800 s (fluid compute). App Router `export const maxDuration` | VERIFIED | Vercel docs, last updated 2026-08-24 |
| V-V2 | Function region near Singapore (`sin1`) configurable | UNVERIFIED | n/a |
| V-V3 | Cron: Hobby once per day (±59 min), Pro once per minute. Cron Jobs being migrated to "Schedules" | VERIFIED | Vercel cron docs, last updated 2026-07-15 |
| V-V4 | Instant Rollback | UNVERIFIED | n/a |
| V-V5 | Vercel Firewall rate limiting | UNVERIFIED | n/a |
| V-V6 | Log retention per plan | UNVERIFIED | n/a |
| V-N1 | Next.js 16.5 released 2026-12-02 | VERIFIED | nextjs.org blog |
| V-N2 | Next.js security release announced for December 2026 | PARTIAL | Only the page title was seen in search. Read it before pinning |
| V-N3 | Next.js 16 uses `proxy.ts` (formerly `middleware.ts`) | UNVERIFIED | Confirm in Phase A scaffold |
| V-B1 | Web Speech API support (no SpeechRecognition in Firefox) | UNVERIFIED | Phase D spike |
| V-B2 | Safari may evict IndexedDB after inactivity | UNVERIFIED | Phase B test on Safari |
| V-B3 | Web Locks / BroadcastChannel support | UNVERIFIED | Fallback in §5.6.3 |
| V-B4 | `Intl.Segmenter` sentence/word granularity in target browsers and Node 22 | PARTIAL | Node 22 available here. Browsers to test |

---

## 17. PRD Consistency Audit (new in v1.1)

**Automated check:** all 57 requirement IDs referenced in this document exist in PRD.md, and all 35 referenced in UIUX_DESIGN.md exist (script check, 2026-12-08, re-run after this revision). All "DESIGN §x" references in PRD and UIUX resolve to existing sections.

**Findings.** Nothing here changes the PRD. Items marked *needs approval* are proposals.
| # | Finding | Type | Proposed resolution | Needs approval? |
|---|---|---|---|---|
| P-1 | EVAL-13/WEAK-01 say stats use the "first evaluation". If the first attempt **failed** (EVAL-15), v1.0 (revision 1 = stats) would record no statistics for that journal at all | Ambiguity | Stats use the **first successful** evaluation. Schema: `journal_evaluations.counts_for_stats bool`, set true on the first `succeeded` row per journal (partial unique index) | **Yes** (G-A12) |
| P-2 | JRN-13d (archive is reversible by the user) conflicted with v1.0 making `status` non-writable by users | Internal design defect | User-writable `archived_at` column. `status` stays system-owned (draft/evaluated). The archived filter uses `archived_at` | No (design fix, PRD unchanged) |
| P-3 | DASH-03 learning time includes editor focus time, which can only be measured on the client | Clarification | The client reports `active_seconds` with save/evaluate, capped server-side at the elapsed wall-clock time since the last report and ≤ 3 h per journal per day. Display-only, never affects XP or streak | No (consistent with PRD "perkiraan"), reported for awareness |
| P-4 | UIUX copy "Coba lagi besok pukul 00.00" implies per-user daily limits reset at **local** midnight. v1.0 was ambiguous | Ambiguity | Per-user daily buckets reset at the user's local midnight. The global AI budget stays in UTC | No (aligns with UIUX) |
| P-5 | v1.0 §3.C listed vocabulary item content as user-written under RLS, while §6.2 made the table server-written | Internal inconsistency | Server-written (content via `PATCH /api/vocabulary/{id}` allow-list). Fixed in §3.C | No |
| P-6 | JRN-04c: "signing out clears local drafts after confirming they are synced". It doesn't say what happens to **unsynced** drafts | Gap | §5.6.6: the user chooses to retry, or sign out while keeping drafts on this device (scoped to their user ID), or cancel. Never silently delete | **Yes** (G-A12) |
| P-7 | v1.0 migration step M3 put journal CRUD into Phase A, while PRD §12 puts JRN-01..05/09 in Phase B | Inconsistency | Phase A delivers the `journals` table, import, and only a minimal read-only list of imported journals for verification (IMP-05). The full workspace stays in Phase B. Fixed in §4.3 | No |
| P-8 | ACC-06 "all user rows deleted" vs daily backups that may retain data up to 7 days (V-S1) | Disclosure gap | Disclose in the privacy notice (G-L1). No design change possible without dropping backups | Owner awareness |
| P-9 | NFR-PRIV-01b (paid tier means no training use) is verified only for older models (V-G6) | Vendor uncertainty | Re-verify for the chosen model before launch. The landing-page privacy line stays unpublished until then | Owner awareness |
| P-10 | New components not named in the PRD: `journal_versions`, `account_deletion_requests`, deletion reconciliation job | Additions supporting existing PRD requirements (JRN-03/04, ACC-06) | No new user-facing features | **Yes** (G-A5, G-A6) |

No other contradictions were found between PRD behaviour and this design. In particular, the XP values (GAM-01), streak rules (GAM-02), level curve (GAM-03), limits (JRN-01/02, NFR-SEC-04), timeouts (NFR-REL-01), and import fidelity (IMP-03/04) match.

---

## 18. Unresolved Risks (new in v1.1)
| ID | Risk | Likelihood / impact | Current mitigation | Residual |
|---|---|---|---|---|
| R-1 | AI teaches a wrong rule or flags a correct sentence | Medium / High (learning harm) | Quality gate §7.8, confidence gating, visible rule names | Can't reach zero. Monitored only via periodic golden runs, since there is no user feedback channel (would be a new feature, enhancement proposal) |
| R-2 | AI cost higher than estimated (unverified prices, the 2027 price change, thinking tokens) | Medium / Medium | Budget cap, per-user limits, metered usage, benchmark | Prices unverified (V-G7) |
| R-3 | Gemini data-use terms for the chosen model differ from older models | Low-Medium / High (privacy) | Paid tier, `store` off | V-G5/V-G6 unproven |
| R-4 | Legacy journals not importable (different browser/device, cleared storage, preview origin) | Medium / Medium | Same-origin cutover, no auto-delete of old data, seeded E2E | Users on other browsers lose access to old local data in the new app |
| R-5 | Browser storage eviction loses unsynced drafts | Low / High | 10 s sync, `storage.persist()`, warnings | Long offline sessions on Safari remain exposed (V-B2) |
| R-6 | Magic-link email deliverability (spam folders) | Medium / High (can't log in) | Custom SMTP + SPF/DKIM, Google sign-in alternative | Depends on the provider |
| R-7 | Multi-account abuse multiplies AI quota | Medium / Medium | Global budget cap | The cap protects cost, but abuse could exhaust the daily budget for legitimate users. CAPTCHA pending (G-L8) |
| R-8 | Manual application of delivered files diverges from the reviewed design (missed file, edited file) | Medium / Medium | Deliver complete files by path + a checklist per phase. The owner runs tests and reports output | Process risk remains |
| R-9 | Tests that need Docker/Supabase can't be executed by the assistant (G-A11) | High / Medium | The owner runs them, or a cloud test project | Verification depends on the owner's runs |
| R-10 | Deletion failure resolution can take up to about 1 day on Hobby | Low / Low | Account locked during that time | Accepted unless G-A6 changes |
| R-11 | Data processed by browser speech services (Phase D) | Medium / Medium | Disclosure, a typing alternative, the server-STT option | Pending G-D1 |
| R-12 | Users read the CEFR estimate as official | Medium / Low | Labels and thresholds (DASH-02) | Residual misreading |
| R-13 | Next.js security advisories (one announced December 2026) | Medium / High | Pin the patched version, Dependabot | Needs ongoing upkeep |
| R-14 | Legal compliance (PDP Law, minors) not reviewed | Unknown / High | G-L1, G-L2 | Open until legal review |
| R-15 | Vendor claims marked UNVERIFIED/TO TEST prove false | Medium / Medium | Register §16, tests in Phase A | Design may need small changes after Phase A tests |

---

## 19. Phase A Implementation Readiness Checklist (new in v1.1)

**A. Approvals:**
- [ ] DESIGN.md v1.1 approved by the Product Director
- [ ] All Gate-A decisions (G-A1 … G-A12) answered
- [ ] PRD unchanged, or any PRD change approved separately

**B. Accounts and access (owner actions, the assistant can't do these):**
- [ ] Supabase organisation + project created (plan per G-A1, region per G-A2), MFA enabled
- [ ] Google Cloud OAuth client for Google sign-in (authorized redirect URI = Supabase callback)
- [ ] Custom SMTP provider account + sending domain DNS (SPF/DKIM) per G-A7, or acknowledgement that only team members can test magic links
- [ ] Vercel project access confirmed. The owner manages env vars
- [ ] Domain: the current production domain of the old app recorded (needed for the same-origin import cutover, §4.3 M5)

**C. Owner toolchain** (for applying files and running tests):
- [ ] Git, Node.js 22 LTS, npm
- [ ] Docker + Supabase CLI (if G-A11 = local)
- [ ] Playwright browsers installed (`npx playwright install`)

**D. Working agreement:**
- [ ] Deliverables arrive as complete files by exact path under `/mnt/project-files/quetzalquest/repo/`, grouped per step with an apply order and the commands to run
- [ ] The owner applies, commits, runs commands, and reports the output back. The assistant never claims a commit, push, deploy, or test result it didn't see
- [ ] Test runs the assistant **can** do in its environment: lint, typecheck, unit tests, UI tests against mocks. Runs it **can't** do: Supabase/RLS/DB tests, real OAuth/email, deployment

**E. Phase A scope** (from PRD §12, fixed by P-7):
- [ ] Next.js scaffold, tokens, components, responsive navigation (UIUX §5-7, 12-14)
- [ ] Migrations: all tables in §6.2 needed by Phases A-B, RLS and grants per §6.3, seeds (skills draft, prompts, categories)
- [ ] Auth (magic link + Google), onboarding, profile/preferences, export, deletion (§9.7)
- [ ] Legacy import + minimal read-only list (IMP-01..05)
- [ ] Security baseline: CSP and headers, Origin check, rate-limit function, body limits, lint rules, bundle secret scan

**F. Phase A exit criteria:**
- [ ] Security scenarios S-01 … S-20 pass (S-09, S-11, S-17, S-19 with mocked AI)
- [ ] Deletion tests D-01 … D-05 pass
- [ ] Import twice → 0 duplicates. Legacy HTML stripped. No XP or stats created
- [ ] axe: 0 serious/critical on the Phase A pages. Responsive screenshots at UIUX §14 sizes
- [ ] Vendor items V-S3, V-S6, V-S7, V-S8, V-S9, V-N3, V-G11 resolved (tested or replaced by a fallback)
- [ ] `docs/TEST_REPORT.md` for Phase A: completed / partial / not done / blocked / known limitations

---

## 20. Sources (checked 2026-12-08)
- Gemini deprecations: https://ai.google.dev/gemini-api/docs/deprecations
- Gemini changelog: https://ai.google.dev/gemini-api/docs/changelog
- Gemini pricing: https://ai.google.dev/gemini-api/docs/pricing
- Gemini structured output: https://aistudio.google.com/docs/structured-output?lang=node
- Third-party Gemini price summary (unverified source): https://www.morphllm.com/gemini-api-pricing
- Gemini 1.5 Flash retirement thread: https://discuss.ai.google.dev/t/gemini-1-5-flash-retirement-date/83258
- Supabase backups: https://supabase.com/docs/guides/platform/backups
- Supabase API keys: https://supabase.com/docs/guides/api/api-keys
- Supabase identity linking: https://supabase.com/docs/guides/auth/auth-identity-linking
- Supabase custom SMTP: https://supabase.com/docs/guides/auth/auth-smtp
- Vercel function duration: https://vercel.com/docs/functions/configuring-functions/duration
- Vercel cron limits: https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing
- Next.js 16.5: https://nextjs.org/blog/next-16-5 · Security release notice (title only seen): https://nextjs.org/blog/upcoming-nextjs-security-release-december-2026

---

## 20. Implementation notes and deviations (v1.3, as built)

Where this section and an earlier section disagree, this section describes the code as built. Each deviation is reversible and is listed in `PROJECT_EXECUTION_STATUS.md` as *applied default, pending confirmation*.

| # | Earlier text | As built | Why | Evidence |
|---|---|---|---|---|
| D-1 | Tutor answers are streamed (§4 sequence, TUT) | One JSON response per turn (`reply_id`, `actions`, `used_context_fields`), schema-validated before display | Actions must be validated against the user's own data before they are shown. A streamed free-text answer can't be validated first | `src/lib/server/tutor.ts` |
| D-2 | Streak / XP / accuracy computed by SQL views | Computed by parameterised SQL inside `withUser` (RLS applies) in `src/lib/server/insights.ts` and `src/lib/learning/*` | Same data, simpler grants (no views to secure), unit-testable gates | `tests/unit/learning.test.ts`, integration "dashboard metrics" |
| D-3 | Per-minute rate windows are rolling | Fixed 1-minute buckets in `rate_limit_counters`. Daily windows reset at the user's local midnight | One row per window, atomic upsert. Worst case is 2× the per-minute limit across a bucket edge, still bounded by the daily limit and the global AI budget | `src/lib/server/limits.ts` |
| D-4 | Word count uses `Intl.Segmenter` (PRD JRN-05) | Whitespace split, identical in the browser, the server and `public.word_count()` in Postgres | The three must agree exactly (goals, XP, streak). `Intl.Segmenter` is not available in SQL. Sentence segmentation still uses `Intl.Segmenter` | `src/lib/text/words.ts`, migration 0001 |
| D-5 | All issues create `error_records` | Only `grammar_error` and `word_choice` with confidence high/medium. `naturalness` is shown but not counted as an error | Naturalness is style advice, not a mistake. Counting it would inflate weaknesses | `storeResult` |
| D-6 | `record_evaluation_result` and other `SECURITY DEFINER` functions | None. Multi-row writes are server-side transactions (`withSystem`) | v1.2 data-access change. Enforced by a static guard test | `tests/unit/static-guards.test.ts` |
| D-8 | Provider receives the full JSON Schema derived from Zod (§7.3) | Provider receives the derived schema **without** length/count/range/pattern keywords; Zod and post-validation still enforce them | Real Gemini rejected the full schema (HTTP 400, too many decoder states), found by the owner's benchmark preflight 2026-12-10 | `toProviderSchema`, `tests/unit/provider-schema.test.ts` |
| D-7 | Phase D (speaking/listening) and Phase E (achievements, calendar, missions UI) | Not built. Behind `src/config/features.ts`, no navigation entries, routes return 404. Tables exist so later phases need no destructive migration | Gated by the phase plan. No placeholder pages (directive) | E2E "gated Phase D/E features" |

### 20.1 Test inventory (as run, 2026-12-08)

See `docs/TEST_REPORT.md` for commands and results. Summary: typecheck, lint, 44 unit tests, 60 DB/RLS and integration tests on embedded Postgres 17, 17 E2E tests in Google Chrome against `next start` with test doubles for Supabase Auth and Gemini, axe-core WCAG 2.1 AA checks in light and dark mode, a mobile viewport check, and a client-bundle secret scan. Real Supabase, real Google OAuth, real email delivery and real Gemini are **BLOCKED (no credentials)**, so the AI Quality Gate golden set (§7.8) has not been run.

