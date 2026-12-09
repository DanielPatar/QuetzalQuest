/** Indonesian UI copy for API error codes (DESIGN §5.5). Provider messages are never shown. */
export const errorCopy: Record<string, string> = {
  UNAUTHENTICATED: "Sesi kamu berakhir. Silakan masuk lagi; tulisanmu tetap tersimpan di perangkat ini.",
  ACCOUNT_LOCKED: "Akun ini sedang dalam proses penghapusan.",
  ONBOARDING_REQUIRED: "Selesaikan pengaturan awal dulu.",
  NOT_FOUND: "Data tidak ditemukan.",
  BAD_REQUEST: "Permintaan tidak valid. Periksa isian lalu coba lagi.",
  PAYLOAD_TOO_LARGE: "Teks terlalu panjang. Batasnya 6.000 karakter atau 60 kalimat.",
  CONFLICT: "Ada versi lain yang lebih baru.",
  EVALUATION_IN_PROGRESS: "Evaluasi jurnal ini sedang berjalan.",
  RATE_LIMITED: "Batas penggunaan tercapai. Coba lagi nanti.",
  BUDGET: "Fitur AI sedang mencapai batas harian layanan. Fitur lain tetap bisa dipakai.",
  AI_UNAVAILABLE: "Layanan AI sedang tidak tersedia. Coba lagi sebentar lagi.",
  AI_FAILED: "AI gagal memberikan hasil yang valid. Tidak ada hasil yang ditampilkan. Coba lagi.",
  AI_CONSENT_REQUIRED: "Fitur AI membutuhkan persetujuanmu. Aktifkan di Pengaturan › Profil.",
  FORBIDDEN_ORIGIN: "Permintaan ditolak.",
  LIMIT_REACHED: "Batas untuk item ini sudah tercapai.",
  REAUTH_REQUIRED: "Demi keamanan, masuk ulang dulu (kurang dari 10 menit yang lalu) sebelum menghapus akun.",
  INTERNAL: "Terjadi kesalahan di server. Coba lagi.",
  NETWORK: "Tidak bisa terhubung. Periksa koneksi internet.",
};

export const failureCopy: Record<string, string> = {
  TIMEOUT: "Evaluasi melebihi batas waktu.",
  INVALID_OUTPUT: "AI memberikan hasil yang tidak valid, jadi tidak ditampilkan.",
  SAFETY_BLOCK: "AI menolak memproses teks ini.",
  PROVIDER_ERROR: "Layanan AI mengalami gangguan.",
  BUDGET: "Batas harian layanan AI tercapai.",
  AI_UNAVAILABLE: "Layanan AI sedang tidak tersedia.",
};

export function retryText(retryAt?: string): string {
  if (!retryAt) return "";
  const d = new Date(retryAt);
  return ` Coba lagi setelah ${d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}.`;
}
