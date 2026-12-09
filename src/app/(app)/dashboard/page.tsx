import type { Metadata } from "next";
import Link from "next/link";
import { requirePageUser } from "@/lib/auth/session";
import { dashboardSummary } from "@/lib/server/insights";
import { Card, PageTitle, ButtonLink, NotEnoughData } from "@/components/ui";

export const metadata: Metadata = { title: "Dasbor" };

export default async function Dashboard() {
  const { user, profile } = await requirePageUser();
  const s = await dashboardSummary(user, profile);
  const goal = profile.goals.daily_words;
  const pct = Math.min(100, Math.round((s.wordsToday / goal) * 100));
  const xpIn = s.xp.total - s.xp.levelStartXp, xpSpan = s.xp.nextLevelXp - s.xp.levelStartXp;
  return (
    <div className="space-y-6">
      <PageTitle sub="Semua angka di sini dihitung dari aktivitasmu yang tercatat.">Halo{profile.display_name ? `, ${profile.display_name}` : ""}</PageTitle>
      <Card className="border-gold" aria-labelledby="next">
        <h2 id="next" className="text-sm font-medium text-muted">Langkah berikutnya</h2>
        <p className="mt-1 text-lg">{s.nextStep.reasonId}</p>
        <ButtonLink href={s.nextStep.href} className="mt-3">
          {{ self_correct: "Perbaiki kalimat", review_vocabulary: "Ulang kosakata", practice: "Mulai latihan", write_journal: "Tulis jurnal", speaking_challenge: "Latihan berbicara", free_choice: "Lihat progres" }[s.nextStep.type]}
        </ButtonLink>
      </Card>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card><h2 className="text-sm text-muted">Hari beruntun</h2><p className="mt-1 text-3xl font-semibold tabular">{s.streak.current}</p>
          <p className="text-xs text-muted">{s.streak.activeToday ? "Hari ini sudah dihitung." : "Selesaikan 1 aktivitas belajar hari ini untuk mempertahankannya."} Terpanjang: {s.streak.longest}</p></Card>
        <Card><h2 className="text-sm text-muted">Level</h2><p className="mt-1 text-3xl font-semibold tabular">{s.xp.level}</p>
          <div className="mt-2 h-2 rounded bg-surface-2" role="progressbar" aria-label="XP menuju level berikutnya" aria-valuemin={0} aria-valuemax={xpSpan} aria-valuenow={xpIn}><div className="h-2 rounded bg-gold" style={{ width: `${Math.round((xpIn / xpSpan) * 100)}%` }} /></div>
          <p className="mt-1 text-xs text-muted tabular">{s.xp.total} XP · {s.xp.nextLevelXp - s.xp.total} XP lagi · hari ini +{s.xp.today}</p></Card>
        <Card><h2 className="text-sm text-muted">Kata hari ini</h2><p className="mt-1 text-3xl font-semibold tabular">{s.wordsToday}<span className="text-base text-muted">/{goal}</span></p>
          <div className="mt-2 h-2 rounded bg-surface-2" role="progressbar" aria-label="Target kata harian" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><div className="h-2 rounded bg-emerald" style={{ width: `${pct}%` }} /></div>
          <p className="mt-1 text-xs text-muted">Dari jurnal yang sudah dievaluasi hari ini. Waktu belajar tercatat: {s.activeMinutesToday} menit.</p></Card>
        <Card><h2 className="text-sm text-muted">Akurasi grammar (30 hari)</h2>
          {s.accuracy.value === null ? <p className="mt-2"><NotEnoughData needed={s.accuracy.needed} /></p> : <p className="mt-1 text-3xl font-semibold tabular">{Math.round(s.accuracy.value * 100)}%</p>}
          <p className="text-xs text-muted tabular">Dari {s.accuracy.n} kalimat evaluasi pertama.</p></Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="font-display text-xl font-semibold">Kelemahan yang berulang</h2>
          {s.recurring.length === 0 ? <p className="mt-2 text-sm text-muted">Belum ada pola kesalahan berulang (minimal 3 kesalahan dari 2 sumber dalam 30 hari).</p> : (
            <ul className="mt-2 space-y-2">{s.recurring.map((r) => (
              <li key={r.slug} className="text-sm"><Link className="font-medium text-gold underline" href={`/practice?skill=${encodeURIComponent(r.slug)}`}>Latih {r.name_id}</Link> <span className="text-muted tabular">· {r.errors_30d} kesalahan</span>
                {r.examples[0]?.wrong ? <p className="text-muted" lang="en">&quot;{r.examples[0].wrong}&quot; → &quot;{r.examples[0].right}&quot;</p> : null}</li>
            ))}</ul>)}
        </Card>
        <Card>
          <h2 className="font-display text-xl font-semibold">Ringkasan</h2>
          <ul className="mt-2 space-y-1 text-sm tabular">
            <li>{s.journals.total} jurnal ({s.journals.evaluated} sudah dievaluasi)</li>
            <li>{s.vocabulary.saved} kosakata disimpan, {s.vocabulary.learned} sudah dikuasai, {s.vocabulary.due} perlu diulang</li>
          </ul>
          <div className="mt-3 flex flex-wrap gap-2"><ButtonLink variant="secondary" href="/journal/new">Tulis jurnal</ButtonLink><ButtonLink variant="secondary" href="/progress">Lihat progres</ButtonLink></div>
        </Card>
      </div>
    </div>
  );
}
