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

const COMMON: Record<string, string> = {
  English: "the of and is to in that it for are with as on be this which from by an or not when",
  Indonesian: "yang dan di dengan adalah untuk dari pada tidak ini itu atau ke dalam oleh jika karena akan sebuah setiap dapat juga",
};

/** The language of a text, or null when it is not one we can tell apart. */
export function languageOf(text: string): string | null {
  const count = (r: RegExp) => text.match(r)?.length ?? 0;
  const letters = count(/\p{L}/gu) || 1;
  if (count(/\p{Script=Arabic}/gu) / letters > 0.4) return "Arabic";
  if (count(/\p{Script=Han}/gu) / letters > 0.3) return "Chinese";
  const all = words(text);
  const score = (l: string) => { const set = new Set(COMMON[l]!.split(" ")); return all.filter((w) => set.has(w)).length / (all.length || 1); };
  const [best, other] = Object.keys(COMMON).sort((a, b) => score(b) - score(a));
  return score(best!) > 0.06 && score(best!) > 2 * score(other!) ? best! : null;
}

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
