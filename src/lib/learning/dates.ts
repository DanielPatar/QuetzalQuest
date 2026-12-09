/** The learner's calendar date (YYYY-MM-DD) for an instant, in their IANA timezone. */
export function localDate(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function isValidTimeZone(tz: string): boolean {
  try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; }
}

/** UTC instant of local midnight that starts the day after `at` in `timeZone`. */
export function nextLocalMidnight(at: Date, timeZone: string): Date {
  const today = localDate(at, timeZone);
  const target = addDays(today, 1);
  // search forward hour by hour for the first instant whose local date is `target` (DST-safe)
  let t = new Date(at.getTime());
  t.setUTCMinutes(0, 0, 0);
  for (let i = 0; i < 50; i++) {
    t = new Date(t.getTime() + 3600_000);
    if (localDate(t, timeZone) === target) {
      // refine to the minute
      let lo = t.getTime() - 3600_000, hi = t.getTime();
      while (hi - lo > 60_000) {
        const mid = lo + Math.floor((hi - lo) / 2);
        if (localDate(new Date(mid), timeZone) === target) hi = mid; else lo = mid;
      }
      return new Date(hi - (hi % 60_000));
    }
  }
  return new Date(at.getTime() + 86400_000);
}
