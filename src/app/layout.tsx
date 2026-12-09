import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Inter, Playfair_Display } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const playfair = Playfair_Display({ subsets: ["latin"], variable: "--font-playfair", weight: ["600"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "QuetzalQuest", template: "%s · QuetzalQuest" },
  description: "Jurnal belajar bahasa Inggris: tulis dalam bahasa Indonesia, terjemahkan sendiri, pahami kesalahanmu.",
  icons: { icon: "/brand/quetzal-mark.svg" },
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: dark)", color: "#0b0d10" }, { media: "(prefers-color-scheme: light)", color: "#f7f5f0" }] };

// Applies the saved theme (system by default) before first paint, so there is no flash.
const THEME_SCRIPT = `try{var t=localStorage.getItem('qq-theme')||'system';var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);var f=localStorage.getItem('qq-font');if(f)document.documentElement.dataset.font=f;if(localStorage.getItem('qq-reduced-motion')==='1')document.documentElement.classList.add('reduced-motion')}catch(e){}`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="id" className={`${inter.variable} ${playfair.variable}`} suppressHydrationWarning>
      <head>
        {/* Static constant script, CSP-nonce protected; the only allowed use (no user data). */}
        {/* eslint-disable-next-line react/no-danger */}
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2">Lewati ke konten utama</a>
        {children}
      </body>
    </html>
  );
}
