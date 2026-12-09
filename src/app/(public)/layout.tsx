import Link from "next/link";
import Image from "next/image";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center gap-2 font-display text-lg font-semibold">
            <Image src="/brand/quetzal-mark.svg" alt="" width={32} height={32} /> QuetzalQuest
          </Link>
          <Link href="/login" className="text-sm font-medium text-gold underline-offset-4 hover:underline">Masuk</Link>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-10">{children}</main>
      <footer className="border-t border-line py-6 text-center text-sm text-muted">
        <nav aria-label="Tautan kebijakan" className="flex justify-center gap-4">
          <Link href="/privacy" className="hover:underline">Kebijakan Privasi</Link>
          <Link href="/terms" className="hover:underline">Ketentuan Layanan</Link>
          <Link href="/help/login" className="hover:underline">Bantuan masuk</Link>
        </nav>
      </footer>
    </div>
  );
}
