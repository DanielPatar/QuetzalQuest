/** SM-2 variant (DESIGN §8.2). Ratings: 1 Again, 2 Hard, 3 Good, 4 Easy. */
export type Rating = 1 | 2 | 3 | 4;
export type SrsState = { ease: number; interval: number; reps: number; lapses: number };
export type SrsResult = SrsState & { status: "learning" | "learned"; lastRating: Rating };

const round2 = (n: number) => Math.round(n * 100) / 100;

export function review(s: SrsState, rating: Rating): SrsResult {
  let { ease, interval, reps, lapses } = s;
  switch (rating) {
    case 1:
      lapses++; interval = 1; ease = Math.max(1.3, ease - 0.2); break;
    case 2:
      interval = Math.max(1, Math.round(interval * 1.2)); ease = Math.max(1.3, ease - 0.15); break;
    case 3:
      interval = reps === 0 ? 1 : reps === 1 ? 3 : Math.round(interval * ease); break;
    case 4:
      interval = reps === 0 ? 4 : reps === 1 ? Math.round(3 * 1.3) : Math.round(interval * ease * 1.3);
      ease = ease + 0.15; break;
  }
  reps = rating === 1 ? 0 : reps + 1;
  ease = round2(ease);
  const status = interval >= 21 && rating >= 3 ? "learned" : "learning";
  return { ease, interval, reps, lapses, status, lastRating: rating };
}
