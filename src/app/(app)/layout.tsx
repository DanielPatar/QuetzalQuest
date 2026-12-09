import { requirePageUser } from "@/lib/auth/session";
import { navSections } from "@/components/nav";
import { AppShell } from "@/components/app-shell";
import { UserScope } from "@/components/user-context";
import { withUser } from "@/lib/db/context";
import { computeStreak } from "@/lib/learning/streak";
import { levelFor } from "@/lib/learning/xp";
import { localDate } from "@/lib/learning/dates";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await requirePageUser();
  const { days, xp } = await withUser(user, async (db) => ({
    days: (await db.query<{ d: string }>("select distinct to_char(local_date,'YYYY-MM-DD') d from learning_activities where qualifies_streak")).rows.map((r) => r.d),
    xp: (await db.query<{ x: number }>("select coalesce(sum(xp),0)::int x from learning_activities")).rows[0].x,
  }));
  const streak = computeStreak(days, localDate(new Date(), profile.timezone)).current;
  return (
    <UserScope userId={user.id}>
      <AppShell sections={navSections()} streak={streak} level={levelFor(xp).level}>{children}</AppShell>
    </UserScope>
  );
}
