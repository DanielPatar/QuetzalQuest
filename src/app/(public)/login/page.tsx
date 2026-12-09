import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getVerifiedUser } from "@/lib/auth/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Masuk" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; reauth?: string }> }) {
  const sp = await searchParams;
  if (sp.reauth !== "1" && (await getVerifiedUser())) redirect("/dashboard");
  const next = sp.next && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "/dashboard";
  return (
    <div className="mx-auto max-w-md">
      <h1 className="font-display text-3xl font-semibold">Masuk ke QuetzalQuest</h1>
      {sp.reauth === "1" ? <p className="mt-2 text-sm">Masuk ulang untuk mengonfirmasi bahwa ini kamu.</p> : null}
      <p className="mt-2 text-muted">Tanpa kata sandi. Kami kirim tautan dan kode masuk ke emailmu, atau masuk dengan Google.</p>
      {sp.error ? <p role="alert" className="mt-4 rounded-lg border-l-4 border-crimson bg-surface-2 px-4 py-3 text-sm text-crimson-text">Tautan masuk tidak valid atau sudah kedaluwarsa. Tautan hanya bisa dipakai sekali, dan pemindai keamanan email kadang membukanya lebih dulu. Minta tautan baru lalu ketik kodenya, atau masuk dengan Google.</p> : null}
      <LoginForm next={next} />
    </div>
  );
}
