/**
 * Phase gating (UIUX §7.5). A disabled feature has no nav entry and its routes return 404.
 * Phase D (speaking/listening) and Phase E (achievements, calendar, missions) are not implemented
 * in this build, so they are off and cannot be enabled by configuration.
 */
export const features = {
  journal: true,      // Phase B
  evaluation: true,   // Phase B
  vocabulary: true,   // Phase C
  practice: true,     // Phase C
  tutor: true,        // Phase C
  progress: true,     // Phase C
  speaking: false,    // Phase D — not built
  achievements: false,// Phase E — not built
  calendar: false,    // Phase E — not built
} as const;
