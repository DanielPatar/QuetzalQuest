/** Next-step engine (DESIGN §8.4). Pure, evaluated in order. */
export type NextStepInput = {
  latestEvaluation: { journalId: string; ageDays: number; sentencesWithErrors: number; selfCorrectionAttempts: number } | null;
  vocabularyDue: number;
  recurringSkillWithoutRecentPractice: { slug: string; nameId: string } | null;
  journalEvaluatedToday: boolean;
  speakingEnabled: boolean;
  speakingToday: boolean;
};
export type NextStep =
  | { type: "self_correct"; href: string; reasonId: string }
  | { type: "review_vocabulary"; href: string; reasonId: string }
  | { type: "practice"; href: string; reasonId: string; skill: string }
  | { type: "write_journal"; href: string; reasonId: string }
  | { type: "speaking_challenge"; href: string; reasonId: string }
  | { type: "free_choice"; href: string; reasonId: string };

export function nextStep(s: NextStepInput): NextStep {
  const e = s.latestEvaluation;
  if (e && e.ageDays <= 3 && e.sentencesWithErrors > 0 && e.selfCorrectionAttempts === 0)
    return { type: "self_correct", href: `/journal/${e.journalId}#hasil`, reasonId: `Jurnal terakhirmu punya ${e.sentencesWithErrors} kalimat yang bisa kamu perbaiki sendiri.` };
  if (s.vocabularyDue >= 10)
    return { type: "review_vocabulary", href: "/vocabulary/review", reasonId: `${s.vocabularyDue} kosakata sudah waktunya diulang.` };
  if (s.recurringSkillWithoutRecentPractice)
    return { type: "practice", skill: s.recurringSkillWithoutRecentPractice.slug, href: `/practice?skill=${encodeURIComponent(s.recurringSkillWithoutRecentPractice.slug)}`,
      reasonId: `Kesalahan ${s.recurringSkillWithoutRecentPractice.nameId} muncul berulang dan belum kamu latih 2 hari terakhir.` };
  if (!s.journalEvaluatedToday)
    return { type: "write_journal", href: "/journal/new", reasonId: "Kamu belum menulis jurnal hari ini." };
  if (s.speakingEnabled && !s.speakingToday)
    return { type: "speaking_challenge", href: "/speaking", reasonId: "Coba latihan berbicara singkat hari ini." };
  return { type: "free_choice", href: "/dashboard", reasonId: "Target utama hari ini sudah selesai. Pilih latihan yang kamu suka." };
}
