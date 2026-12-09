"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pin, PinOff } from "lucide-react";
import { api } from "@/lib/http/client";

export function PinButton({ id, pinned }: { id: string; pinned: boolean }) {
  const [p, setP] = useState(pinned);
  const router = useRouter();
  return (
    <button type="button" aria-pressed={p} aria-label={p ? "Lepas sematan" : "Sematkan jurnal"} className="inline-flex size-10 items-center justify-center rounded-lg hover:bg-surface-2"
      onClick={async () => { setP(!p); try { await api(`/api/journals/${id}`, { method: "PATCH", body: { isPinned: !p } }); router.refresh(); } catch { setP(p); } }}>
      {p ? <PinOff aria-hidden size={18} className="text-gold" /> : <Pin aria-hidden size={18} />}
    </button>
  );
}
