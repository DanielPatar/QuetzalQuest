# QuetzalQuest

*Think in Indonesian. Express in English. Grow beyond your limits.*

An English learning journal and personal language coach for Indonesian learners: write in Indonesian, translate it yourself, get schema-validated AI feedback in Indonesian, correct yourself, and practise your own recurring mistakes. It is deliberately **not** a translator.

## Stack
Next.js 16 (App Router, TypeScript) · Tailwind CSS 4 · Supabase (Postgres with RLS, Auth) · Zod · Gemini (server-side only) · Vitest · Playwright · Vercel.

## Quick start (local)
```bash
npm ci
cp .env.example .env.local   # fill in values, see docs/CREDENTIALS.md
npm run dev
```
Tests need no credentials: `npx vitest run` (unit + DB/RLS + integration on embedded Postgres) and `npm run test:e2e` (Chrome).

## Documents
- [PRD.md](PRD.md): what the product must do.
- [UIUX_DESIGN.md](UIUX_DESIGN.md): how users interact with it.
- [docs/DESIGN.md](docs/DESIGN.md): how it is built (as-built notes in §20).
- [docs/AUDIT_REPORT.md](docs/AUDIT_REPORT.md): audit of the original app, with follow-up status.
- [docs/TRACEABILITY.md](docs/TRACEABILITY.md), [docs/TEST_REPORT.md](docs/TEST_REPORT.md).
- [docs/CREDENTIALS.md](docs/CREDENTIALS.md), [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
- [PROJECT_EXECUTION_STATUS.md](PROJECT_EXECUTION_STATUS.md): current status and blockers.
