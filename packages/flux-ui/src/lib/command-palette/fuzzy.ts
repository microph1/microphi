/**
 * How well `query` matches `text`, as a command palette wants it: every
 * character of the query in order (not necessarily adjacent), case-blind.
 * Null when it doesn't match; otherwise higher is better: a prefix beats a
 * substring at a word start, which beats any substring, which beats letters
 * scattered through the text (more for letters that start a word or follow
 * the previous one); shorter texts win ties. An empty query matches
 * everything with 0.
 */
export function fuzzyScore(query: string, text: string): number | null {
  const q = query.trim().toLowerCase();
  if (!q) {
    return 0;
  }
  const t = text.toLowerCase();

  const at = t.indexOf(q);
  if (at === 0) {
    return 1000 - t.length;
  }
  if (at > 0) {
    return (wordStart(t, at) ? 800 : 600) - at - t.length;
  }

  let score = 0;
  let from = 0;
  let last = -2;
  for (const char of q) {
    if (char === ' ') {
      continue;
    }
    const index = t.indexOf(char, from);
    if (index === -1) {
      return null;
    }
    score += 1 + (index === last + 1 ? 3 : 0) + (wordStart(t, index) ? 5 : 0);
    last = index;
    from = index + 1;
  }
  // below any substring match
  return Math.min(score * 10, 500) - t.length;
}

function wordStart(text: string, index: number): boolean {
  return index === 0 || /[\s\-_/·(.:]/.test(text[index - 1]);
}
