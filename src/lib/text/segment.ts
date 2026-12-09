/**
 * Server-authoritative English sentence segmentation (DESIGN §7.3 rule 1).
 * The same function runs on the client so highlighted sentences line up.
 */
const ABBREV = /\b(?:Mr|Mrs|Ms|Dr|Prof|St|Jr|Sr|vs|etc|e\.g|i\.e)\.$/i;

export function segmentSentences(text: string): string[] {
  const t = text.replace(/\r\n?/g, "\n").trim();
  if (!t) return [];
  const out: string[] = [];
  const seg = new Intl.Segmenter("en", { granularity: "sentence" });
  let carry = "";
  for (const { segment } of seg.segment(t)) {
    const s = (carry + segment).trim();
    if (!s) continue;
    if (ABBREV.test(s)) { carry = s + " "; continue; }
    carry = "";
    for (const line of s.split(/\n+/)) {
      const l = line.trim();
      if (l) out.push(l);
    }
  }
  if (carry.trim()) out.push(carry.trim());
  return out;
}
