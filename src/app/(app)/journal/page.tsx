import type { Metadata } from "next";
import Link from "next/link";
import { requirePageUser } from "@/lib/auth/session";
import { listJournals, listCategories } from "@/lib/server/journals";
import { ListJournalsSchema } from "@/lib/validation/journal";
import { Badge, ButtonLink, Card, PageTitle, inputCls } from "@/components/ui";
import { LocalDrafts } from "@/components/journal/local-drafts";
import { PinButton } from "@/components/journal/pin-button";

export const metadata: Metadata = { title: "Jurnal Saya" };

export default async function JournalList({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { user, profile } = await requirePageUser();
  const parsed = ListJournalsSchema.safeParse(await searchParams);
  const f = parsed.success ? parsed.data : {};
  const [{ items, hasMore, page }, cats] = await Promise.all([listJournals(user, f), listCategories(user)]);
  const qs = (p: number) => { const u = new URLSearchParams(Object.entries(f).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])); u.set("page", String(p)); return `?${u}`; };
  const fmt = (d: string) => new Date(d).toLocaleDateString("id-ID", { timeZone: profile.timezone, day: "numeric", month: "short", year: "numeric" });
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3"><PageTitle>Jurnal Saya</PageTitle><ButtonLink href="/journal/new">Tulis jurnal</ButtonLink></div>
      <LocalDrafts />
      <form className="grid gap-2 rounded-xl border border-line bg-surface p-3 sm:grid-cols-2 lg:grid-cols-6" role="search" aria-label="Cari dan saring jurnal">
        <label className="sr-only" htmlFor="q">Cari</label>
        <input id="q" name="q" defaultValue={f.q ?? ""} placeholder="Cari teks atau judul…" className={`${inputCls} lg:col-span-2`} />
        <label className="sr-only" htmlFor="status">Status</label>
        <select id="status" name="status" defaultValue={f.status ?? ""} className={inputCls}><option value="">Semua status</option><option value="draft">Draf</option><option value="evaluated">Sudah dievaluasi</option><option value="archived">Diarsipkan</option></select>
        <label className="sr-only" htmlFor="category">Kategori</label>
        <select id="category" name="category" defaultValue={f.category ?? ""} className={inputCls}><option value="">Semua kategori</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <label className="sr-only" htmlFor="difficulty">Tingkat</label>
        <select id="difficulty" name="difficulty" defaultValue={f.difficulty ?? ""} className={inputCls}><option value="">Semua tingkat</option><option value="santai">Santai</option><option value="menengah">Menengah</option><option value="menantang">Menantang</option></select>
        <button className="min-h-11 rounded-lg border border-line-strong px-3 text-sm">Terapkan</button>
      </form>
      {items.length === 0 ? (
        <Card><p>Belum ada jurnal yang cocok.</p><p className="mt-1 text-sm text-muted">Mulai dengan menulis jurnal pertama, atau <Link href="/import" className="underline">impor jurnal dari versi lama</Link>.</p></Card>
      ) : (
        <ul className="space-y-3">
          {items.map((j) => (
            <li key={j.id}>
              <Card className="flex gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
                    <time dateTime={j.written_at}>{fmt(j.written_at)}</time>
                    {j.category_name ? <Badge>{j.category_name}</Badge> : null}
                    {j.status === "evaluated" ? <Badge tone="emerald">Sudah dievaluasi</Badge> : <Badge>Draf</Badge>}
                    {j.outdated ? <Badge tone="amber">Evaluasi usang</Badge> : null}
                    {j.archived_at ? <Badge>Diarsipkan</Badge> : null}
                    <span className="tabular">{j.en_word_count} kata</span>
                  </div>
                  <Link href={`/journal/${j.id}`} className="mt-1 block font-semibold hover:underline">{j.title || j.id_excerpt.slice(0, 60) || "(tanpa judul)"}</Link>
                  <p className="truncate text-sm text-muted">{j.id_excerpt}</p>
                  <p className="truncate text-sm" lang="en">{j.en_excerpt}</p>
                </div>
                <PinButton id={j.id} pinned={j.is_pinned} />
              </Card>
            </li>
          ))}
        </ul>
      )}
      <nav className="flex justify-between" aria-label="Halaman">
        {page > 1 ? <Link className="underline" href={qs(page - 1)}>← Sebelumnya</Link> : <span />}
        {hasMore ? <Link className="underline" href={qs(page + 1)}>Berikutnya →</Link> : null}
      </nav>
    </div>
  );
}
