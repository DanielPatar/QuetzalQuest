import type { Metadata } from "next";
import { requirePageUser } from "@/lib/auth/session";
import { listWords, dueWords } from "@/lib/server/vocabulary";
import { ButtonLink, Card, PageTitle, Badge, inputCls } from "@/components/ui";
import { AddWord } from "@/components/vocabulary/add-word";
import { WordActions } from "@/components/vocabulary/word-actions";
export const metadata: Metadata = { title: "Kosakata" };

const STATUS = { new: "Baru", learning: "Dipelajari", learned: "Dikuasai" } as const;

export default async function VocabularyPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const { user, profile } = await requirePageUser();
  const sp = await searchParams;
  const status = ["new", "learning", "learned"].includes(sp.status ?? "") ? sp.status : undefined;
  const [words, due] = await Promise.all([listWords(user, { q: sp.q?.slice(0, 80), status }), dueWords(user, profile, 500)]);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageTitle sub="Kata dikuasai = interval ulangan minimal 21 hari dan penilaian terakhir minimal Bisa.">Kosakata</PageTitle>
        <div className="flex gap-2">
          <ButtonLink href="/vocabulary/review" aria-disabled={due.length === 0}>{due.length ? `Ulang ${due.length} kata` : "Tidak ada yang perlu diulang"}</ButtonLink>
          {words.length >= 4 ? <ButtonLink variant="secondary" href="/vocabulary/quiz">Kuis</ButtonLink> : null}
        </div>
      </div>
      <AddWord />
      <form role="search" className="flex flex-wrap gap-2" aria-label="Cari kosakata">
        <label htmlFor="vq" className="sr-only">Cari kata</label>
        <input id="vq" name="q" defaultValue={sp.q ?? ""} placeholder="Cari kata atau arti…" className={`${inputCls} max-w-xs`} />
        <label htmlFor="vs" className="sr-only">Status</label>
        <select id="vs" name="status" defaultValue={status ?? ""} className={`${inputCls} max-w-[12rem]`}><option value="">Semua status</option><option value="new">Baru</option><option value="learning">Dipelajari</option><option value="learned">Dikuasai</option></select>
        <button className="min-h-11 rounded-lg border border-line-strong px-3 text-sm">Terapkan</button>
      </form>
      {words.length === 0 ? <Card><p>Belum ada kosakata. Simpan kata dari hasil evaluasi jurnal, atau tambahkan manual di atas.</p></Card> : (
        <ul className="grid gap-3 md:grid-cols-2">
          {words.map((w) => (
            <li key={w.id}><Card className="space-y-1">
              <div className="flex flex-wrap items-center gap-2"><strong lang="en" className="text-lg">{w.term}</strong>{w.part_of_speech ? <span className="text-sm text-muted">{w.part_of_speech}</span> : null}{w.ipa ? <span className="text-sm text-muted" lang="en">{w.ipa}</span> : null}<Badge tone={w.status === "learned" ? "emerald" : w.status === "learning" ? "amber" : "muted"}>{STATUS[w.status as keyof typeof STATUS]}</Badge></div>
              {w.translation_id ? <p className="text-sm">{w.translation_id}</p> : null}
              {w.definition_en ? <p className="text-sm text-muted" lang="en">{w.definition_en}</p> : null}
              {w.context_sentence ? <p className="text-sm" lang="en">Kalimatmu: &quot;{w.context_sentence}&quot;</p> : null}
              {w.examples?.length ? <ul className="text-sm text-muted" lang="en">{w.examples.map((e) => <li key={e.en}>• {e.en}</li>)}</ul> : null}
              {w.usage_note_id ? <p className="text-sm text-muted">{w.usage_note_id}</p> : null}
              <WordActions id={w.id} term={w.term} translation={w.translation_id} />
            </Card></li>
          ))}
        </ul>
      )}
    </div>
  );
}
