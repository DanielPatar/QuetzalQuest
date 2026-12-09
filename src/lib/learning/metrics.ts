/** Metric gates (DESIGN §8.1). A value is shown only when its sample size passes the gate. */
export const GATES = { grammarAccuracy: 20, tenseAccuracy: 10, skillErrorRate: 10 } as const;

export type Gated = { value: number; n: number } | { value: null; n: number; needed: number };

export function gate(numerator: number, denominator: number, minN: number): Gated {
  if (denominator < minN) return { value: null, n: denominator, needed: minN - denominator };
  return { value: numerator / denominator, n: denominator };
}

/** Recurring = ≥ 3 errors for the skill in 30 days from ≥ 2 distinct sources. */
export function isRecurring(errors30d: number, distinctSources30d: number): boolean {
  return errors30d >= 3 && distinctSources30d >= 2;
}
