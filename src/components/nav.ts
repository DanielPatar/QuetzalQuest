import { features } from "@/config/features";

export type NavItem = { href: string; label: string; icon: string; short?: string };
export type NavSection = { label: string; items: NavItem[] };

/** Navigation built only from enabled features (UIUX §7.5): disabled modules have no entry at all. */
export function navSections(): NavSection[] {
  const learn: NavItem[] = [
    { href: "/dashboard", label: "Dasbor", icon: "LayoutDashboard" },
    { href: "/journal", label: "Jurnal Saya", icon: "BookOpen", short: "Jurnal" },
  ];
  if (features.tutor) learn.push({ href: "/tutor", label: "Tutor AI", icon: "MessageCircle", short: "Tutor" });
  if (features.vocabulary) learn.push({ href: "/vocabulary", label: "Kosakata", icon: "Languages" });
  if (features.practice) learn.push({ href: "/practice", label: "Latihan Grammar", icon: "PencilRuler" });
  if (features.speaking) learn.push({ href: "/speaking", label: "Berbicara & Menyimak", icon: "Mic" });
  const track: NavItem[] = [];
  if (features.progress) track.push({ href: "/progress", label: "Progres Saya", icon: "TrendingUp" });
  if (features.achievements) track.push({ href: "/achievements", label: "Pencapaian", icon: "Award" });
  if (features.calendar) track.push({ href: "/calendar", label: "Kalender Belajar", icon: "Calendar" });
  const account: NavItem[] = [
    { href: "/settings/profile", label: "Profil", icon: "User" },
    { href: "/settings/account", label: "Pengaturan", icon: "Settings" },
    { href: "/settings/preferences", label: "Preferensi", icon: "SlidersHorizontal" },
  ];
  return [
    { label: "BELAJAR", items: learn },
    ...(track.length ? [{ label: "PANTAU PERKEMBANGAN", items: track }] : []),
    { label: "AKUN", items: account },
  ];
}
