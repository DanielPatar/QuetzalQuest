import { describe, expect, it } from "vitest";
import { computeStreak } from "@/lib/learning/streak";
import { localDate, addDays, nextLocalMidnight } from "@/lib/learning/dates";
import { review } from "@/lib/learning/srs";
import { XP, capXp, levelFor } from "@/lib/learning/xp";
import { nextStep } from "@/lib/learning/next-step";
import { gate, isRecurring } from "@/lib/learning/metrics";

describe("dates", () => {
  it("Asia/Jakarta midnight boundary", () => {
    expect(localDate(new Date("2026-12-08T16:59:00Z"), "Asia/Jakarta")).toBe("2026-12-08");
    expect(localDate(new Date("2026-12-08T17:00:00Z"), "Asia/Jakarta")).toBe("2026-12-09");
  });
  it("America/New_York DST change", () => {
    expect(localDate(new Date("2026-03-08T04:59:00Z"), "America/New_York")).toBe("2026-03-07");
    expect(localDate(new Date("2026-03-08T05:00:00Z"), "America/New_York")).toBe("2026-03-08");
    expect(nextLocalMidnight(new Date("2026-03-08T12:00:00Z"), "America/New_York").toISOString()).toBe("2026-03-09T04:00:00.000Z");
  });
  it("next local midnight Jakarta", () => {
    expect(nextLocalMidnight(new Date("2026-12-08T10:00:00Z"), "Asia/Jakarta").toISOString()).toBe("2026-12-08T17:00:00.000Z");
  });
  it("addDays crosses months", () => expect(addDays("2026-12-31", 1)).toBe("2027-01-01"));
});

describe("streak (GAM-02)", () => {
  it("counts back from today", () => expect(computeStreak(["2026-12-06", "2026-12-07", "2026-12-08"], "2026-12-08").current).toBe(3));
  it("today not yet done keeps yesterday's streak", () => {
    const s = computeStreak(["2026-12-06", "2026-12-07"], "2026-12-08");
    expect(s).toMatchObject({ current: 2, activeToday: false });
  });
  it("a missed day breaks it", () => expect(computeStreak(["2026-12-05", "2026-12-07"], "2026-12-08").current).toBe(1));
  it("two activities same day count once", () => expect(computeStreak(["2026-12-08", "2026-12-08"], "2026-12-08").current).toBe(1));
  it("longest run", () => expect(computeStreak(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-08"], "2026-12-08").longest).toBe(3));
  it("empty", () => expect(computeStreak([], "2026-12-08")).toEqual({ current: 0, activeToday: false, longest: 0 }));
});

describe("SRS (DESIGN §8.2)", () => {
  const fresh = { ease: 2.5, interval: 0, reps: 0, lapses: 0 };
  it.each([
    [3, 1, 2.5], [4, 4, 2.65], [2, 1, 2.35], [1, 1, 2.3],
  ] as const)("first review rating %i -> interval %i ease %f", (r, i, e) => {
    const out = review(fresh, r);
    expect(out.interval).toBe(i);
    expect(out.ease).toBe(e);
  });
  it("second Good -> 3 days, then interval × ease", () => {
    const a = review(fresh, 3), b = review(a, 3), c = review(b, 3);
    expect([a.interval, b.interval, c.interval]).toEqual([1, 3, 8]);
  });
  it("Again counts a lapse and resets reps", () => {
    const out = review({ ease: 2.5, interval: 30, reps: 5, lapses: 0 }, 1);
    expect(out).toMatchObject({ interval: 1, reps: 0, lapses: 1, status: "learning" });
  });
  it("learned when interval ≥ 21 and rating ≥ Good", () => {
    expect(review({ ease: 2.5, interval: 10, reps: 3, lapses: 0 }, 3)).toMatchObject({ interval: 25, status: "learned" });
    expect(review({ ease: 2.5, interval: 20, reps: 3, lapses: 0 }, 2).status).toBe("learning");
  });
  it("ease never below 1.3", () => expect(review({ ease: 1.35, interval: 3, reps: 2, lapses: 0 }, 1).ease).toBe(1.3));
});

describe("XP and level (GAM-01/03)", () => {
  it("journal XP has +20 cap", () => {
    expect(XP.journal_evaluated(0)).toBe(20);
    expect(XP.journal_evaluated(95)).toBe(29);
    expect(XP.journal_evaluated(1000)).toBe(40);
  });
  it("daily cap 400", () => {
    expect(capXp(40, 380)).toBe(20);
    expect(capXp(40, 400)).toBe(0);
  });
  it("level curve", () => {
    expect(levelFor(0)).toEqual({ level: 1, levelStartXp: 0, nextLevelXp: 300 });
    expect(levelFor(299).level).toBe(1);
    expect(levelFor(300).level).toBe(2);
    expect(levelFor(600).level).toBe(3);
  });
});

describe("next step (DASH-10)", () => {
  const base = { latestEvaluation: null, vocabularyDue: 0, recurringSkillWithoutRecentPractice: null, journalEvaluatedToday: true, speakingEnabled: false, speakingToday: false };
  it("self-correct first", () => expect(nextStep({ ...base, latestEvaluation: { journalId: "j", ageDays: 1, sentencesWithErrors: 2, selfCorrectionAttempts: 0 }, vocabularyDue: 50 }).type).toBe("self_correct"));
  it("old evaluations are skipped", () => expect(nextStep({ ...base, latestEvaluation: { journalId: "j", ageDays: 4, sentencesWithErrors: 2, selfCorrectionAttempts: 0 } }).type).toBe("free_choice"));
  it("vocab due ≥ 10", () => expect(nextStep({ ...base, vocabularyDue: 10 }).type).toBe("review_vocabulary"));
  it("recurring weakness", () => expect(nextStep({ ...base, recurringSkillWithoutRecentPractice: { slug: "article.a_an", nameId: "Artikel" } }).href).toContain("article.a_an"));
  it("write journal", () => expect(nextStep({ ...base, journalEvaluatedToday: false }).type).toBe("write_journal"));
  it("speaking only when enabled", () => expect(nextStep({ ...base, speakingEnabled: true }).type).toBe("speaking_challenge"));
});

describe("metric gates (WEAK)", () => {
  it("hides values below n", () => expect(gate(5, 19, 20)).toEqual({ value: null, n: 19, needed: 1 }));
  it("shows values at n", () => expect(gate(15, 20, 20)).toEqual({ value: 0.75, n: 20 }));
  it("recurring needs 3 errors from 2 sources", () => {
    expect(isRecurring(3, 2)).toBe(true);
    expect(isRecurring(5, 1)).toBe(false);
    expect(isRecurring(2, 2)).toBe(false);
  });
});
