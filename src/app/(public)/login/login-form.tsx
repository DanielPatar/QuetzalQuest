"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Button, Field, inputCls, Alert } from "@/components/ui";

type State = "idle" | "sending" | "sent" | "rate_limited" | "error";

/**
 * Email sign-in: one email carries both a link and a one-time code (Supabase templates must include
 * {{ .Token }}, see docs/DEPLOYMENT.md §2). The code works on any device and can't be consumed by
 * email link scanners, which is a common cause of "otp_expired" on school/company mailboxes.
 */
export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<State>("idle");
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const redirectTo = () => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    setCodeError(null);
    const { error } = await supabaseBrowser().auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: redirectTo(), shouldCreateUser: true } });
    if (!error) return setState("sent");
    setState(error.status === 429 || /rate limit/i.test(error.message) ? "rate_limited" : "error");
  }
  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    setVerifying(true);
    setCodeError(null);
    const { error } = await supabaseBrowser().auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" });
    setVerifying(false);
    if (error) return setCodeError("Kode salah atau sudah kedaluwarsa. Periksa lagi, atau minta kode baru.");
    router.replace(next);
    router.refresh();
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
      {state === "sent" ? (
        <div className="space-y-3">
          <Alert tone="success">Tautan masuk dan kode sudah dikirim ke <strong>{email}</strong>. Klik tautannya di perangkat ini, atau ketik kodenya di bawah. Berlaku 1 jam.</Alert>
          <form onSubmit={verifyCode} className="space-y-3">
            <Field id="otp" label="Kode dari email">
              <input id="otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" maxLength={10} required value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className={`${inputCls} tracking-widest tabular`} />
            </Field>
            <Button type="submit" variant="secondary" disabled={verifying || code.length < 6} className="w-full">{verifying ? "Memeriksa…" : "Masuk dengan kode"}</Button>
            {codeError ? <p role="alert" className="text-sm text-crimson-text">{codeError}</p> : null}
          </form>
        </div>
      ) : null}
      {state === "rate_limited" ? <Alert tone="error">Terlalu banyak permintaan email. Tunggu beberapa menit lalu coba lagi, atau masuk dengan Google.</Alert> : null}
      {state === "error" ? <Alert tone="error">Tautan gagal dikirim. Periksa alamat email atau coba lagi beberapa menit lagi.</Alert> : null}
      <div className="flex items-center gap-3 text-sm text-muted"><span className="h-px flex-1 bg-line" />atau<span className="h-px flex-1 bg-line" /></div>
      <Button variant="secondary" className="w-full" onClick={google}>Masuk dengan Google</Button>
      <p className="text-sm text-muted">Tidak bisa masuk? <a className="underline" href="/help/login">Lihat bantuan masuk</a>.</p>
    </div>
  );
}
