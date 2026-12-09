"use client";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <main id="main" className="mx-auto max-w-xl px-4 py-16 text-center"><h1 className="font-display text-3xl font-semibold">Terjadi kesalahan</h1><p className="mt-2 text-muted">Tulisanmu yang belum tersinkron tetap aman di perangkat ini.</p><button type="button" onClick={reset} className="mt-4 underline">Coba lagi</button></main>;
}
