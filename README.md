<p align="center">
  <a href="https://quetzal-quest.vercel.app"><img src="public/brand/quetzal-mark.svg" alt="QuetzalQuest" width="140"></a>
</p>

<h1 align="center">QuetzalQuest</h1>

<p align="center">
  <b>An English learning journal and personal coach for Indonesian learners.</b><br>
  Think in Indonesian. Express in English. Grow beyond your limits.
</p>

<p align="center">
  <a href="https://quetzal-quest.vercel.app"><img alt="Website" src="https://img.shields.io/badge/quetzal--quest.vercel.app-000?style=for-the-badge&logo=vercel&logoColor=white"></a>
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-000?style=for-the-badge&logo=nextdotjs&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-000?style=for-the-badge&logo=typescript&logoColor=white">
  <img alt="Supabase with RLS" src="https://img.shields.io/badge/Supabase-RLS-000?style=for-the-badge&logo=supabase&logoColor=white">
  <img alt="Gemini server-side" src="https://img.shields.io/badge/Gemini-server--side-000?style=for-the-badge&logo=googlegemini&logoColor=white">
  <img alt="Tests 123 passing" src="https://img.shields.io/badge/tests-123_passing-000?style=for-the-badge">
</p>

> **QuetzalQuest is deliberately not a translator.** You write in Indonesian, translate it yourself, and the AI explains your mistakes in Indonesian so you can fix them yourself. It grew out of the original QuetzalQuest web app and was rebuilt from scratch on Next.js and Supabase. AI feedback runs on Google Gemini's free tier, so it can be slow or hit Google's daily quota, and on that tier Google may use the text you send to improve its products. The app is a learning project maintained part-time, so support is best-effort. Current status is in [PROJECT_EXECUTION_STATUS.md](PROJECT_EXECUTION_STATUS.md).

## What it does

| | |
|---|---|
| **Write, then translate yourself** | Each journal entry has an Indonesian text and your own English version. Autosave works offline and syncs when you are back online. |
| **AI feedback, sentence by sentence** | Gemini checks your English against your Indonesian and explains every mistake in Indonesian. Output is validated against a strict schema, and an AI translation of your text is rejected. |
| **Self-correction** | Try to fix each mistake yourself. After three attempts the correction is shown. |
| **Hints, not answers** | Stuck on a word? Ask for vocabulary hints while you write, never a full translation. |
| **Weakness tracker** | Every mistake is tagged with a grammar skill (55 skills). Recurring mistakes show up on your dashboard and progress page. |
| **Vocabulary with spaced repetition** | Save words from an evaluation or add them by hand, then review with SM-2 flashcards and quizzes. |
| **Grammar practice** | Sessions built from your own weak skills, with 8 exercise types and a real score. |
| **AI tutor** | Ask questions about your own journals and mistakes. Answers are grounded in your data and link back to it. |
| **Dashboard and streak** | XP, level, and a streak that counts one real learning activity per day. Mistakes never break it. |

The interface and AI explanations are in Indonesian. Technical docs are in English.

## Try it

