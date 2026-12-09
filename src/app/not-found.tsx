import Link from "next/link";
export default function NotFound() {
  return <main id="main" className="mx-auto max-w-xl px-4 py-16 text-center"><h1 className="font-display text-3xl font-semibold">Halaman tidak ditemukan</h1><p className="mt-2 text-muted">Halaman ini tidak ada atau bukan milikmu.</p><Link href="/" className="mt-4 inline-block underline">Kembali ke beranda</Link></main>;
}
