"use client";
import { useEffect, useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

export type Theme = "system" | "light" | "dark";
const listeners = new Set<() => void>();
function read(): Theme { try { return (localStorage.getItem("qq-theme") as Theme) || "system"; } catch { return "system"; } }
function subscribe(cb: () => void) { listeners.add(cb); window.addEventListener("storage", cb); return () => { listeners.delete(cb); window.removeEventListener("storage", cb); }; }

export function applyTheme(t: Theme) {
  try { localStorage.setItem("qq-theme", t); } catch { /* storage unavailable */ }
  const dark = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  listeners.forEach((l) => l());
}

/** Cycles System → Terang → Gelap. Default is System (UIUX decision). */
export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, read, () => "system" as Theme);
  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const on = () => { if (read() === "system") applyTheme("system"); };
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const next: Record<Theme, Theme> = { system: "light", light: "dark", dark: "system" };
  const label: Record<Theme, string> = { system: "Tema: ikuti sistem", light: "Tema: terang", dark: "Tema: gelap" };
  const Icon = theme === "system" ? Monitor : theme === "light" ? Sun : Moon;
  return (
    <button type="button" aria-label={`${label[theme]}. Ganti tema`} title={label[theme]} className="inline-flex size-10 items-center justify-center rounded-lg hover:bg-surface-2"
      onClick={() => { const n = next[theme]; applyTheme(n); fetch("/api/me/profile", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ preferences: { theme: n } }) }).catch(() => {}); }}>
      <Icon aria-hidden size={18} />
    </button>
  );
}
