import type { Metadata } from "next";
import { Card } from "@/components/ui";
export const metadata: Metadata = { title: "Bantuan masuk" };

export default function HelpLogin() {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="font-display text-3xl font-semibold">Bantuan masuk</h1>
      <Card className="space-y-2">
        <h2 className="text-lg font-semibold">Tautan tidak datang</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Periksa folder spam atau promosi.</li>
          <li>Pastikan alamat email ditulis dengan benar, lalu minta tautan baru.</li>
          <li>Tautan berlaku 1 jam dan hanya bisa dipakai sekali.</li>
        </ul>
      </Card>
      <Card className="space-y-2">
        <h2 className="text-lg font-semibold">Tautan langsung &quot;kedaluwarsa&quot;</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Email sekolah atau kantor sering memeriksa tautan secara otomatis, sehingga tautan terpakai sebelum kamu mengkliknya. Ketik <strong>kode</strong> dari email yang sama di halaman masuk.</li>
          <li>Tautan hanya berlaku di browser tempat kamu memintanya. Kode bisa diketik dari perangkat mana pun.</li>
        </ul>
      </Card>
      <Card className="space-y-2">
        <h2 className="text-lg font-semibold">Saya mendaftar dengan Google</h2>
        <p>Gunakan tombol &quot;Masuk dengan Google&quot; dengan akun Google yang sama. Jika email Google sama dengan email tautan masuk, keduanya mengarah ke akun yang sama.</p>
      </Card>
      <Card className="space-y-2">
        <h2 className="text-lg font-semibold">Saya kehilangan akses ke email</h2>
        <p>Pemulihan akun dilakukan dengan tautan ke email akun. Jika kamu tidak bisa lagi mengakses email itu, hubungi pemilik layanan melalui kontak di <a className="underline" href="/privacy">Kebijakan Privasi</a>. Kami akan meminta bukti kepemilikan sebelum mengubah apa pun.</p>
      </Card>
    </div>
  );
}