import type { Metadata } from "next";
import Link from "next/link";
import { requirePageUser } from "@/lib/auth/session";
import { Card, PageTitle } from "@/components/ui";
import { DeleteAccount } from "./delete-account";
export const metadata: Metadata = { title: "Pengaturan akun" };

export default async function AccountPage() {
  const { user } = await requirePageUser();
  return (
    <div className="max-w-2xl space-y-4">
      <PageTitle sub={user.email ?? undefined}>Pengaturan akun</PageTitle>
      <Card><h2 className="font-semibold">Impor jurnal lama</h2><p className="mt-1 text-sm text-muted">Pindahkan jurnal dari versi QuetzalQuest sebelumnya yang tersimpan di browser ini.</p><Link className="mt-2 inline-block underline" href="/import">Buka impor</Link></Card>
      <Card><h2 className="font-semibold">Ekspor data</h2><p className="mt-1 text-sm text-muted">Unduh semua datamu dalam satu file JSON.</p><a className="mt-2 inline-block underline" href="/api/me/export" download>Unduh ekspor</a></Card>
      <DeleteAccount />
    </div>
  );
}
