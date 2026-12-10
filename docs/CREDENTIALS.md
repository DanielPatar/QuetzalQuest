# Credentials and environment variables

> Version 1.0 · 2026-12-08. Companion to [`.env.example`](../.env.example) and [`DEPLOYMENT.md`](DEPLOYMENT.md).
> **Rules:** never paste a value into chat, an issue, a commit or a log. Set values in `.env.local` (local, git-ignored) and in Vercel → Project → Settings → Environment Variables. The app validates all variables at startup (`src/lib/env.ts`, called from `src/instrumentation.ts`) and reports only the *names* of missing or invalid variables.

| Variable | Scope | Required | Where to get it | Used by | Notes |
|---|---|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Public (inlined at build) | Yes | Supabase → Project Settings → API → Project URL | Browser Auth client, proxy, server Auth client, CSP `connect-src` | Changing it requires a rebuild |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public (inlined at build) | Yes | Supabase → Project Settings → API Keys → *Publishable key* (`sb_publishable_…`) | Auth only (magic link, Google, session refresh) | Safe in the browser because the Data API is not used for app data and `anon`/`authenticated` hold no table grants through it (DESIGN §6.3) |
| `NEXT_PUBLIC_SITE_URL` | Public | Yes | Your production URL, e.g. `https://<app>.vercel.app` | Auth redirect (`/auth/callback`) | Must match a Supabase *Redirect URL* entry |
| `DATABASE_URL` | **Server secret** | Yes | Supabase → Connect → *Transaction pooler* (port 6543) | All server data access (`src/lib/db`) | Contains the DB password. Rotate by resetting the DB password in Supabase, then update Vercel |
| `SUPABASE_SECRET_KEY` | **Server secret** | Yes | Supabase → API Keys → *Secret key* (`sb_secret_…`) | `src/lib/supabase/admin.ts` only (delete user / check user exists) | Enforced by a unit test: only `env.ts` and `admin.ts` reference it |
| `CRON_SECRET` | **Server secret** | Yes | Generate: `openssl rand -hex 32` | `/api/cron/account-deletions` (Vercel Cron sends `Authorization: Bearer …`) | ≥ 32 characters. Compared in constant time |
| `GEMINI_API_KEY` | **Server secret** | Yes | Google AI Studio → API keys, on a **billing-enabled** project (DESIGN §9.5: the free tier may use data for product improvement) | `src/lib/ai/client.ts`, sent as the `x-goog-api-key` header, never in a URL | Set a spend cap in Google Cloud as a second guard |
| `GEMINI_MODEL_EVAL` | Server | Yes | Model ID chosen after the benchmark (decision G-B1, DESIGN §7.8) | Journal evaluation, tutor | No default on purpose: a retired model must fail loudly (audit F5) |
| `GEMINI_MODEL_LITE` | Server | Yes | Model ID chosen after the benchmark | Hints, self-check, vocabulary enrichment, practice generation/grading | Same as above |
| `GEMINI_THINKING_LEVEL` | Server | No (default `low`) | — | Every Gemini call (`generation_config.thinking_level`) | `provider-default` omits it. The 2026-12-10 preflight took 19–43 s per call on Flash models with the provider default, longer than the app's 45 s evaluation timeout on real journals |
| `GEMINI_BASE_URL` | Server | **No** (test only) | — | E2E test double | Leave unset in every real environment |
| `AI_DAILY_BUDGET_USD` | Server | Yes | Your decision (default proposal: 5) | Global daily AI spend stop (`assertBudget`) | When reached, AI features return a clear "limit reached" message |
| `AI_PRICE_TABLE` | Server | Yes | Google's current Gemini pricing page, USD per 1M tokens, one entry per model ID above | Cost estimate stored in `ai_usage` | JSON. Wrong prices make the budget guard inaccurate, so re-check when changing models |
| `RATE_LIMITS` | Server | No | — | Per-bucket override of per-minute/per-day limits | Defaults in `src/lib/server/limits.ts` |
| `LOG_HASH_SALT` | **Server secret** | Yes | Generate: `openssl rand -hex 16` | Hashes user IDs in structured logs | ≥ 16 characters |
| `DB_POOL_MAX` | Server | No | — | `pg` pool size per serverless instance (default 3) | Keep small with the transaction pooler |

## Not environment variables (configured in dashboards)

| Setting | Where | Needed for |
|---|---|---|
| Google OAuth client ID/secret | Google Cloud Console → Credentials, then Supabase → Auth → Providers → Google | Google sign-in (ACC-01) |
| Custom SMTP (sender address, host, user, password) | Supabase → Auth → SMTP settings | Magic-link delivery beyond Supabase's small built-in quota (ACC-01/02) |
| Site URL and Redirect URLs | Supabase → Auth → URL Configuration | Magic link and OAuth return to `/auth/callback` |

## Status in this delivery

None of the values above were available to the assistant. Every run used **fake placeholder values** against local test doubles (`tests/support/integration-env.ts`, `tests/e2e/support/stack.ts`). Real-credential checks are listed as BLOCKED in [`../PROJECT_EXECUTION_STATUS.md`](../PROJECT_EXECUTION_STATUS.md).
