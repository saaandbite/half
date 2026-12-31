import type { Part, PartAnswer, Question, Run, Side } from "./types.ts";

/** Arabic keyboards type ١٢٣ with ٫ and ٬. */
export const latinDigits = (s: string): string =>
  s.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) & 15)).replace(/٫/g, ".").replace(/٬/g, ",");

/** Reads "1.200.000", "1,200,000", "−1,57", "Rp540.000" and "300 byte". */
export function parseNumber(raw: string): number | null {
  let s = latinDigits(raw).replace(/[−–]/g, "-").replace(/rp\.?/i, "").replace(/(?<=\d)\s+(?=\d)/g, "");
  const m = s.match(/-?\d[\d.,]*/);
  if (!m) return null;
  s = m[0].replace(/[.,]+$/, "");
  const lastDot = s.lastIndexOf("."), lastComma = s.lastIndexOf(",");
  if (lastDot >= 0 && lastComma >= 0) {
    const decimal = lastDot > lastComma ? "." : ",";
    s = s.split(decimal === "." ? "," : ".").join("").replace(decimal, ".");
  } else if (/^-?[1-9]\d{0,2}([.,]\d{3})+$/.test(s)) {
    s = s.replace(/[.,]/g, "");
  } else {
    s = s.replace(",", ".");
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export const normal = (s: string): string =>
  s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const YES = new Set(["ya", "yes", "y", "true", "benar", "iya"]);
const NO = new Set(["tidak", "no", "n", "false", "salah", "bukan"]);
const yesNo = (s: string) => (YES.has(normal(s)) ? "yes" : NO.has(normal(s)) ? "no" : null);

/** A part is right or wrong as a whole; a set earns nothing for being nearly complete. */
export function isCorrect(part: Part, value: string[]): boolean {
  const given = value.map((v) => v.trim()).filter(Boolean);
  if (part.type === "set") {
    const a = new Set(given.map(normal)), k = new Set(part.key.map(normal));
    return a.size === k.size && [...k].every((x) => a.has(x));
  }
  if (given.length !== 1) return false;
  const [answer, key] = [latinDigits(given[0]!), part.key[0]!];
  if (part.type === "yesno") return yesNo(answer) !== null && yesNo(answer) === yesNo(key);
  if (part.type === "choice") return normal(answer) === normal(key);
  const a = parseNumber(answer), k = parseNumber(key);
  if (a === null || k === null) return false;
  // Whole numbers must match; decimals may differ by one in the key's last digit.
  const decimals = Number.isInteger(k) ? null : (key.match(/[.,](\d+)\D*$/)?.[1]?.length ?? 2);
  const tolerance = decimals === null ? 1e-9 : 1.1 * 10 ** -decimals;
  // "1.571" can mean 1571 or 1.571, so a single separator is tried both ways.
  const readings = /^\D*\d{1,3}[.,]\d{3}(\D|$)/.test(answer) && Number.isInteger(a) ? [a, a / 1000] : [a];
  return readings.some((r) => Math.abs(r - k) <= tolerance);
}

export function scoreRun(q: Question, side: Side, round: number, answers: PartAnswer[]): Run {
  const correct = q.parts.filter((p) => isCorrect(p, answers.find((a) => a.id === p.id)?.value ?? [])).map((p) => p.id);
  return { side, round, answers, correct, share: correct.length / q.parts.length };
}

/** Why this run disqualifies the question, or null. */
export function runFailure(run: Run): string | null {
  const pct = Math.round(run.share * 100);
  if (run.side === "AB") return run.share === 1 ? null : `Both cards together answered only ${pct}% (right: ${run.correct.join(", ") || "none"}). The key may be wrong or the cards ambiguous.`;
  return run.share > 0.5 ? `Card ${run.side} alone answered ${pct}% (right: ${run.correct.join(", ")}). It can be solved without the other card.` : null;
}
