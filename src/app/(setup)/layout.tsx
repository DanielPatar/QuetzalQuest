export default function SetupLayout({ children }: { children: React.ReactNode }) {
  return <main id="main" className="mx-auto max-w-xl px-4 py-10">{children}</main>;
}
