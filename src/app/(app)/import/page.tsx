import type { Metadata } from "next";
import { requirePageUser } from "@/lib/auth/session";
import { PageTitle } from "@/components/ui";
import { ImportClient } from "./import-client";
export const metadata: Metadata = { title: "Impor jurnal lama" };

export default async function ImportPage() {
  await requirePageUser();
  return <div className="max-w-2xl space-y-4"><PageTitle sub="Jurnal dari versi lama tersimpan di browser ini. Data itu baru dikirim ke akunmu setelah kamu setuju.">Impor jurnal lama</PageTitle><ImportClient /></div>;
}