1. **Open [quetzal-quest.vercel.app](https://quetzal-quest.vercel.app)** and press **Mulai menulis**.
2. **Sign in with your email.** You get a magic link and a 6-digit code; the code works even when a school mail scanner has already used the link.
3. **Finish onboarding**: your level, time zone, goal, and consent for AI features. Without consent the AI features stay off and say why.
4. **Write your first journal**, translate it, and press **Evaluasi**.

Already used the old QuetzalQuest in this browser? Open **/import** after signing in. It reads your old IndexedDB journals only after you agree, skips duplicates, and never deletes the originals.

## Requirements

For running it yourself:

| | |
|---|---|
| Node.js | 22, with npm |
| Supabase | A project in the same region as your Vercel functions, with the three migrations in [`supabase/migrations/`](supabase/migrations/) applied |
| Gemini | An API key from Google AI Studio. The app uses `gemini-3.5-flash-lite` for both `GEMINI_MODEL_EVAL` and `GEMINI_MODEL_LITE` (chosen by benchmark, see below) |
| Email | Custom SMTP in Supabase for reliable sign-in emails |
| Hosting | Vercel (cron for account deletions is in [`vercel.json`](vercel.json)) |

## Run it locally

```bash
npm ci
cp .env.example .env.local   # fill in values, see docs/CREDENTIALS.md
npm run dev                  # http://localhost:3000
```

Every variable is explained in [docs/CREDENTIALS.md](docs/CREDENTIALS.md). The app checks them at startup and names any that are missing, without printing values. Never commit `.env.local`.

Deploying to Vercel and setting up Supabase Auth, SMTP, and the cron job: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## How it works

QuetzalQuest is a Next.js App Router app. All data access and every AI call happen on the server.

- **Frontend:** Next.js 16, React 19, TypeScript, Tailwind CSS 4, lucide icons. Light and dark themes, mobile bottom navigation.
- **Data:** Supabase Postgres through the transaction pooler, with row-level security on every table. Server code switches to the `authenticated` role per request, so the database itself keeps users apart.
- **Auth:** Supabase Auth with magic link and one-time code. Google sign-in is planned.
- **AI:** Google Gemini via `@google/genai`, server-side only. Requests carry no name, email, or user ID. Responses are validated with Zod before anything is saved, and AI output is never rendered as HTML.
- **Guards:** per-user rate limits, an optional daily AI budget, same-origin checks on writes, a nonce-based Content Security Policy, and a bundle scan that fails the build if a server secret reaches the browser.

The full design, with diagrams and the database schema, is in [docs/DESIGN.md](docs/DESIGN.md).

### Choosing the model

`npm run benchmark` runs a golden set of 40 Indonesian-English cases against a real model. On the free tier, `gemini-3.5-flash-lite` returned 40/40 valid results, fixed every planted error, raised no false alarms, caught 3 of 4 meaning mismatches, and answered in about 1.6 s (median). The larger Flash models were limited to 20 requests a day and took 12 to 60 s. Re-run the benchmark when you change the model, the prompts, or the tier.

## Tests

```bash
npm run typecheck && npm run lint
npm test            # unit + database/RLS + integration, on embedded Postgres
npm run test:e2e    # builds with test doubles, then Playwright in Chrome
npm run scan-bundle # after a production build
```

None of these need real credentials or Docker. Supabase Auth and Gemini are replaced by clearly marked test doubles. The last full run passed 123 tests: 45 unit, 60 database and integration, and 18 end-to-end, including accessibility checks in light and dark mode, a dead-link crawl, a mobile layout, and cross-account access attempts. Details: [docs/TEST_REPORT.md](docs/TEST_REPORT.md).

## Your data

Your journals are private. Row-level security means only your account can read them. The text needed for an AI task is sent to Google Gemini only when you use that feature and only if you agreed to it, and you can withdraw consent in Settings.

You can download everything (**Pengaturan › Akun › Ekspor**) and delete your account with all its data at any time. Deletion is finished by a daily job. The privacy and terms pages are still drafts.

## Roadmap

Not built yet: prompt of the day, vocabulary categories, recommendations for words you often get wrong, study plans, a separate verb-form accuracy figure, Google sign-in, speaking and listening, achievements, calendar, and missions. Unfinished modules have no menu entry and their pages return 404. The list and the open decisions are in [PROJECT_EXECUTION_STATUS.md](PROJECT_EXECUTION_STATUS.md).

## Documents

- [PRD.md](PRD.md): what the product must do.
- [UIUX_DESIGN.md](UIUX_DESIGN.md): screens, flows, and copy.
- [docs/DESIGN.md](docs/DESIGN.md): architecture, schema, and as-built notes (§20).
- [docs/AUDIT_REPORT.md](docs/AUDIT_REPORT.md): audit of the original app, with follow-up.
- [docs/TRACEABILITY.md](docs/TRACEABILITY.md) and [docs/TEST_REPORT.md](docs/TEST_REPORT.md).
- [docs/CREDENTIALS.md](docs/CREDENTIALS.md) and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Credits

- **Platform:** [Next.js](https://nextjs.org), [React](https://react.dev), [Tailwind CSS](https://tailwindcss.com), [Supabase](https://supabase.com), [Vercel](https://vercel.com).
- **AI:** [Google Gemini](https://ai.google.dev) through the [Google Gen AI SDK](https://github.com/googleapis/js-genai).
- **Libraries:** [Zod](https://zod.dev), [lucide](https://lucide.dev), [node-postgres](https://node-postgres.com), [htmlparser2](https://github.com/fb55/htmlparser2), [clsx](https://github.com/lukeed/clsx).
- **Testing:** [Vitest](https://vitest.dev), [Playwright](https://playwright.dev), [axe-core](https://github.com/dequelabs/axe-core), [embedded-postgres](https://github.com/leinelissen/embedded-postgres).
- **Mascot:** the quetzal mark in [`public/brand/`](public/brand/) is original artwork made for this project.

## License

No license has been chosen yet, so all rights are reserved by the author.

<p>
  <a href="https://github.com/DanielPatar"><img src="https://github.com/DanielPatar.png?size=64" width="32" height="32" alt="" align="left" style="border-radius:50%"></a>
  &nbsp;Built by <a href="https://github.com/DanielPatar"><b>DanielPatar</b></a>.
</p>

<sub>QuetzalQuest is not affiliated with or endorsed by Google, Supabase, or Vercel. Gemini is a trademark of Google LLC; Next.js and Vercel of Vercel Inc.; Supabase of Supabase Inc. Other product names belong to their owners and are used only to identify them.</sub>
