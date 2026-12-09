import type { Metadata } from "next";
import Link from "next/link";
import { requirePageUser } from "@/lib/auth/session";
import { progressDetail } from "@/lib/server/insights";
import { Card, PageTitle, NotEnoughData } from "@/components/ui";
import type { Gated } from "@/lib/learning/metrics";
export const metadata: Metadata = { title: "Progres Saya" };

const pct = (g: Gated) => (g.value === null ? null : Math.round(g.value * 100));

export default async function ProgressPage() {
  const { user, profile } = await requirePageUser();
  const p = await progressDetail(user, profile);
  const cur = pct(p.accuracy.current), prev = pct(p.accuracy.previous);
  return (
    <div className="space-y-6">
      <PageTitle sub="Semua angka berasal dari evaluasi pertama setiap jurnal dan jawaban latihanmu. Tanpa data yang cukup, angka tidak ditampilkan.">Progres Saya</PageTitle>
      <div className="grid gap-4 md:grid-cols-2">
        <Card><h2 className="font-semibold">Akurasi grammar</h2>
          {cur === null ? <p className="mt-2"><NotEnoughData needed={(p.accuracy.current as { needed: number }).needed} /></p> : <p className="mt-1 text-3xl font-semibold tabular">{cur}%</p>}
          <p className="text-sm text-muted tabular">30 hari terakhir · {p.accuracy.current.n} kalimat.{cur !== null && prev !== null ? ` 30 hari sebelumnya: ${prev}% (${cur > prev ? "naik" : cur < prev ? "turun" : "sama"}).` : " Tren muncul jika kedua periode punya cukup data."}</p></Card>
        <Card><h2 className="font-semibold">Kosakata</h2><p className="mt-1 tabular">{p.vocabulary.saved} disimpan · {p.vocabulary.learned} dikuasai</p>
          <p className="text-sm text-muted">Kesalahan pilihan kata per 100 kata (30 hari): {p.vocabulary.word_choice_per_100 ?? "belum cukup data"}</p></Card>
      </div>
      <Card><h2 className="font-display text-xl font-semibold">Kesalahan paling sering (30 hari)</h2>
        {p.top.length === 0 ? <p className="mt-2 text-sm text-muted">Belum ada kesalahan tercatat.</p> : (
          <ol className="mt-2 space-y-2">{p.top.map((t) => (
            <li key={t.slug} className="text-sm"><Link href={`/practice?skill=${encodeURIComponent(t.slug)}`} className="font-medium underline">{t.name_id}</Link> <span className="tabular text-muted">· {t.errors_30d} kesalahan dari {t.sources_30d} sumber</span>
              {t.examples.filter((e) => e.wrong).map((e, i) => <p key={i} className="text-muted" lang="en">&quot;{e.wrong}&quot; → &quot;{e.right}&quot;</p>)}</li>))}</ol>)}
      </Card>
      <Card><h2 className="font-display text-xl font-semibold">Akurasi tenses <span className="text-sm font-normal text-muted">(berdasarkan analisis AI)</span></h2>
        {p.tense.length === 0 ? <p className="mt-2 text-sm text-muted">Belum ada data tenses.</p> : (
          <table className="mt-2 w-full text-sm"><thead><tr className="text-left text-muted"><th className="py-1">Tense</th><th>Dipakai</th><th>Salah</th><th>Akurasi</th></tr></thead>
            <tbody>{p.tense.map((t) => <tr key={t.slug} className="border-t border-line"><td className="py-1">{t.name_id}</td><td className="tabular">{t.uses}</td><td className="tabular">{t.errors}</td>
              <td>{t.accuracy.value === null ? <NotEnoughData needed={t.accuracy.needed} /> : <span className="tabular">{Math.round(t.accuracy.value * 100)}%</span>}</td></tr>)}</tbody></table>)}
      </Card>
      <Card><h2 className="font-display text-xl font-semibold">Keterampilan terlemah dan terkuat</h2>
        {p.skillRates.length === 0 ? <p className="mt-2 text-sm text-muted">Butuh minimal 10 kesempatan per keterampilan.</p> : (
          <ul className="mt-2 space-y-1 text-sm">{p.skillRates.map((s) => <li key={s.slug} className="tabular">{s.name_id}: {Math.round(s.rate * 100)}% salah dari {s.opportunities} kesempatan</li>)}</ul>)}
        <p className="mt-2 text-xs text-muted">Untuk keterampilan non-tense, kesempatan dihitung dari jumlah kalimat yang dievaluasi (perkiraan).</p>
      </Card>
      <Card><h2 className="font-display text-xl font-semibold">Per bulan</h2>
        {p.monthly.length === 0 ? <p className="mt-2 text-sm text-muted">Belum ada aktivitas.</p> : (
          <table className="mt-2 w-full text-sm"><thead><tr className="text-left text-muted"><th className="py-1">Bulan</th><th>Jurnal</th><th>Soal</th><th>Ulasan kata</th><th>XP</th></tr></thead>
            <tbody>{p.monthly.map((m) => <tr key={m.month} className="border-t border-line tabular"><td className="py-1">{m.month}</td><td>{m.journals}</td><td>{m.exercises}</td><td>{m.reviews}</td><td>{m.xp}</td></tr>)}</tbody></table>)}
      </Card>
      <Card><h2 className="font-semibold">Level</h2><p className="text-sm">Level yang kamu pilih: <strong>{p.selfLevel}</strong>.{p.cefr.length ? ` Perkiraan AI dari tulisanmu (bukan sertifikasi): ${p.cefr.map((c) => `${c.cefr_estimate} ×${c.n}`).join(", ")}.` : " Perkiraan AI muncul setelah jurnal dengan minimal 80 kata dievaluasi."}</p></Card>
    </div>
  );
}
