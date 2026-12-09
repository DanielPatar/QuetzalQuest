import type { Metadata } from "next";
export const metadata: Metadata = { title: "Ketentuan Layanan" };

export default function Terms() {
  return (
    <article className="mx-auto max-w-[68ch] space-y-4 leading-7">
      <h1 className="font-display text-3xl font-semibold">Ketentuan Layanan</h1>
      <p role="note" className="rounded-lg border-l-4 border-amber bg-surface-2 px-4 py-3 text-sm">Draf, belum ditinjau oleh pemilik layanan atau penasihat hukum (keputusan terbuka O-15).</p>
      <h2 className="font-display text-xl font-semibold">Penggunaan</h2>
      <p>QuetzalQuest adalah alat bantu belajar. Umpan balik AI bisa keliru; perlakukan sebagai saran, bukan penilaian resmi. Perkiraan level CEFR bukan sertifikasi.</p>
      <h2 className="font-display text-xl font-semibold">Batas penggunaan</h2>
      <p>Fitur AI memiliki batas harian per pengguna yang direset pada tengah malam di zona waktumu, serta batas biaya harian layanan. Saat batas tercapai, fitur non-AI tetap bisa dipakai.</p>
      <h2 className="font-display text-xl font-semibold">Konten milikmu</h2>
      <p>Tulisanmu tetap milikmu. Kamu bisa mengekspor atau menghapusnya kapan saja.</p>
    </article>
  );
}
