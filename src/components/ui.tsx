import clsx from "clsx";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-gold text-on-gold hover:opacity-90",
  secondary: "border border-line-strong bg-surface text-ink hover:bg-surface-2",
  ghost: "text-ink hover:bg-surface-2",
  danger: "border border-crimson text-crimson-text hover:bg-surface-2",
};
const base = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50";

export function Button({ variant = "primary", className, ...p }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button type="button" className={clsx(base, variants[variant], className)} {...p} />;
}
export function ButtonLink({ variant = "primary", className, ...p }: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={clsx(base, variants[variant], className)} {...p} />;
}
export function Card({ className, ...p }: ComponentProps<"section">) {
  return <section className={clsx("rounded-xl border border-line bg-surface p-5", className)} {...p} />;
}
export function PageTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <header className="mb-6">
      <h1 className="font-display text-[26px] leading-[34px] font-semibold md:text-[32px] md:leading-10">{children}</h1>
      {sub ? <p className="mt-1 text-muted">{sub}</p> : null}
    </header>
  );
}
export function Alert({ tone = "info", children, className }: { tone?: "info" | "error" | "success" | "warning"; children: ReactNode; className?: string }) {
  const t = { info: "border-sky text-ink", error: "border-crimson text-crimson-text", success: "border-emerald text-ink", warning: "border-amber text-ink" }[tone];
  return <div role={tone === "error" ? "alert" : "status"} className={clsx("rounded-lg border-l-4 bg-surface-2 px-4 py-3 text-sm", t, className)}>{children}</div>;
}
export function Field({ label, hint, children, id }: { label: string; hint?: string; children: ReactNode; id: string }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      {children}
      {hint ? <p className="text-xs text-muted" id={`${id}-hint`}>{hint}</p> : null}
    </div>
  );
}
export const inputCls = "w-full rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-ink placeholder:text-muted";
export function Badge({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "gold" | "crimson" | "emerald" | "amber" | "sky" }) {
  const t = { muted: "text-muted border-line-strong", gold: "text-gold border-gold", crimson: "text-crimson-text border-crimson", emerald: "text-emerald border-emerald", amber: "text-amber border-amber", sky: "text-sky border-sky" }[tone];
  return <span className={clsx("inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium", t)}>{children}</span>;
}
export function NotEnoughData({ needed }: { needed: number }) {
  return <span className="text-sm text-muted">Belum cukup data (butuh {needed} lagi)</span>;
}
