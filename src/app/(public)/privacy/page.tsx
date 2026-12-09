import type { Metadata } from "next";
export const metadata: Metadata = { title: "Kebijakan Privasi" };

export default function Privacy() {
  return (
    <article className="mx-auto max-w-[68ch] space-y-4 leading-7">
      <h1 className="font-display text-3xl font-semibold">Kebijakan Privasi</h1>
      <p role="note" className="rounded-lg border-l-4 border-amber bg-surface-2 px-4 py-3 text-sm">Draf teknis, belum ditinjau oleh pemilik layanan atau penasihat hukum (keputusan terbuka O-15). Isinya menggambarkan cara aplikasi ini benar-benar memproses data.</p>
      <h2 className="font-display text-xl font-semibold">Data yang disimpan</h2>
      <p>Email akunmu, profil belajar (level, zona waktu, target), jurnal (teks Indonesia dan Inggris), hasil evaluasi, kosakata, latihan, dan percakapan tutor. Data disimpan di database Supabase. Hanya akunmu yang bisa membacanya; aturan keamanan database mencegah pengguna lain mengaksesnya.</p>
      <h2 className="font-display text-xl font-semibold">Pemrosesan oleh AI</h2>
      <p>Saat kamu menekan Evaluasi, meminta bantuan kosakata, memeriksa perbaikan, berlatih, atau bertanya ke tutor, teks yang diperlukan untuk tugas itu dikirim ke Google Gemini. Kami tidak mengirim nama, email, atau ID pengguna. Penyimpanan interaksi di sisi Google dimatikan pada setiap permintaan. Fitur AI hanya aktif jika kamu menyetujuinya, dan persetujuan bisa dicabut di Pengaturan.</p>
      <h2 className="font-display text-xl font-semibold">Fitur suara</h2>
      <p>Pemutaran suara memakai fitur text-to-speech bawaan browsermu.</p>
      <h2 className="font-display text-xl font-semibold">Hakmu</h2>
      <p>Kamu bisa mengunduh semua datamu (Pengaturan › Akun › Ekspor) dan menghapus akun beserta seluruh datanya kapan saja. Salinan cadangan database dapat masih memuat data selama masa retensi cadangan penyedia sebelum terhapus otomatis.</p>
      <h2 className="font-display text-xl font-semibold">Log</h2>
      <p>Log server tidak berisi teks jurnal, pesan tutor, atau prompt AI. Identitas pengguna di log disamarkan dengan hash.</p>
    </article>
  );
}
