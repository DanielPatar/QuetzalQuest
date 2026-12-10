# Deployment guide

> Version 1.0 · 2026-12-08. Target: Vercel (Next.js 16) + Supabase (Postgres, Auth) + Gemini. **Nothing here has been run against a real project**: every step needs the owner's accounts and credentials. Follow it in order on a **staging** Supabase project first.

## 0. Prerequisites
- Node.js 22, npm.
- A Supabase project (staging first, then production), a Vercel project linked to `DanielPatar/webTR`, and a billing-enabled Google AI project.
- Values for every variable in [`CREDENTIALS.md`](CREDENTIALS.md).

## 1. Repository cutover (owner applies manually)
The new app replaces the vanilla app. In the real repository:
1. Copy this delivery's files into the repository root, keeping paths.
2. **Delete** the old root files: `index.html`, `app.js`, `style.css`, `KillerQueenChibi.png`, `cursorEmas.png`, and the whole `api/` folder.
   - `api/evaluate.js` is the open AI proxy (audit F1). Vercel deploys any root `api/` folder as functions, so leaving it there keeps the vulnerability live next to the new app.
   - The mascot image is a copyrighted character (audit F10). The new brand mark is `public/brand/quetzal-mark.svg`.
   - Git history still holds the old files, so nothing is lost.
3. Confirm that `.env*` files are not staged: `git status --ignored`. Only `.env.example` should be tracked.
4. Push to a branch, open a preview deployment, and verify it before merging.

## 2. Supabase setup
1. **Migrations.** Apply `supabase/migrations/*.sql` in filename order:
   - With the CLI: `supabase link --project-ref <ref>` then `supabase db push`.
   - Or paste each file into the SQL editor in order.
   - Never apply `tests/support/supabase-shim.sql`. It is a test double of objects Supabase already provides.
2. **Data API.** In Project Settings → Data API, remove `public` from *Exposed schemas* (or disable the Data API). The app does not use it, and the migrations already revoke table privileges from `anon` (DESIGN §6.3).
3. **Role check (⚠️ verify once):** run `select pg_has_role('postgres','authenticated','member');` in the SQL editor. It must return `true`, because `withUser` runs `set local role authenticated` so RLS applies. If it returns `false`, stop and report: the data-access layer depends on it.
4. **Auth.**
   - URL Configuration: Site URL = `NEXT_PUBLIC_SITE_URL`. Redirect URLs: `https://<prod-domain>/**`, for previews `https://*-<team>.vercel.app/**`, and for local development `http://localhost:3000/**`. The `/**` pattern is needed because the app adds `?next=…` to `/auth/callback`.
   - Email: enable magic link. In **Authentication → Emails → Templates**, add the one-time code to both *Magic Link* and *Confirm signup* templates, e.g. `<p>Kode masuk: <strong>{{ .Token }}</strong></p>`. The login page accepts this code, which survives email link scanners and works across devices. Configure **custom SMTP** before inviting real users (the built-in sender is rate-limited and meant for testing).
   - Google: create an OAuth client (authorised redirect URI = `https://<project-ref>.supabase.co/auth/v1/callback`), then enable the Google provider with its ID and secret.
5. **Backups.** Check the plan's backup schedule. Run the restore drill (§6) once before launch.

## 3. Vercel setup
1. Environment variables: add every *required* variable from `CREDENTIALS.md` for **Production** and **Preview** (use the staging Supabase project for Preview). Do not set `GEMINI_BASE_URL`.
2. `NEXT_PUBLIC_*` values are inlined at build time, so redeploy after changing them.
3. Cron: `vercel.json` schedules `GET /api/cron/account-deletions` daily at 03:17 UTC. Vercel sends `Authorization: Bearer $CRON_SECRET` when `CRON_SECRET` is set.
4. Function duration: `/api/journals/[id]/evaluate` declares `maxDuration = 60` and the cron route `300`. Check that the Vercel plan allows these.

## 4. Pre-deploy checks (run locally or in CI)
```bash
npm ci
npm run typecheck && npm run lint
npm test                    # unit + DB/RLS + integration (embedded Postgres, no credentials needed)
npm run test:e2e            # builds with test-double URLs, then Playwright in Chrome
npm run build               # with real env values in the shell
npm run scan-bundle         # fails if a server secret (name or current value) is in the client bundle
```
Run `scan-bundle` right after the production `npm run build`, with the real values exported in the same shell, so it also checks the values.

## 5. Post-deploy verification (staging, then production)
1. `GET /api/health` → `200 {"ok":true,"db":"ok"}`.
2. Response headers on `/`: `content-security-policy` with a nonce, `x-content-type-options: nosniff`, `referrer-policy`, `strict-transport-security`.
3. Sign in with a magic link and with Google. Complete onboarding.
4. Write a journal, evaluate it, and check that the result shows the configured model ID and prompt version.
5. With a second account, open the first account's journal URL: it must show "not found".
6. Check that `ai_usage` rows appear and that `AI_DAILY_BUDGET_USD` stops AI calls when it is set very low on staging.
7. Trigger the cron once manually: `curl -H "Authorization: Bearer $CRON_SECRET" https://<host>/api/cron/account-deletions` → 200.
8. Request account deletion for a staging account and confirm that the Auth user and all rows are gone (DESIGN §9.7).

## 6. Restore drill (before launch, then quarterly)
1. Create a fresh Supabase project (or a branch) and restore the latest backup into it.
2. Point a local `.env.local` at it and run `npm run dev`. Sign in as a seeded test user and open their journals.
3. Record the date, the backup timestamp, the time to restore, and any problems in the operations log.

## 7. Rollback
- App: Vercel → Deployments → *Instant Rollback* to the previous production deployment.
- Database: the migrations are additive. If a later migration has to be reverted, write a new forward migration. Do not edit applied files.
- Legacy data: the old app's IndexedDB data stays in users' browsers. The import (`/import`) only reads it and never deletes it.
