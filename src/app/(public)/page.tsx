import { redirect } from "next/navigation";
import { ButtonLink, Card } from "@/components/ui";
import { getVerifiedUser } from "@/lib/auth/session";

export default async function Landing() {
  if (await getVerifiedUser()) redirect("/dashboard");
  return (
    <div className="space-y-12">
      <section className="space-y-4 text-center">
        <h1 className="font-display text-[34px] leading-[42px] font-semibold md:text-5xl md:leading-[56px]">Tulis dulu. Terjemahkan sendiri. Pahami kesalahanmu.</h1>
        <p className="mx-auto max-w-2xl text-muted">QuetzalQuest adalah jurnal belajar bahasa Inggris. Kamu menulis dalam bahasa Indonesia, menerjemahkannya sendiri, lalu AI menjelaskan kesalahanmu dan melacak kelemahanmu dari waktu ke waktu. AI tidak menerjemahkan untukmu.</p>
        <ButtonLink href="/login">Mulai menulis</ButtonLink>
      </section>
      <section aria-labelledby="loop" className="grid gap-4 md:grid-cols-3">
        <h2 id="loop" className="sr-only">Cara kerja</h2>
        {[["1. Tulis", "Ceritakan harimu dalam bahasa Indonesia."], ["2. Terjemahkan", "Tulis versi bahasa Inggrismu sendiri. Ada bantuan kosakata, bukan terjemahan penuh."], ["3. Pahami", "Lihat kesalahan per kalimat, coba perbaiki sendiri, lalu latih kelemahanmu."]].map(([t, d]) => (
          <Card key={t}><h3 className="text-lg font-semibold">{t}</h3><p className="mt-1 text-muted">{d}</p></Card>
        ))}
      </section>
      <Card aria-labelledby="sample">
        <h2 id="sample" className="font-display text-2xl font-semibold">Contoh koreksi <span className="text-sm font-normal text-muted">(contoh statis)</span></h2>
        <p className="mt-3 text-sm text-muted">Indonesia: Saya sudah tinggal di Bandung sejak 2020.</p>
        <p lang="en" className="en-rule mt-2"><span className="line-through decoration-crimson"><span className="sr-only">dihapus: </span>I live</span> <strong className="underline decoration-emerald"><span className="sr-only">ditambahkan: </span>I have lived</strong> in Bandung since 2020.</p>
        <p className="mt-2 text-sm">Kata <em>since</em> menunjukkan kegiatan yang dimulai di masa lalu dan masih berlangsung, jadi pakai <strong>Present Perfect</strong>: have/has + V3.</p>
      </Card>
      <p className="text-center text-sm text-muted">Jurnalmu privat: hanya kamu yang bisa melihatnya. Baca <a className="underline" href="/privacy">Kebijakan Privasi</a> untuk cara data diproses.</p>
    </div>
  );
}
