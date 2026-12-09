# QuetzalQuest: UI/UX Design Specification

| | |
|---|---|
| **Document status** | v1.2 (2026-12-08), as built: no design change; companion versions updated (PRD v1.2, DESIGN v1.3). v1.1 (2026-12-08), implementation baseline. Closes U-1..U-3 (owner directive). Adds the phase→route map (§7.6), post-limit self-correction (§8.2), and crimson contrast fix. Aligns quota, timezone, deletion, offline, and privacy copy with PRD v1.1 / DESIGN v1.2 |
| **Date** | 2026-12-08 |
| **Defines** | How users interact with QuetzalQuest: identity, design system, navigation, page experience, states, accessibility |
| **Does not define** | What the product must do ([`PRD.md`](PRD.md)) or how it is built ([`docs/DESIGN.md`](docs/DESIGN.md)). Requirement IDs (e.g. `EVAL-05`) refer to the PRD. |
| **Replaces** | The `design.md` of the original directive (renamed by the owner's later instruction). The `architecture.md` scope lives in `docs/DESIGN.md`. |
| **Implementation target** | Tailwind CSS + shadcn/ui (Radix primitives) in Next.js. Tokens below become CSS variables consumed by Tailwind (DESIGN §5.3). |

> All UI copy is **Indonesian**. English appears only as learning content (the user's English text, corrections, examples, vocabulary). Copy samples below are normative in tone, not final wording.

---

## 1. Brand identity

### 1.1 Name, tagline, voice
- **Name:** QuetzalQuest (one word, two capitals).
- **Tagline:** *Think in Indonesian. Express in English. Grow beyond your limits.* Kept in English as a learning artefact. The Indonesian helper line is *"Berpikir dalam bahasa Indonesia, berekspresi dalam bahasa Inggris."*
- **Voice:** a calm, precise mentor. Direct, warm, never patronising. No exclamation-mark streams, no emoji in system copy, no praise filler. This mirrors the AI coaching rules (PRD §9, R8).
  - ✅ *"Ada 3 kalimat yang perlu diperbaiki. Coba perbaiki sendiri dulu."*
  - ❌ *"Wow!! Hebat banget!! 🎉🎉 Tapi ada sedikit kesalahan nih 😅"*
- **Honesty in copy:** never round up progress or imply certainty the data lacks. Use *"perkiraan"*, *"berdasarkan N evaluasi"*, *"belum cukup data"*.

### 1.2 Mascot and logo (replaces Killer Queen, audit F10)
- **Concept:** an **original resplendent-quetzal** mark. A stylised bird in profile with a long, flowing tail feather that turns into a quill nib (journal plus flight).
- **Construction:** geometric line art at a single stroke weight (1.5 px at 24 px). It works as:
  - a 16 px favicon (head and nib only),
  - a 32-48 px nav logo (full bird),
  - a larger empty-state illustration (bird plus scene).
- **Colours:** gold line art on dark, deep-gold line art on light. An emerald accent on the tail only in illustrations (§3.4). No gradients.
- **Personality states for illustrations (max 5):** writing (holding the quill), reading, listening (head tilted), resting (empty states), celebrating (subtle wing lift, milestones only).
- **Rules:** no third-party characters, fan art, or stock mascots. The asset is authored as original SVG and stored in the repo (`public/brand/`).
- **OPEN DECISION U-1:** produce the mark in-house as simple SVG during Phase A (default), or commission an illustrator. *Consequence:* the in-house mark is simpler, and an illustrator adds cost and lead time.

## 2. Design philosophy

**Dark Academia × Warm Minimalist Learning SaaS × Subtle Gamification.**

1. **Writing first.** The journal workspace is the hero. Everything else supports it.
2. **Calm surfaces, meaningful accents.** Gold marks primary actions and progress. Crimson is reserved for errors. Colour never decorates without meaning.
3. **Explain, don't just mark.** Every red mark leads to an explanation within one interaction.
4. **Effort is visible.** Show what the learner *did* (journals, attempts, reviews), not only how "correct" they were.
5. **Honest numbers.** Every metric shows its sample size on hover or focus, and every chart has a low-data state.
6. **Quiet gamification.** XP, streak, and achievements live in compact chips and one dashboard row. No confetti storms, no loot boxes, no shaming copy for missed days.
7. **Preserve the brand.** Keep the existing tokens (`#0b0d10`, `#c8aa76`, `#8c3a3a`, parchment `#f7f5f0`, Playfair Display + Inter), refined for contrast (§3).

**Removed from the baseline (audit D):**
- custom gold cursor,
- breathing mascot animation,
- theme-toggle spin delay,
- social FAB with dead links.

## 3. Colour system

Tokens are semantic. Components never use raw hex values. All text pairs were checked against WCAG 2.2 contrast (ratios computed with the WCAG relative-luminance formula, rounded to 2 decimals).

### 3.1 Dark theme (default, preserves current palette)

| Token | Value | Use | Contrast (text tokens) |
|---|---|---|---|
| `--bg` | `#0b0d10` | App background | n/a |
| `--surface` | `#12151a` | Cards, sidebar, navbar | n/a |
| `--surface-2` | `#1a2026` | Inputs, nested panels | n/a |
| `--border` | `rgba(200,170,118,0.15)` | Hairlines | n/a |
| `--border-strong` | `rgba(200,170,118,0.35)` | Focusable control borders | n/a |
| `--text` | `#eaeaea` | Body text | 16.17 on bg · 13.65 on surface-2 |
| `--text-muted` | `#9aa3ab` *(was #8a939b)* | Secondary text | 7.14 on surface · 6.41 on surface-2 |
| `--gold` | `#c8aa76` | Primary actions, active nav, headings accent | 8.77 on bg · 8.25 on surface · 7.40 on surface-2 |
| `--on-gold` | `#0b0d10` | Text on gold buttons | 8.77 |
| `--crimson` | `#c25b5b` *(was #8c3a3a: 2.58 on bg, failed 3:1 for UI components)* | Error borders, icons, fills (non-text) | 4.30 on surface · 3.86 on surface-2 (≥ 3:1) |
| `--crimson-text` | `#d98080` | Error text and labels | 6.40 on surface · 5.75 on surface-2 |
| `--emerald` | `#7fb38f` | Success, inserted words, "fixed" | 7.62 on surface |
| `--amber` | `#e0b25a` | Word-choice issues, warnings | 9.31 on surface |
| `--sky` | `#8fb3d9` | Naturalness suggestions, info | 8.38 on surface |
| `--focus` | `#e0b25a` | Focus ring (2 px + 2 px offset) | ≥ 3:1 against all surfaces |

### 3.2 Light theme ("parchment")

| Token | Value | Contrast |
|---|---|---|
| `--bg` | `#f7f5f0` | n/a |
| `--surface` | `#ffffff` | n/a |
| `--surface-2` | `#f0ede4` | n/a |
| `--border` | `rgba(166,124,64,0.20)` | n/a |
| `--border-strong` | `rgba(125,90,38,0.45)` | n/a |
| `--text` | `#1a2026` | 15.08 on bg |
| `--text-muted` | `#596170` *(was #6b7280, 4.44, failed AA)* | 5.72 on bg · 5.33 on surface-2 |
| `--gold` | `#7d5a26` for text and buttons *(was #a67c40, 3.46, failed AA for text)* | 5.73 on bg · 6.25 on white |
| `--gold-accent` | `#a67c40` | Non-text accents only (icons, borders, bars: 3.46 ≥ 3:1) |
| `--on-gold` | `#ffffff` | 6.25 on `#7d5a26` |
| `--crimson` / `--crimson-text` | `#a8434a` (same value for fills and text) | 5.40 on bg · 5.03 on surface-2 · 5.89 on white |
| `--emerald` | `#2f6b45` | 5.82 on bg |
| `--amber` | `#8a5a00` | 5.44 on bg |
| `--sky` | `#2f5b8a` | 6.46 on bg |
| `--focus` | `#7d5a26` | n/a |

### 3.3 Feedback colour semantics (used consistently app-wide)

| Meaning | Token | Shape and text cue (never colour alone) |
|---|---|---|
| Grammar error (`grammar_error`) | crimson | Solid underline + ⊘ icon + label "Kesalahan grammar" |
| Word choice (`word_choice`) | amber | Dashed underline + label "Pilihan kata" |
| Naturalness (`naturalness`) | sky | Dotted underline + label "Saran (bukan kesalahan)" |
| Deleted word (diff) | crimson tint bg 15% | ~~strikethrough~~ + screen-reader text "dihapus:" |
| Inserted word (diff) | emerald tint bg 15% | **Bold** + underline + screen-reader text "ditambahkan:" |
| Low-confidence issue | same hue, 60% opacity outline | Prefix "Mungkin…" + ⓘ ambiguity note |
| Success / fixed | emerald | ✓ icon + text |

### 3.4 Data visualisation palette
Charts use the categorical order gold → sky → emerald → amber → muted. Crimson appears only for "errors" series. Chart colours must pass 3:1 against the surface. Every series is also distinguished by label or pattern. The `dataviz` reference palette is validated at implementation time (DESIGN §5.3).

## 4. Typography

| Role | Family | Size / line-height (desktop · mobile) | Weight |
|---|---|---|---|
| Display (landing hero) | Playfair Display | 48/56 · 34/42 | 600 |
| H1 page title | Playfair Display | 32/40 · 26/34 | 600 |
| H2 section | Playfair Display | 24/32 · 21/28 | 600 |
| H3 card title | Inter | 18/26 | 600 |
| Body | Inter | 16/26 | 400 |
| **Editor text** | Inter | **17/30 default** (S 15/26, L 20/34 via preference) | 400 |
| Small / meta | Inter | 14/20 | 400-500 |
| Caption / label | Inter | 12/16, letter-spacing 0.02em, uppercase for nav section labels only | 500 |
| English learning content (corrections, examples) | Inter *italic* is **not** used for meaning. English is marked with `lang="en"` and a subtle left rule, so screen readers switch voice. | n/a | n/a |

- Fonts are self-hosted via `next/font` (removes the Google Fonts `@import`, audit F9). `font-display: swap`.
- Maximum line length: 75ch in the editor focus mode, 68ch for explanations.
- Numbers in stats use `font-variant-numeric: tabular-nums`.

## 5. Spacing, layout, shape, elevation

- **Base unit 4 px.** Scale: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80.
- **Radii:**
  - `--radius-sm` 6 px (inputs, chips),
  - `--radius-md` 10 px (cards),
  - `--radius-lg` 16 px (dialogs, sheets).
  - The current 8 px is kept as the md midpoint reference.
- **Borders over shadows.** Cards use a 1 px `--border` (preserves the thin-gold-line identity). Shadows only for floating layers (popover, dialog, toast): `0 8px 24px rgba(0,0,0,.35)` dark, `0 8px 24px rgba(26,32,38,.12)` light.
- **Grid:** 12-column with a max content width of **1200 px** (dashboard) and **1040 px** (journal workspace). Gutters 24 px desktop, 16 px mobile.
- **Density:** comfortable by default. Tables use 44 px rows (touch-friendly).
- **Touch targets** ≥ 44×44 px.

## 6. Component library

Built on shadcn/ui (copied into `src/components/ui`) and themed with the tokens. Domain components live in `src/components/<domain>`. Every component spec lists states: default, hover, focus-visible, active, disabled, loading, error.

| Component | Notes |
|---|---|
| **Button** | Variants: `primary` (gold fill), `secondary` (border-strong outline), `ghost`, `destructive` (crimson outline, crimson-text label; becomes fill only inside a confirm dialog), `link`. Sizes sm/md/lg. Loading shows a spinner + retains the label ("Mengevaluasi…"). Icon-only buttons **require** an `aria-label` (fixes emoji-only buttons, audit E). |
| **Input / Textarea** | Visible label, hint, error text linked via `aria-describedby`. Counter slot. |
| **BilingualEditor** | Two `EditorPane`s (ID, EN) with header (language badge, word count, hint button on EN), autogrow, save-status chip. See §8.2. |
| **SaveStatus** | `Menyimpan…` · `Tersimpan 10.42` · `Offline: tersimpan di perangkat` · `Gagal menyimpan, coba lagi` (button). `aria-live="polite"`. |
| **SentenceCard** | One per evaluated sentence: original with highlights, status badge, collapsible "Koreksi" (hidden until the user attempts or reveals, EVAL-11), issues list, natural alternative, learning point, TTS buttons, self-correction input. |
| **DiffText** | Renders the deterministic word diff (EVAL-05) as spans with semantic classes and screen-reader prefixes. Never renders HTML from data. |
| **IssueItem** | Kind label + category chip + explanation + rule (name, pattern in a code-styled block) + example (EN) + confidence badge. |
| **Badge / Chip** | Status: Draf, Dievaluasi, Perlu dievaluasi ulang, Diarsipkan, Gagal. Kinds per §3.3. |
| **StatTile** | Value + label + sample-size caption ("dari 46 kalimat") + trend (only when valid) + link. Low-data variant: "Belum cukup data, butuh 12 kalimat lagi". |
| **ProgressBar / Ring** | Real values only, with an `aria-valuenow/min/max` and text equivalent. |
| **StreakChip** | Flame icon + number + tooltip "Hari aktif berturut-turut. Hari ini: ✓/belum". No "streak lost" shaming. A reset shows "Mulai lagi hari ini". |
| **XPChip / LevelBar** | Current level, XP to next level, fed by the server. |
| **Flashcard** | Front/back flip (opacity crossfade, or instant with reduced motion), rating bar 1-4 with labels *Lagi · Sulit · Bisa · Mudah* and the next interval preview. |
| **ExerciseRenderer** | One component per exercise type (8), a shared footer (Periksa → feedback panel → Lanjut). |
| **ChatThread** | Tutor and conversation partner. Streaming message, action buttons (TUT-05), "Berdasarkan data:" disclosure listing the learner-context facts used. |
| **AudioControls** | Play/stop, speed (0.75× / 1×), accent label, record button with timer and level meter, permission-error state. |
| **Dialog / AlertDialog** | Radix: focus trap, Esc to close, `role="dialog"`, labelled (replaces the custom modal, audit A/E). |
| **Toast** | Non-blocking confirmations ("Kata disimpan ke kosakata"). Errors that need action use inline alerts, not toasts. |
| **EmptyState** | Mascot illustration (resting), one sentence, one primary action. |
| **Skeleton** | Shape-matched placeholders (§9.1). |
| **DataTable** | Sorting, filtering, pagination, keyboard navigation. |
| **Charts** | Recharts wrappers: `ActivityBars`, `AccuracyLine`, `SkillBars`, all with a table fallback toggle ("Lihat sebagai tabel"). |

## 7. Navigation architecture

### 7.1 Information architecture (from owner spec §8)

| Section (label) | Item (UI label) | Route | PRD |
|---|---|---|---|
| **BELAJAR** | Dasbor | `/dashboard` | DASH-01 |
| | Jurnal Saya | `/journal` (`/journal/new`, `/journal/[id]`) | JRN, EVAL |
| | Tutor AI | `/tutor` (`/tutor/[conversationId]`) | TUT |
| | Kosakata | `/vocabulary` (`/vocabulary/review`, `/vocabulary/quiz`) | VOC |
| | Latihan Grammar | `/practice` (`/practice/session/[id]`) | PRAC |
| | Berbicara & Menyimak | `/speaking` (`/speaking/session/[id]`, `/speaking/listening/[mode]`) | SPK, LIS |
| **PANTAU PERKEMBANGAN** | Progres Saya | `/progress` | WEAK, DASH-08 |
| | Pencapaian | `/achievements` | GAM-04 |
| | Kalender Belajar | `/calendar` | DASH-09 |
| **AKUN** | Profil | `/settings/profile` | ACC-04 |
| | Pengaturan | `/settings/account` | ACC-04..06 |
| | Preferensi | `/settings/preferences` | ACC-04 |

**Public and utility routes:**
- `/` (landing, signed out)
- `/login`
- `/auth/callback`
- `/onboarding`
- `/import` (IMP)
- `/help/login` (ACC-02)
- `/privacy`
- `/terms`

**Phase gating:** nav items for modules not yet shipped are **not rendered** (no "coming soon" dead links, principle 7). See §7.5.

### 7.2 Desktop (≥ 1024 px)
- **Left sidebar, 248 px, collapsible to a 72 px icon rail** (preference persisted).
  - Top: logo + product name.
  - Then the three labelled sections.
  - Bottom: StreakChip, LevelBar (compact), and the account menu.
- **Top bar (56 px):**
  - page title + breadcrumbs (on nested pages),
  - global search (journals and vocabulary, `/` shortcut),
  - theme toggle (system/dark/light),
  - "Tulis jurnal" primary button (except on the journal workspace).
- Replaces the floating 📖 history toggle. Journal history becomes the `/journal` page, and the workspace has its own collapsible history panel (§8.2).

### 7.3 Tablet (768-1023 px)
Icon rail (72 px) with tooltips plus a top bar. The rail expands to an overlay drawer on demand.

### 7.4 Mobile (< 768 px)
- **Bottom tab bar (5):** Dasbor · Jurnal · Latihan · Tutor · Lainnya. "Latihan" opens a hub for Kosakata / Latihan Grammar / Berbicara & Menyimak. "Lainnya" holds Progres, Pencapaian, Kalender, and Akun.
- Top app bar: title, streak chip, and an overflow menu.
- In the journal editor, the tab bar hides while the keyboard is open.

### 7.5 Phase → route → navigation map
| Phase (PRD §12) | Routes that become active | Nav items shown |
|---|---|---|
| A | `/`, `/login`, `/auth/callback`, `/help/login`, `/onboarding`, `/import`, `/settings/*`, `/privacy`, `/terms` | Akun section |
| B | `/dashboard`, `/journal`, `/journal/new`, `/journal/[id]` | Dasbor, Jurnal Saya |
| C | `/vocabulary/*`, `/practice/*`, `/tutor/*`, `/progress` | Kosakata, Latihan Grammar, Tutor AI, Progres Saya |
| D | `/speaking/*` | Berbicara & Menyimak |
| E | `/achievements`, `/calendar` | Pencapaian, Kalender Belajar |

The nav reads a single `FEATURES` config (`src/config/features.ts`). A route whose phase is disabled returns 404 and has no nav entry.

### 7.6 Keyboard shortcuts (all listed in a `?` help dialog)
| Keys | Action |
|---|---|
| `g d` / `g j` / `g v` / `g p` / `g t` | Go to Dashboard / Journal / Vocabulary / Practice / Tutor |
| `n` | New journal |
| `/` | Focus search |
| `Ctrl/Cmd + Enter` | Evaluate (in the workspace) or submit (exercise/chat) |
| `Ctrl/Cmd + S` | Force save |
| `Space`, `1-4` | Flip / rate flashcard |
| `Esc` | Close dialog/panel |

Single-key shortcuts are disabled while focus is in a text field, and the user can turn them off (WCAG 2.1.4).

## 8. Page hierarchy and page experience

Each page lists its **purpose**, **hierarchy** (top to bottom), **key interactions**, and **states**.

### 8.1 Landing `/` (signed out) and Login `/login`
- **Purpose:** explain the loop in 10 seconds and get the user signed in.
- **Landing hierarchy:**
  1. Hero: tagline + 1-line Indonesian explanation + "Mulai menulis" CTA.
  2. The 3-step loop illustration (Tulis → Terjemahkan → Pahami).
  3. A real example card (static, clearly a sample) of a sentence correction with explanation.
  4. Privacy promise ("Jurnalmu privat. Tidak dipakai untuk melatih AI.", worded per DESIGN §7.1 and only after it is verified).
  5. Footer with privacy and terms.
- **Login:** "Lanjutkan dengan Google" + email field → "Kirim tautan masuk". After sending: "Cek email kamu. Tautan berlaku 1 jam." Link to `/help/login` ("Tidak bisa masuk?"), which explains the recovery paths in ACC-02.
- **States:** magic-link sent, rate limited ("Tunggu 60 detik sebelum mengirim ulang"), OAuth error, expired link.

### 8.2 Journal workspace `/journal/new`, `/journal/[id]` (hero page)
**Purpose:** comfortable long-form bilingual writing, then learning from the feedback.

**Layout, desktop:**
```
┌ Top bar: ← Jurnal · title (editable, optional) · category ▾ · difficulty ▾ · SaveStatus · ⋯ (pin, archive, delete) ┐
├ Prompt strip (collapsible): "Prompt hari ini: Ceritakan …"  [Ganti prompt] [Tulis bebas]                          ┤
├──────────────── Indonesian pane ───────────────┬──────────────── English pane ───────────────────────────────┤
│ BAHASA INDONESIA            142 kata          │ ENGLISH                    128 kata · Goal 100 ✓             │
│ (autogrow editor, 17/30)                       │ (autogrow editor) [Bantu kosakata] (JRN-14)                  │
├────────────────────────────────────────────────┴─────────────────────────────────────────────────────────────┤
│ Sticky action bar: [Evaluasi (Ctrl+Enter)]  · "Bantuan dipakai: 2/10" · Focus mode ⤢                           │
└─────────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
↓ Evaluation section (after evaluate)
```
- **Mobile:** segmented control `Indonesia | English` toggling one full-width pane. The other pane is reachable in one tap, and the counts of both are shown in the control. A sticky bottom bar holds Evaluasi.
- **Focus mode:** hides the sidebar and top bar, centres the active pane at 75ch, and keeps a small floating SaveStatus. Exit with Esc.
- **History panel:** a right-side collapsible panel (desktop) listing recent and pinned journals, for quick switching. The full history is `/journal`.
- **Assistance Mode (JRN-14):**
  1. The user selects Indonesian text (or types it into the hint popover).
  2. A popover shows up to 3 English options with a part-of-speech chip and a one-line Indonesian note, plus "Simpan ke kosakata".
  3. Copy reminder: "Petunjuk kata, bukan terjemahan kalimat."

**Evaluation section (EVAL-01…16):**
1. **Summary header:**
   - "Makna: Terjaga / Sebagian / Berubah" (badge + note),
   - counts per kind ("2 kesalahan grammar · 1 pilihan kata · 1 saran"),
   - up to 3 learning points,
   - ▶ "Dengarkan versi koreksi" (LIS-04).
2. **Filter chips:** Semua · Perlu diperbaiki · Saran · Benar. Default "Perlu diperbaiki" when errors exist.
3. **SentenceCard list:**
   - Correct sentences are collapsed to one line with ✓ "Sudah benar" (R3).
   - For a card with issues:
     1. the original with DiffText highlights,
     2. **self-correction box first** ("Coba perbaiki sendiri dulu", input prefilled with the original, [Periksa], attempts 0/3),
     3. "Tampilkan koreksi" disclosure: corrected sentence (DiffText), issues (IssueItem), natural alternative (if different), learning point, TTS buttons.
   - A self-correction result shows inline: ✓ "Sudah diperbaiki" / ◐ "Sebagian" / ✗ "Belum tepat" + reason, and the attempt is logged.
   - **After the 3rd attempt or a ✓:** the input becomes read-only, the "Tampilkan koreksi" disclosure opens automatically with the correction, explanation, and rule, and an "Usahamu" list keeps every attempt with its verdict (PRD EVAL-11f). Copy: "Batas 3 percobaan tercapai. Pelajari koreksinya di bawah. Usahamu tetap tersimpan."
4. **Vocabulary suggestions** (EVAL-14): chips with reason labels and "Simpan".
5. **Next step card** (DASH-10).
6. **Version switcher** when re-evaluated: "Evaluasi #2 (terbaru) · #1" (EVAL-13). Editing the English after evaluation shows a banner: "Teks berubah sejak evaluasi. [Evaluasi ulang]".

**Workspace states:**
- **Empty new journal:** prompt strip + placeholder "Tuliskan pemikiran atau ceritamu hari ini…" (preserved from the current app).
- **Evaluating:** the button shows "Mengevaluasi…", the evaluation area shows a skeleton of 3 sentence cards plus the message "Guru AI sedang membaca tulisanmu…" (preserved tone, without emoji). Editors stay editable, and editing marks the in-flight result as outdated on arrival.
- **Evaluation failed:** inline alert in crimson: "Evaluasi gagal: layanan AI tidak merespons. Jurnalmu sudah tersimpan." [Coba lagi]. 429: "Batas evaluasi hari ini tercapai (30/30). Coba lagi besok pukul 00.00." (time in the user's timezone).
- **Validation blocked:** inline under the field ("Kolom bahasa Inggris masih kosong"). No modal (replaces the "Mohon isi kedua kolom" modal alert).
- **Offline:** banner "Kamu sedang offline. Tulisan tetap tersimpan di perangkat. Evaluasi butuh koneksi." The Evaluate button is disabled with that tooltip. If device storage is unavailable (private mode, quota), the banner instead says "Penyimpanan perangkat tidak tersedia; tulisan hanya tersimpan saat online" (DESIGN §5.6.5). The UI never claims offline saving it can't do.
- **Draft conflict:** dialog per JRN-04.

### 8.3 Journal history `/journal`
- **Hierarchy:**
  1. Header: "Jurnal Saya" + "Tulis jurnal".
  2. Toolbar: search, filters (category, status, difficulty, date range, pinned), sort.
  3. "Disematkan" group.
  4. List (cards on mobile, rows on desktop: date, title or first line, category chip, status badge, words ID/EN, pin toggle, overflow menu).
  5. Pagination.
- **Empty:** mascot (writing) + "Belum ada jurnal. Mulai menulis hari ini." + CTA. With filters active and no results: "Tidak ada jurnal yang cocok." + "Hapus filter".
- **Import banner** (IMP-01) when legacy data is detected: "Kami menemukan 23 jurnal lama di browser ini. [Tinjau & impor]".

### 8.4 Dashboard `/dashboard`
**Hierarchy (priority order):**
1. **Greeting + Next step card:** one recommended action with its reason ("Ulas 14 kartu kosakata yang jatuh tempo") + primary button. Secondary: "Tulis jurnal".
2. **Today row:** StreakChip (large), Daily goal progress (words, reviews), Daily missions (Phase E).
3. **Learning snapshot (StatTiles):** Jurnal selesai · Akurasi grammar (with n) · Kosakata dipelajari (P1) · Aktivitas speaking (P2) · Waktu belajar aktif (perkiraan).
4. **Area yang perlu dilatih:** top 3 recurring weaknesses with counts, one own-example sentence each, and a "Latih" button.
5. **Activity this week:** ActivityBars (7 days), plus a link to the Calendar.
6. **Level & CEFR:** LevelBar. CEFR self-report + estimate (DASH-02) with the disclaimer.
7. **Recent journals** (3).

**States:**
- **Brand-new user:** tiles show "Belum ada data" with what unlocks them ("Selesaikan 1 evaluasi"), and the Next step is "Tulis jurnal pertamamu".
- **Loading:** a skeleton per tile (no layout shift).
- **Partial failure:** each tile fails independently with "Gagal memuat · Coba lagi".

### 8.5 My Progress `/progress`
- Tabs: Ringkasan · Grammar · Tenses · Kosakata · Speaking (tabs gated by phase).
- **Grammar tab:**
  - accuracy line chart (monthly), with a sample-size row under the x-axis,
  - top errors table (skill, count 30d, previous 30d, trend if valid, example),
  - strongest and weakest skills,
  - historical monthly table (WEAK-10).
- Every metric has an ⓘ explaining its definition in plain Indonesian (copied from the PRD definitions).

### 8.6 Vocabulary `/vocabulary`, `/vocabulary/review`, `/vocabulary/quiz`
- **Library:**
  - header with counts (Baru · Sedang dipelajari · Sudah dipelajari) and "Ulas sekarang (N jatuh tempo)",
  - a "Kata yang sering keliru" recommendations strip (VOC-10),
  - a searchable list,
  - an item detail drawer (definition, translations, synonyms and antonyms, examples, own context sentence, pronunciation, categories, review history, edit, delete).
- **Review:** one card at a time, a progress indicator "7/20", and a rating bar showing the next interval. End screen: reviewed count, accuracy, next due time, streak credit status ("Sesi ini memenuhi syarat streak hari ini ✓").
- **Quiz:** question types per VOC-07, immediate feedback.
- **Empty:** "Simpan kata dari hasil evaluasi jurnalmu untuk mulai belajar."

### 8.7 Grammar Practice `/practice`, `/practice/session/[id]`
- **Hub:**
  - "Disarankan untukmu" (sessions built from weaknesses, with the reason),
  - skill browser (by category, with own accuracy),
  - history of sessions.
- **Session:**
  - progress dots (10),
  - the exercise,
  - "Periksa" button → feedback panel (correct answer, explanation, rule) → "Lanjut".
  - No timer by default (anxiety-free). An optional timer is a preference.
- **Summary:** score, per-skill breakdown, the items you missed (with retry), and the next recommendation (PRAC-08).

### 8.8 Berbicara & Menyimak (Speaking & Listening) `/speaking`
- **Hub cards:**
  - Percakapan bebas,
  - Roleplay (6 scenarios with an icon and level),
  - Tantangan hari ini,
  - Dengar & Ulangi,
  - Dikte,
  - Pemahaman audio.
- Each card shows the time needed and whether the browser supports it.
- **Session:**
  - chat-style transcript,
  - a large record button (hold-to-talk on mobile, toggle on desktop, with Space as a shortcut),
  - live timer (max 60 s),
  - "Ketik saja" fallback,
  - AI replies with a ▶ button.
- **Feedback panel (four labelled sections, honesty rule PRD §9 M6):**
  1. **Yang terdengar oleh sistem** (transcript, recognition caveat),
  2. **Grammar** (from the transcript),
  3. **Kelancaran** (words per minute, labelled as a measure only),
  4. **Pelafalan (terbatas)**, only in target-text modes, with the explicit limitation note.
- **Permission/unsupported states:**
  - "Izin mikrofon ditolak. [Cara mengaktifkan]",
  - "Browser ini belum mendukung pengenalan suara. Gunakan Chrome/Edge atau ketik jawabanmu."

### 8.9 Tutor AI `/tutor`
- **Layout:**
  - conversation list (desktop left, mobile drawer),
  - chat,
  - "Yang tutor ketahui tentangmu" side panel (desktop) / disclosure (mobile), showing exactly the Learner Context fields (TUT-02), with a "Kelola data" link.
- **Starters:** "Jelaskan present perfect vs simple past", "Apa kesalahanku yang paling sering?", "Buatkan rencana belajar 7 hari".
- **Action buttons** render under messages (TUT-05). A saved study plan appears as a card with a checklist that links to real features.
- **States:**
  - streaming (typing indicator + Stop button),
  - error ("Tutor tidak dapat menjawab sekarang. [Coba lagi]"),
  - limit reached.

### 8.10 Achievements `/achievements` and Calendar `/calendar` (Phase E)
- **Achievements:** a grid of earned (gold line icon, date) and locked (muted, criteria visible, progress if measurable) achievements. No hidden or secret achievements.
- **Calendar:**
  - a month grid,
  - each day shows up to 4 activity dots (journal, practice, vocabulary, speaking, each with a shape and colour plus a legend),
  - a streak band across consecutive days,
  - clicking a day opens a side panel listing that day's activities with links,
  - today is outlined,
  - future days are disabled.

### 8.11 Settings `/settings/*`
- **Profile:** name, self-reported level (with a CEFR description per level), timezone.
- **Preferences:**
  - theme (Sistem/Gelap/Terang, default Sistem),
  - editor font size,
  - English spellcheck toggle (default off, with an explanation),
  - accent,
  - TTS rate,
  - goals,
  - keyboard shortcuts on/off,
  - reduced motion (follows the system by default).
- **Account:**
  - email,
  - linked sign-in methods,
  - AI consent,
  - "Ekspor data (JSON)",
  - **Danger zone:** "Hapus akun" (AlertDialog, the user types `HAPUS`).

### 8.12 Onboarding `/onboarding` and Import `/import`
- **Onboarding:** 4 short steps with a progress indicator and skippable goals:
  1. Level: cards A1-C1 with Indonesian "can-do" descriptions. Copy: "Ini perkiraanmu sendiri; bisa diubah kapan saja."
  2. Goals.
  3. Timezone (detected, editable).
  4. AI processing consent (plain-language summary + link to the privacy policy).
- **Import:**
  1. Detected summary (count, date range).
  2. A preview table with checkboxes.
  3. "Impor N jurnal".
  4. A progress bar.
  5. A result summary (imported / duplicate-skipped / failed with reason).
  6. An optional "Hapus data lama dari browser ini" checkbox (off by default).

## 9. States: loading, empty, error, success

### 9.1 Loading
- **≤ 300 ms:** show nothing (avoid flashes).
- **300 ms-2 s:** skeletons matching the final layout (tiles, list rows, sentence cards).
- **> 2 s (AI):** skeleton + a progress message that rotates through **real** steps only ("Memecah kalimat…", "Mengevaluasi…", "Menyusun penjelasan…"), driven by server status where available, never a fake percentage.
- Buttons in progress keep their width and show a spinner + verb ("Menyimpan…").

### 9.2 Empty
Formula: **mascot (resting) + what this area is for + the one action that fills it.** Never "No data". Low-data metrics use the StatTile low-data variant.

### 9.3 Error
| Type | Pattern | Example copy |
|---|---|---|
| Field validation | Inline under the field, `aria-invalid`, focus moves to the first error | "Maksimal 6.000 karakter (sekarang 6.214)." |
| Recoverable request error | Inline alert in context + retry | "Gagal memuat kosakata. [Coba lagi]" |
| AI unavailable / budget cap | Inline alert, data kept, alternative action | "Fitur AI sedang tidak tersedia. Kamu tetap bisa menulis dan menyimpan jurnal." |
| Rate limit (429) | Inline, shows reset time in local tz | "Batas tutor hari ini tercapai. Tersedia lagi besok 00.00." |
| Auth expired | Redirect to login, then return to the same page. Drafts are preserved locally | "Sesi berakhir, silakan masuk lagi." |
| Not found / no access | Full-page 404 (same for "not yours", no information leak) | "Halaman tidak ditemukan." |
| Unexpected | Error boundary per route segment + "Muat ulang" + support reference ID | "Terjadi kesalahan. Kode: 7F3A-21" |

Errors never show stack traces, provider messages, or raw JSON (fixes the current "❌ Gagal: <provider message>" output).

### 9.4 Success
- Inline confirmation for the primary result (the evaluation appears, "✓ Sudah diperbaiki").
- A toast for side effects ("Disimpan ke kosakata").
- A celebration (subtle) only for milestones: level up, a streak of 7/30/100, an achievement. This is a 600 ms gold shimmer on the chip plus a toast. No modal interrupts the flow (replaces the streak `alert` modal).

## 10. Animations and transitions

| Use | Spec |
|---|---|
| Hover/focus colour | 120 ms ease-out |
| Panel/drawer open | 200 ms ease-out translate + fade. Close 150 ms |
| Dialog | 150 ms fade + 98→100% scale |
| Flashcard flip | 250 ms crossfade (3D flip not required) |
| Highlight newly inserted feedback | 400 ms background fade from gold 20% to transparent |
| Streak or level increment | Number roll 300 ms + chip shimmer 600 ms |
| Skeleton shimmer | 1.2 s linear, low contrast |

- `prefers-reduced-motion: reduce` (or the in-app setting) turns movement into instant changes or plain fades of ≤ 100 ms, and disables shimmer.
- No infinite animations except loading indicators (removes the breathing mascot). Nothing flashes more than 3 times per second.

## 11. Gamification presentation rules

1. Gamification appears in **three places only**: the sidebar/top bar chips (streak, level), the dashboard row, and the Achievements page.
2. **Copy rewards effort:** "Kamu menyelesaikan 3 perbaikan mandiri hari ini" over "Kamu benar 80%".
3. **No negative streak messaging.** After a gap: "Selamat datang kembali. Mulai lagi hari ini."
4. **XP gains** appear as a small "+23 XP" inline after the action that earned them, with a tooltip of the breakdown (from the server response).
5. **Missions and challenges** show real progress ("2/3"). Completed ones get a ✓, not a pop-up.
6. **Level titles** (GAM-03), Indonesian with English flavour:

| Levels | Title |
|---|---|
| 1-2 | Pemula Pena (Quill Novice) |
| 3-5 | Penulis Muda (Apprentice Scribe) |
| 6-9 | Penjelajah Kata (Word Explorer) |
| 10-14 | Perangkai Kalimat (Sentence Weaver) |
| 15-19 | Cendekia (Scholar) |
| 20+ | Quetzal Bersayap Emas (Golden-winged Quetzal) |

## 12. Accessibility requirements (WCAG 2.2 AA)

| Area | Requirement |
|---|---|
| Contrast | Text ≥ 4.5:1, large text and UI components ≥ 3:1. Token pairs in §3 are pre-verified. New pairs must be checked. |
| Keyboard | Everything operable by keyboard. Logical tab order. Skip link "Lewati ke konten". No keyboard traps except intentional dialog traps with Esc. |
| Focus | A visible 2 px `--focus` ring with 2 px offset on every interactive element. Never `outline: none` without a replacement (the current CSS removes it on textareas only, keep it consistent). |
| Semantics | Landmarks (`header`, `nav`, `main`, `aside`). One H1 per page. Lists for lists. Tables for tabular data. |
| Language | `<html lang="id">`. English content wrapped with `lang="en"` so screen readers and TTS switch pronunciation (replaces the `<i>` trick). |
| Live regions | SaveStatus, evaluation completion ("Evaluasi selesai: 3 kalimat perlu diperbaiki"), exercise feedback, and toasts use `aria-live="polite"`. Errors that block use `assertive`. |
| Diff highlights | Not colour-only: strikethrough or underline patterns + visually-hidden prefixes ("dihapus:", "ditambahkan:"). The full corrected sentence is also available as plain text. |
| Forms | Visible labels, error text programmatically associated, no placeholder-as-label. |
| Charts | Text summary + a "Lihat sebagai tabel" alternative. |
| Audio | Every audio has a visible transcript or text. Recording has a typing alternative. There is never autoplay. |
| Motion | §10 reduced-motion rules. |
| Target size | ≥ 44×44 px touch targets (stricter than the 24 px AA minimum). |
| Timeouts | No timed exercises by default. Session expiry preserves drafts. |
| Testing | axe-core in Playwright on all main routes (0 serious or critical). A manual NVDA + Chrome and VoiceOver + Safari pass on the journal workspace and evaluation before MVP sign-off. |

## 13. Dark and light themes

- **Default: follow the system** (`prefers-color-scheme`). The user can override (Sistem/Gelap/Terang), stored in the profile and mirrored in a cookie to avoid a flash on load (server-rendered `class="dark"`).
- Both themes use the same semantic tokens (§3). Components must not branch on the theme.
- Illustrations: line art uses `currentColor` and swaps automatically.
- Charts read token values at runtime and are re-checked in both themes.
- The preserved identity: dark = "candle-lit study" (near-black, gold), light = "parchment" (`#f7f5f0`, deep gold, ink text).

## 14. Responsive behaviour summary

| Breakpoint | Layout |
|---|---|
| < 640 px (mobile S) | Single column. Bottom tabs. The editor toggles ID/EN. Sentence cards full-width. Charts simplified (last 7 days). |
| 640-767 px (mobile L) | Same as above, 2-column stat tiles. |
| 768-1023 px (tablet) | Icon rail. 2-column dashboard. Editor side by side when landscape ≥ 900 px, otherwise toggled. |
| ≥ 1024 px (desktop) | Full sidebar. Side-by-side editors. 3-column dashboard. Tutor with context panel. |
| ≥ 1440 px | Content max-width caps (§5). Extra space becomes margins, not stretched lines. |

Tested at 360×800, 390×844, 768×1024, 1024×768, 1280×800, and 1920×1080 in Playwright screenshots (DESIGN §11).

## 15. Content and microcopy guidelines

- Address the user as **"kamu"** (friendly, consistent). Buttons are verbs ("Evaluasi", "Simpan", "Latih").
- Indonesian number and date format: `8 Des 2026`, `10.42`, thousands separator `.` (via `Intl` with `id-ID`).
- Grammar terms: use the English term + an Indonesian gloss the first time on a screen ("*present perfect* (sudah/pernah …)").
- Never call a stylistic suggestion a mistake. Never say "salah" for low-confidence issues ("mungkin kurang tepat").

## 16. Traceability to PRD

| UIUX section | PRD requirements |
|---|---|
| §8.2 Workspace | JRN-01..05, 12..16, EVAL-01..16, LIS-04 |
| §8.3 History | JRN-09..13, IMP-01 |
| §8.4 Dashboard | DASH-01..06, 10, GAM-01..03, 05 |
| §8.5 Progress | WEAK-02..10, DASH-08 |
| §8.6 Vocabulary | VOC-01..10 |
| §8.7 Practice | PRAC-01..08 |
| §8.8 Speaking | SPK-01..06, LIS-01..05 |
| §8.9 Tutor | TUT-01..07 |
| §8.10 | GAM-04, DASH-07, DASH-09 |
| §8.11-8.12 | ACC-01..06, IMP-01..05 |
| §12 | NFR-A11Y-01 |

## 17. Open UI decisions

| ID | Decision | Default | Consequence |
|---|---|---|---|
| U-1 | Mascot | **Decided (owner, 2026-12-08): in-house original SVG for MVP** | n/a |
| U-2 | Editor font | **Decided: Inter for MVP** | n/a |
| U-3 | Mobile navigation | **Decided: 5 tabs with "Latihan" as a hub** | n/a |
