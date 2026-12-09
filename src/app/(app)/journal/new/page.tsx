"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** New journal: a client UUID is created first so a retried create is idempotent and reloads keep the draft (DESIGN §5.6.2). */
export default function NewJournal() {
  const router = useRouter();
  useEffect(() => { router.replace(`/journal/${crypto.randomUUID()}?new=1`); }, [router]);
  return <p role="status" className="text-muted">Menyiapkan jurnal baru…</p>;
}
