import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requirePageUser } from "@/lib/auth/session";
import { getJournal, listCategories } from "@/lib/server/journals";
import { listEvaluations, getEvaluation } from "@/lib/server/evaluation";
import { ApiError } from "@/lib/http/errors";
import { Workspace } from "@/components/journal/workspace";

export const metadata: Metadata = { title: "Jurnal" };

export default async function JournalPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string; rev?: string }> }) {
  const { user, profile } = await requirePageUser();
  const { id } = await params;
  const sp = await searchParams;
  if (!z.uuid().safeParse(id).success) notFound();
  let journal = null;
  try { journal = await getJournal(user, id); } catch (e) { if (!(e instanceof ApiError && e.code === "NOT_FOUND")) throw e; }
  if (!journal && sp.new !== "1") notFound();
  const evaluations = journal ? await listEvaluations(user, id) : [];
  const chosen = evaluations.find((e) => String(e.revision) === sp.rev) ?? evaluations[0];
  const evaluation = chosen ? await getEvaluation(user, chosen.id) : null;
  const categories = await listCategories(user);
  return (
    <Workspace key={id} journalId={id} journal={journal} evaluations={evaluations} evaluation={evaluation} categories={categories}
      fontSize={profile.preferences.font_size ?? "m"} accent={profile.preferences.accent ?? "en-US"} aiConsent={Boolean(profile.ai_consent_at)} timeZone={profile.timezone} />
  );
}
