/** XP rules (DESIGN §8.3). Pure functions; the server is the only caller. */
export const DAILY_XP_CAP = 400;
export const XP = {
  journal_evaluated: (enWords: number) => 20 + Math.min(20, Math.floor(Math.max(0, enWords) / 10)),
  self_correction_attempt: 3,
  self_correction_cap_per_journal: 30,
  exercise_answered: 2,
  practice_session_completed: (score: number) => 10 + Math.round(Math.min(1, Math.max(0, score)) * 2),
  practice_session_min_answered: 5,
  vocab_review: 1,
  vocab_review_cap_per_day: 50,
  vocab_session_completed: 5,
  speaking_session_completed: 15,
  listening_session_completed: 15,
  mission_bonus: 30,
} as const;

/** Applies the daily cap: returns the XP that may still be awarded today. */
export function capXp(requested: number, alreadyToday: number): number {
  return Math.max(0, Math.min(requested, DAILY_XP_CAP - alreadyToday));
}

/** level = max n with 50·n·(n+1) ≤ xp, shown as at least 1 (DESIGN §8.3). */
export function levelFor(totalXp: number): { level: number; levelStartXp: number; nextLevelXp: number } {
  let n = 0;
  while (50 * (n + 1) * (n + 2) <= totalXp) n++;
  const level = Math.max(1, n);
  return { level, levelStartXp: level === 1 ? 0 : 50 * level * (level + 1), nextLevelXp: 50 * (level + 1) * (level + 2) };
}
