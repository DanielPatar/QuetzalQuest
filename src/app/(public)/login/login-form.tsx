"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Button, Field, inputCls, Alert } from "@/components/ui";

export function LoginForm({ next }: { next: string }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const redirectTo = () => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    const { error } = await supabaseBrowser().auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: redirectTo(), shouldCreateUser: true } });
    setState(error ? "error" : "sent");
  }
  async function google() {
    await supabaseBrowser().auth.signInWithOAuth({ provider: "google", options: { redirectTo: redirectTo() } });
  }
  return (
    <div className="mt-6 space-y-6">
      <form onSubmit={sendLink} className="space-y-3">
        <Field id="email" label="Email">
          <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
        </Field>
        <Button type="submit" disabled={state === "sending"} className="w-full">{state === "sending" ? "Mengirim…" : "Kirim tautan masuk"}</Button>
      </form>
      {state === "sent" ? <Alert tone="success">Tautan masuk sudah dikirim ke <strong>{email}</strong>. Buka email itu di perangkat ini. Tautan berlaku 1 jam.</Alert> : null}
      {state === "error" ? <Alert tone="error">Tautan gagal dikirim. Periksa alamat email atau coba lagi beberapa menit lagi.</Alert> : null}
      <div className="flex items-center gap-3 text-sm text-muted"><span className="h-px flex-1 bg-line" />atau<span className="h-px flex-1 bg-line" /></div>
      <Button variant="secondary" className="w-full" onClick={google}>Masuk dengan Google</Button>
      <p className="text-sm text-muted">Tidak bisa masuk? <a className="underline" href="/help/login">Lihat bantuan masuk</a>.</p>
    </div>
  );
}
