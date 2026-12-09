import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requirePageUser } from "@/lib/auth/session";
import { getSession } from "@/lib/server/practice";
import { ApiError } from "@/lib/http/errors";
import { PageTitle } from "@/components/ui";
import { PracticeSession } from "@/components/practice/session";
export const metadata: Metadata = { title: "Sesi latihan" };

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requirePageUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const s = await getSession(user, id).catch((e) => { if (e instanceof ApiError && e.code === "NOT_FOUND") notFound(); throw e; });
  return <div className="max-w-2xl space-y-4"><PageTitle>Sesi latihan</PageTitle><PracticeSession session={s} /></div>;
}
