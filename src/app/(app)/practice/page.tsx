import type { Metadata } from "next";
import Link from "next/link";
import { requirePageUser } from "@/lib/auth/session";
import { listSessions } from "@/lib/server/practice";
import { withUser } from "@/lib/db/context";
import { Card, PageTitle } from "@/components/ui";
import { StartPractice } from "@/components/practice/start";
export const metadata: Metadata = { title: "Latihan Grammar" };

export default async function PracticeHub({ searchParams }: { searchParams: Promise<{ skill?: string }> }) {
  const { user } = await requirePageUser();
  const sp = await searchParams;
  const [sessions, skills] = await Promise.all([
    listSessions(user),
    withUser(user, async (db) => (await db.query<{ slug: string; name_id: string; category: string }>("select slug, name_id, category from skills where category not in ('naturalness','context') order by category, slug")).rows),
  ]);
  return (
    <div className="space-y-6">
      <PageTitle sub="10 soal per sesi. Soal dipilih dari kelemahanmu yang tercatat; tanpa data, mengikuti level yang kamu pilih.">Latihan Grammar</PageTitle>
      <StartPractice skills={skills} initialSkill={skills.some((s) => s.slug === sp.skill) ? sp.skill : undefined} />
      <Card>
        <h2 className="font-display text-xl font-semibold">Sesi terakhir</h2>
        {sessions.length === 0 ? <p className="mt-2 text-sm text-muted">Belum ada sesi.</p> : (
          <ul className="mt-2 space-y-1 text-sm">{sessions.map((s) => (
            <li key={s.id}><Link className="underline" href={`/practice/session/${s.id}`}>{new Date(s.started_at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}</Link>
              <span className="text-muted tabular"> · {s.answered} dijawab{s.completed_at ? ` · skor ${Math.round(Number(s.score) * 100)}%` : " · belum selesai"}</span></li>))}</ul>)}
      </Card>
    </div>
  );
}
