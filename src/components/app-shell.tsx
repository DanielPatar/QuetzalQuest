"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useState } from "react";
import clsx from "clsx";
import { LayoutDashboard, BookOpen, MessageCircle, Languages, PencilRuler, Mic, TrendingUp, Award, Calendar, User, Settings, SlidersHorizontal, Flame, MoreHorizontal, Dumbbell, PenLine } from "lucide-react";
import type { NavSection } from "./nav";
import { ThemeToggle } from "./theme-toggle";
import { SignOutButton } from "./sign-out";

const ICONS = { LayoutDashboard, BookOpen, MessageCircle, Languages, PencilRuler, Mic, TrendingUp, Award, Calendar, User, Settings, SlidersHorizontal };

export function AppShell({ sections, streak, level, children }: { sections: NavSection[]; streak: number; level: number; children: React.ReactNode }) {
  const path = usePathname();
  const [sheet, setSheet] = useState<null | "latihan" | "lainnya">(null);
  const active = (href: string) => path === href || path.startsWith(href + "/");
  const all = sections.flatMap((s) => s.items);
  const practiceItems = all.filter((i) => ["/vocabulary", "/practice", "/speaking"].includes(i.href));
  const moreItems = all.filter((i) => ["/progress", "/achievements", "/calendar", "/settings/profile", "/settings/account", "/settings/preferences"].includes(i.href));
  const tab = (href: string, label: string, Icon: typeof Flame) => (
    <Link href={href} aria-current={active(href) ? "page" : undefined} className={clsx("flex flex-1 flex-col items-center gap-0.5 py-2 text-xs", active(href) ? "text-gold" : "text-muted")}>
      <Icon aria-hidden size={20} />{label}
    </Link>
  );
  return (
    <div className="min-h-screen md:flex">
      <aside className="hidden w-[248px] shrink-0 flex-col border-r border-line bg-surface md:flex" aria-label="Navigasi utama">
        <Link href="/dashboard" className="flex items-center gap-2 px-5 py-4 font-display text-lg font-semibold">
          <Image src="/brand/quetzal-mark.svg" alt="" width={32} height={32} /> QuetzalQuest
        </Link>
        <nav className="flex-1 space-y-5 px-3">
          {sections.map((s) => (
            <div key={s.label}>
              <p className="px-2 pb-1 text-xs font-medium tracking-wide text-muted">{s.label}</p>
              <ul>
                {s.items.map((i) => {
                  const Icon = ICONS[i.icon as keyof typeof ICONS];
                  return (
                    <li key={i.href}>
                      <Link href={i.href} aria-current={active(i.href) ? "page" : undefined}
                        className={clsx("flex min-h-10 items-center gap-3 rounded-lg px-2 text-sm", active(i.href) ? "bg-surface-2 font-semibold text-gold" : "text-ink hover:bg-surface-2")}>
                        <Icon aria-hidden size={18} />{i.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="space-y-2 border-t border-line p-4 text-sm">
          <p className="flex items-center gap-2"><Flame aria-hidden size={16} className="text-amber" /><span className="tabular">{streak}</span> hari beruntun · Level <span className="tabular">{level}</span></p>
          <SignOutButton />
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-surface/95 px-4 backdrop-blur">
          <Link href="/dashboard" className="flex items-center gap-2 font-display font-semibold md:hidden"><Image src="/brand/quetzal-mark.svg" alt="" width={28} height={28} />QuetzalQuest</Link>
          <span className="hidden md:block" />
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1 text-sm md:hidden" aria-label={`${streak} hari beruntun`}><Flame aria-hidden size={16} className="text-amber" /><span className="tabular">{streak}</span></span>
            <ThemeToggle />
            {!path.startsWith("/journal/") ? <Link href="/journal/new" className="hidden min-h-10 items-center gap-2 rounded-lg bg-gold px-3 text-sm font-medium text-on-gold md:inline-flex"><PenLine aria-hidden size={16} />Tulis jurnal</Link> : null}
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-6 md:pb-10">{children}</main>
      </div>
      <nav aria-label="Navigasi bawah" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface md:hidden">
        {tab("/dashboard", "Dasbor", LayoutDashboard)}
        {tab("/journal", "Jurnal", BookOpen)}
        <button type="button" aria-expanded={sheet === "latihan"} aria-controls="sheet-latihan" onClick={() => setSheet(sheet === "latihan" ? null : "latihan")}
          className={clsx("flex flex-1 flex-col items-center gap-0.5 py-2 text-xs", practiceItems.some((i) => active(i.href)) ? "text-gold" : "text-muted")}><Dumbbell aria-hidden size={20} />Latihan</button>
        {all.some((i) => i.href === "/tutor") ? tab("/tutor", "Tutor", MessageCircle) : null}
        <button type="button" aria-expanded={sheet === "lainnya"} aria-controls="sheet-lainnya" onClick={() => setSheet(sheet === "lainnya" ? null : "lainnya")}
          className={clsx("flex flex-1 flex-col items-center gap-0.5 py-2 text-xs", moreItems.some((i) => active(i.href)) ? "text-gold" : "text-muted")}><MoreHorizontal aria-hidden size={20} />Lainnya</button>
      </nav>
      {sheet ? (
        <div className="fixed inset-0 z-20 bg-black/40 md:hidden" onClick={() => setSheet(null)}>
          <div id={`sheet-${sheet}`} role="dialog" aria-label={sheet === "latihan" ? "Latihan" : "Lainnya"} className="absolute inset-x-0 bottom-14 rounded-t-2xl border-t border-line bg-surface p-4" onClick={(e) => e.stopPropagation()}>
            <ul className="space-y-1">
              {(sheet === "latihan" ? practiceItems : moreItems).map((i) => (
                <li key={i.href}><Link href={i.href} onClick={() => setSheet(null)} className="flex min-h-11 items-center rounded-lg px-3 hover:bg-surface-2">{i.label}</Link></li>
              ))}
              {sheet === "lainnya" ? <li className="px-3 pt-2"><SignOutButton /></li> : null}
            </ul>
          </div>
        </div>
      ) : null}
    </div>
  );
}
