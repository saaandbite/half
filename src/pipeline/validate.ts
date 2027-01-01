import { normal, parseNumber } from "./score.ts";
import { languageOf, words } from "./text.ts";
import type { Question } from "./types.ts";

const overlap = (a: string[], b: string[]) => {
  const x = new Set(a), y = new Set(b);
  const shared = [...x].filter((w) => y.has(w)).length;
  return { jaccard: shared / (x.size + y.size - shared || 1), covered: shared / (x.size || 1) };
};

/** Free checks run before any model call is spent on testing. Returns problems found. */
export function validateQuestion(q: Question, material?: string): string[] {
  const bad: string[] = [];
  const all = [...q.cardA, ...q.cardB];
  const ids = all.map((f) => f.id);
  if (!q.prompt.trim()) bad.push("The prompt is empty.");
  if (!q.cardA.length || !q.cardB.length) bad.push("Both cards need at least one fact.");
  if (new Set(ids).size !== ids.length) bad.push("Fact ids must be unique.");
  if (all.some((f) => !f.text.trim())) bad.push("A fact is empty.");

  // R2, R3
  for (const [name, card] of [["A", q.cardA], ["B", q.cardB]] as const)
    if (!card.some((f) => q.keyFacts.includes(f.id))) bad.push(`The key uses no fact from card ${name}.`);
  if (q.keyFacts.some((id) => !ids.includes(id))) bad.push("keyFacts names a fact that does not exist.");
  if (!all.some((f) => f.twist)) bad.push("No twist fact.");

  // R4
  if (!q.parts.length) bad.push("There are no answer parts.");
  if (new Set(q.parts.map((p) => p.id)).size !== q.parts.length) bad.push("Part ids must be unique.");
  if (q.parts.filter((p) => p.type === "yesno").length > q.parts.length / 2) bad.push("More than half of the parts are yes/no.");
  for (const p of q.parts) {
    const options = p.options.map(normal);
    if (p.type !== "set" && p.key.length !== 1) bad.push(`Part ${p.id} needs exactly one key value.`);
    if (p.type === "number" && parseNumber(p.key[0] ?? "") === null) bad.push(`Part ${p.id} has a key that is not a number.`);
    if (p.type === "yesno" && !/^(yes|no|ya|tidak)$/.test(normal(p.key[0] ?? ""))) bad.push(`Part ${p.id} needs a yes or no key.`);
    if (p.type === "set" || p.type === "choice") {
      if (!p.key.length || p.key.some((k) => !options.includes(normal(k)))) bad.push(`Part ${p.id} has a key missing from its options.`);
      if (options.length < Math.max(3, p.key.length + 1)) bad.push(`Part ${p.id} needs more wrong options.`);
      if (new Set(options).size !== options.length) bad.push(`Part ${p.id} repeats an option.`);
    }
  }

  // R7. Numbers inside words, as in 2NF, are names and do not count.
  const numbers = (t: string) => t.match(/(?<![\p{L}\d.,])\d[\d.,]*(?![\p{L}\d])/gu)?.map((n) => n.replace(/[.,]+$/, "")) ?? [];
  const onCards = new Set(all.flatMap((f) => numbers(f.text)));
  const leaked = numbers(q.prompt).filter((n) => onCards.has(n));
  if (leaked.length) bad.push(`The prompt repeats numbers from the cards: ${leaked.join(", ")}.`);
  for (const a of q.cardA)
    for (const b of q.cardB)
      if (overlap(words(a.text), words(b.text)).jaccard > 0.85) bad.push(`Facts ${a.id} and ${b.id} say nearly the same thing.`);

  if (material !== undefined) {
    const [want, got] = [languageOf(material), languageOf([q.prompt, q.explanation, ...all.map((f) => f.text)].join(" "))];
    if (want && got && want !== got) bad.push(`The question is in ${got}, but the material is in ${want}. Write all of it in ${want}.`);
    const quote = words(q.sourceQuote);
    if (quote.length < 4 || overlap(quote, words(material)).covered < 0.8) bad.push("sourceQuote is not taken from the material.");
  }
  return bad;
}
