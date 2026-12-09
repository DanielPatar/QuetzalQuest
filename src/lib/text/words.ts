/** Word count. Must match public.word_count() in the database (whitespace split). */
export function countWords(text: string): number {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}
