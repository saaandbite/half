/** Plain-code text preparation, so the model never receives the whole document. */

/** Removes page numbers, repeated headers/footers and line-break hyphens. */
export function cleanPages(pages: string[]): string {
  const seen = new Map<string, number>();
  const normal = (l: string) => l.trim().toLowerCase().replace(/\d+/g, "#");
  for (const page of pages)
    for (const l of new Set(page.split("\n").map(normal))) seen.set(l, (seen.get(l) ?? 0) + 1);
  const repeated = Math.max(3, Math.ceil(pages.length * 0.5));
  return pages
    .map((page) =>
      page
        .split("\n")
        .filter((l) => {
          const n = normal(l);
          return !/^(halaman|page|hal\.?)?\s*#(\s*(\/|dari|of)\s*#)?$/.test(n) && !(n && (seen.get(n) ?? 0) >= repeated);
        })
        .join("\n"),
    )
    .join("\n\n")
    .replace(/(\p{L})-\n(\p{Ll})/gu, "$1$2")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export const words = (s: string): string[] => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

export function splitPassages(text: string, size = 700): string[] {
  const out: string[] = [];
  let current = "";
  for (const unit of text.split(/\n\s*\n|(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean)) {
    for (let i = 0; i < unit.length; i += size) {
      const piece = unit.slice(i, i + size);
      if (current && current.length + piece.length + 1 > size) {
        out.push(current);
        current = "";
      }
      current += (current ? " " : "") + piece;
    }
  }
  if (current) out.push(current);
  return out;
}

/** Picks the passages closest to the topic (BM25), returned in document order. */
export function selectPassages(text: string, topic: string, maxChars = 5000): string {
  const passages = splitPassages(text);
  if (text.length <= maxChars) return passages.join("\n\n");
  const docs = passages.map(words);
  const avg = docs.reduce((n, d) => n + d.length, 0) / docs.length;
  const terms = [...new Set(words(topic))];
  const df = new Map(terms.map((t) => [t, docs.filter((d) => d.includes(t)).length]));
  const scored = docs.map((d, i) => {
    let score = 0;
    for (const t of terms) {
      const tf = d.filter((w) => w === t).length;
      const n = df.get(t)!;
      score += (Math.log(1 + (docs.length - n + 0.5) / (n + 0.5)) * tf * 2.2) / (tf + 1.2 * (0.25 + (0.75 * d.length) / avg));
    }
    return { i, score };
  });
  const picked: number[] = [];
  let used = 0;
  for (const { i } of scored.sort((a, b) => b.score - a.score || a.i - b.i)) {
    const len = passages[i]!.length + 2;
    if (used + len > maxChars) continue;
    picked.push(i);
    used += len;
  }
  return picked.sort((a, b) => a - b).map((i) => passages[i]).join("\n\n");
}
