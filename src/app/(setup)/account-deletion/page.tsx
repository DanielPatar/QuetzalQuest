import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getVerifiedUser } from "@/lib/auth/session";
import { deletionStatus } from "@/lib/server/account";
import { DeletionStatusClient } from "./status-client";

export const metadata: Metadata = { title: "Penghapusan akun" };

export default async function DeletionPage() {
  const user = await getVerifiedUser();
  if (!user) return <DeletionStatusClient status="completed" reference={null} />;
  const req = await deletionStatus(user);
  if (!req) redirect("/dashboard");
  return <DeletionStatusClient status={req.status} reference={req.id} />;
}
