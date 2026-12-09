"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ClientApiError } from "@/lib/http/client";
import { Alert, Button, Card, inputCls } from "@/components/ui";

type Action = { type: string; href: string; label: string };
type Msg = { id: string; role: "user" | "tutor"; content: string; actions: Action[]; created_at: string };

export function TutorChat({ conversations, initial, aiConsent }: { conversations: Array<{ id: string; title: string }>; initial: { id: string; title: string; messages: Msg[] } | null; aiConsent: boolean }) {
  const [convId, setConvId] = useState<string | null>(initial?.id ?? null);
  const [messages, setMessages] = useState<Msg[]>(initial?.messages ?? []);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    const m = text.trim();
    if (!m) return;
    setBusy(true); setErr(null);
    setMessages((x) => [...x, { id: `local-${x.length}`, role: "user", content: m, actions: [], created_at: new Date().toISOString() }]);
    setText("");
    try {
      const r = await api<{ conversationId: string; reply: Msg }>("/api/tutor/messages", { body: { conversationId: convId, message: m } });
      setMessages((x) => [...x, r.reply]);
      if (!convId) { setConvId(r.conversationId); window.history.replaceState(null, "", `/tutor/${r.conversationId}`); }
    } catch (e) {
      if (e instanceof ClientApiError && e.data.conversation_id && !convId) setConvId(String(e.data.conversation_id));
      setErr(e instanceof ClientApiError ? e.userMessage : "Gagal."); setText(m);
    } finally { setBusy(false); }
  }
  return (
    <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
      <nav aria-label="Percakapan" className="space-y-1">
        <Link href="/tutor" className="block rounded-lg px-3 py-2 text-sm font-medium text-gold hover:bg-surface-2">+ Percakapan baru</Link>
        {conversations.map((c) => <Link key={c.id} href={`/tutor/${c.id}`} aria-current={c.id === convId ? "page" : undefined} className="block truncate rounded-lg px-3 py-2 text-sm hover:bg-surface-2">{c.title}</Link>)}
      </nav>
      <Card className="flex min-h-[28rem] flex-col">
        <ol className="flex-1 space-y-3 overflow-y-auto" aria-live="polite" aria-label="Pesan">
          {messages.length === 0 ? <li className="text-sm text-muted">Tanyakan apa saja tentang belajar bahasa Inggrismu, mis. &quot;Kesalahan apa yang paling sering aku buat?&quot; atau &quot;Jelaskan beda since dan for&quot;.</li> : null}
          {messages.map((m) => (
            <li key={m.id} className={m.role === "user" ? "ml-auto max-w-[85%] rounded-xl bg-surface-2 px-3 py-2" : "max-w-[85%]"}>
              <p className="sr-only">{m.role === "user" ? "Kamu:" : "Tutor:"}</p>
              <p className="whitespace-pre-wrap">{m.content}</p>
              {m.actions?.length ? <div className="mt-2 flex flex-wrap gap-2">{m.actions.map((a) => <Link key={a.href} href={a.href} className="rounded-lg border border-gold px-3 py-1 text-sm text-gold">{a.label}</Link>)}</div> : null}
            </li>
          ))}
          {busy ? <li className="text-sm text-muted" role="status">Tutor sedang menulis…</li> : null}
        </ol>
        {err ? <Alert tone="error" className="mt-2">{err}</Alert> : null}
        {!aiConsent ? <Alert tone="warning" className="mt-2">Tutor membutuhkan persetujuan AI. <Link className="underline" href="/settings/profile">Aktifkan di Profil</Link>.</Alert> : (
          <form onSubmit={send} className="mt-3 flex gap-2">
            <label htmlFor="msg" className="sr-only">Pesan untuk tutor</label>
            <textarea id="msg" rows={2} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") void send(); }} className={inputCls} />
            <Button type="submit" disabled={busy || !text.trim()}>Kirim</Button>
          </form>
        )}
        {convId ? <button type="button" className="mt-2 self-end text-xs text-muted underline" onClick={async () => { if (window.confirm("Hapus percakapan ini?")) { await api(`/api/tutor/conversations/${convId}`, { method: "DELETE" }).catch(() => {}); router.push("/tutor"); router.refresh(); } }}>Hapus percakapan</button> : null}
      </Card>
    </div>
  );
}
