import { addDays } from "./dates";

/**
 * Streak from distinct qualifying local dates (DESIGN §8.3). If today has no qualifying activity yet,
 * the streak counts back from yesterday. Mistakes never affect qualification.
 */
export function computeStreak(qualifyingDates: Iterable<string>, today: string): { current: number; activeToday: boolean; longest: number } {
  const set = new Set(qualifyingDates);
  const activeToday = set.has(today);
  let cursor = activeToday ? today : addDays(today, -1);
  let current = 0;
  while (set.has(cursor)) { current++; cursor = addDays(cursor, -1); }
  const sorted = [...set].sort();
  let longest = 0, run = 0, prev: string | null = null;
  for (const d of sorted) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }
  return { current, activeToday, longest };
}
