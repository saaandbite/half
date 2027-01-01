import { TooLargeError, type Llm } from "./llm.ts";
import { EXPLAIN, TEST, answersSchema, computeSchema, explainUser, explanationSchema, generateUser, sortSchema, testUser, writerPrompt, type ComputeDraft, type Rejected, type SortDraft } from "./prompts.ts";
import { evaluate, literals } from "./formula.ts";
import { isCorrect, parseNumber, runFailure, scoreRun } from "./score.ts";
import type { Kind, PartAnswer, Question, Run, Side, Verdict } from "./types.ts";
import { validateQuestion } from "./validate.ts";

export const ROUNDS = 3;
export const MAX_REWRITES = 3;

export type PipelineEvent =
  | { type: "rejected"; slot: number; attempt: number; stage: "check" | "one-sided test"; reasons: string[]; question: Question; runs: Run[] }
  | { type: "accepted"; slot: number; attempt: number; question: Question; runs: Run[] }
  | { type: "dropped"; slot: number }
  | { type: "missing"; slot: number; attempt: number };

/** Null where the solver gave no usable answer. That must not pass for a wrong one, or a bad question gets through. */
type Answers = PartAnswer[] | null;

async function answer(llm: Llm, questions: Question[], side: Side): Promise<Answers[]> {
  let found: Answers[];
  try {
    const out = (await llm.json({ purpose: `test ${side}`, system: TEST, user: testUser(questions, side), schemaName: "answers", schema: answersSchema, effort: "medium", maxTokens: 1500 + 500 * questions.length })) as { answers?: unknown } | { answers?: unknown }[];
    const answers = (Array.isArray(out) ? out : [out]).flatMap((o) => (Array.isArray(o?.answers) ? o.answers : []));
    found = questions.map((q, i) => {
      const parts = q.parts.map((p) => answers.find((a) => a?.id === `${i + 1}.${p.id}`)?.value);
      return parts.every((v) => Array.isArray(v) && v.length && v.every((x: unknown) => typeof x === "string")) ? q.parts.map((p, k) => ({ id: p.id, value: parts[k] as string[] })) : null;
    });
  } catch (e) {
    if (!(e instanceof TooLargeError)) throw e;
    found = questions.map(() => null);
  }
  if (questions.length > 1)
    for (const [i, a] of found.entries()) if (!a) found[i] = (await answer(llm, [questions[i]!], side))[0]!;
  return found;
}

/** The solvers' shared answer if every run gave the same one, else null. */
function consensus(q: Question, runs: PartAnswer[][]): Question["parts"] | null {
  const parts = q.parts.map((p) => {
    const given = runs.map((r) => r.find((a) => a.id === p.id)?.value ?? []);
    const key = { ...p, key: given[0]! };
    return given.every((v) => isCorrect(key, v)) ? (isCorrect(p, given[0]!) ? p : key) : null;
  });
  return parts.every((p) => p !== null) ? parts : null;
}

export interface TestOptions {
  rounds?: number;
  /**
   * Trust the solvers over the writer: when every solver holding both cards gives the same
   * answer, that becomes the key. Off for calibration, where the keys are known.
   */
  settleKey?: boolean;
}

/**
 * The one-sided test. First solvers get both cards and must all agree. Then each card is
 * tried alone. All questions share one call per side, and a question leaves after its
 * first disqualifying run, so nothing more is spent on it.
 */
export async function testQuestions(llm: Llm, questions: Question[], { rounds = ROUNDS, settleKey = false }: TestOptions = {}): Promise<Verdict[]> {
  const verdicts: Verdict[] = questions.map((question) => ({ passed: true, reason: "", runs: [], question, keyChanged: false }));
  const ask = async (side: Side) => {
    const alive = verdicts.filter((v) => v.passed);
    if (!alive.length) return [];
    const answers = await answer(llm, alive.map((v) => v.question), side);
    return alive.flatMap((v, n) => {
      const given = answers[n];
      if (given) return [{ v, given }];
      Object.assign(v, { passed: false, reason: "The solver could not answer in the required form. Make the parts simpler." });
      return [];
    });
  };
  const both = new Map<Verdict, PartAnswer[][]>();
  for (let round = 1; round <= rounds; round++)
    for (const { v, given } of await ask("AB")) {
      const all = [...(both.get(v) ?? []), given];
      both.set(v, all);
      const run = scoreRun(v.question, "AB", round, given);
      v.runs.push(run);
      const why = settleKey ? (consensus(v.question, all) ? null : `Solvers holding both cards disagree: ${all.map((r) => r.map((a) => `${a.id} = ${a.value.join(", ")}`).join("; ")).join(" / ")}. The cards are ambiguous or miss something.`) : runFailure(run);
      if (why) Object.assign(v, { passed: false, reason: why });
    }
  if (settleKey)
    for (const v of verdicts.filter((v) => v.passed)) {
      const parts = consensus(v.question, both.get(v) ?? [])!;
      if (parts.some((p, i) => p !== v.question.parts[i])) {
        Object.assign(v, { question: { ...v.question, parts }, keyChanged: true });
        v.runs = both.get(v)!.map((given, i) => scoreRun(v.question, "AB", i + 1, given));
      }
    }
  for (let round = 1; round <= rounds; round++)
    for (const side of ["A", "B"] as const)
      for (const { v, given } of await ask(side)) {
        const run = scoreRun(v.question, side, round, given);
        v.runs.push(run);
        const why = runFailure(run);
        if (why) Object.assign(v, { passed: false, reason: why });
      }
  return verdicts;
}

/** A new explanation, for when the solvers corrected the writer's key. */
async function explain(llm: Llm, q: Question): Promise<string> {
  const out = (await llm.json({ purpose: "explain", system: EXPLAIN, user: explainUser(q), schemaName: "explanation", schema: explanationSchema, effort: "low", maxTokens: 1500 })) as { explanation: string };
  return out.explanation;
}

const text = (v: unknown): string => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const list = (v: unknown): any[] => (Array.isArray(v) ? v : []);

/** Builds a question from a sorting draft. Cards and key follow from the items, so they cannot disagree. */
export function fromSort(d: Partial<SortDraft>): { question: Question; problems: string[] } {
  const items = list(d.items).map((i) => ({ name: text(i?.name), fact: text(i?.fact), side: i?.card === "B" ? "B" : "A", odd: i?.belongsHere !== i?.usuallyBelongs, belongs: i?.belongsHere === true }));
  const card = (side: string) => items.filter((i) => i.side === side).map((i, n) => ({ id: `${side}${n + 1}`, text: i.fact.toLowerCase().includes(i.name.toLowerCase()) ? i.fact : `${i.name}: ${i.fact}`, twist: i.odd }));
  const [cardA, cardB] = [card("A"), card("B")];
  const problems: string[] = [];
  for (const [side, c] of [["A", cardA], ["B", cardB]] as const) {
    if (c.length < 2) problems.push(`Card ${side} needs at least two items.`);
    if (!c.some((f) => f.twist)) problems.push(`Card ${side} has no unusual item.`);
  }
  if (items.some((i) => /^\S+(\s+\S+)?\s+([A-Z]|\d+)$/.test(i.name))) problems.push("Give every item a telling name, such as the person or place it belongs to, not a letter or a number.");
  const key = items.filter((i) => i.belongs).map((i) => i.name);
  if (!key.length || key.length === items.length) problems.push("Some items must belong and some must not.");
  for (const i of items) if (text(d.prompt).toLowerCase().includes(i.name.toLowerCase()) && i.odd) problems.push(`The prompt names the unusual item ${i.name}.`);
  return {
    problems,
    question: {
      kind: "concept", prompt: text(d.prompt), cardA, cardB,
      // Alternating the cards keeps the options from showing which phone knows what.
      parts: [{ id: "p1", label: text(d.label), type: "set", options: [...items].sort((a, b) => a.name.localeCompare(b.name)).map((i) => i.name), key }],
      explanation: text(d.explanation), keyFacts: [...cardA, ...cardB].map((f) => f.id), sourceQuote: text(d.sourceQuote),
      name: text(d.name), leftLabel: text(d.leftLabel), rightLabel: text(d.rightLabel),
    },
  };
}

const numbersIn = (facts: { text: string }[]): Set<number> => new Set(facts.flatMap((f) => (f.text.replace(/\b(rp|idr|usd|rs|rm)\.?\s*(?=\d)/gi, " ").match(/(?<![\p{L}\d.,])\d[\d.,]*(?![\p{L}\d])/gu) ?? []).map((n) => parseNumber(n)!)));

/** Builds a question from formulas. Code computes the key and checks that both cards feed it. */
export function fromFormulas(d: Partial<ComputeDraft>, kind: Kind, material = ""): { question: Question; problems: string[] } {
  const card = (v: unknown, side: string) => list(v).map((f, i) => ({ id: `${side}${i + 1}`, text: text(f?.text).replace(/^★\s*/, ""), twist: f?.twist === true }));
  const [cardA, cardB] = [card(d.cardA, "A"), card(d.cardB, "B")];
  const [onA, onB] = [numbersIn(cardA), numbersIn(cardB)];
  // Constants the material teaches, such as "every 10 degrees", are common knowledge for both.
  const taught = numbersIn([{ text: material }]);
  const problems: string[] = [];
  const parts = list(d.parts).map((p, i) => {
    const formula = text(p?.formula), value = evaluate(formula), id = `p${i + 1}`;
    // "50%" on a card may appear as 0.5 in the formula.
    const has = (on: Set<number>, n: number) => on.has(n) || (n < 1 && (on.has(Math.round(n * 1e4) / 100) || on.has(Math.round((1 - n) * 1e4) / 100)));
    const used = literals(formula).filter((n) => ![0, 1, 2, 100].includes(n) || has(onA, n) || has(onB, n));
    const stray = used.filter((n) => !has(onA, n) && !has(onB, n) && !has(taught, n));
    if (value === null || typeof value !== (p?.type === "yesno" ? "boolean" : "number")) problems.push(`The formula of part ${i + 1} (${formula}) cannot be computed as ${p?.type}.`);
    if (stray.length) problems.push(`The formula of part ${i + 1} uses ${stray.join(", ")}, which no card mentions as a number.`);
    if (stray.length) problems.push("Write formulas out from the numbers on the cards, for example 2*2*2 instead of 8.");
    // The first part must mix both cards' numbers. Later ones may lean on a twist, as in "the third one was lost".
    for (const [side, mine, others, cards] of [["A", onA, onB, cardA], ["B", onB, onA, cardB]] as const)
      if (!used.some((n) => has(mine, n) && !has(others, n)) && (i === 0 || !cards.some((f) => f.twist))) problems.push(`Part ${i + 1} uses no number from card ${side}, so card ${side === "A" ? "B" : "A"} alone is enough. Move a needed number to card ${side}.`);
    const decimals = Math.min(3, Math.max(0, Number(p?.decimals) || 0));
    if (typeof value === "number" && Math.abs(value - Number(value.toFixed(decimals))) > 1e-6 && !decimals) problems.push(`The answer to part ${i + 1} is ${value}, not a whole number. Choose numbers that divide evenly, or say how to round.`);
    return typeof value === "boolean"
      ? { id, label: text(p?.label), type: "yesno" as const, options: [], key: [value ? "yes" : "no"] }
      : { id, label: text(p?.label), type: "number" as const, options: [], key: [(value ?? 0).toFixed(decimals)] };
  });
  return {
    problems,
    question: {
      kind, prompt: text(d.prompt), cardA, cardB, parts, explanation: text(d.explanation), keyFacts: [...cardA, ...cardB].map((f) => f.id), sourceQuote: text(d.sourceQuote),
      name: text(d.name), leftLabel: text(d.leftLabel), rightLabel: text(d.rightLabel),
    },
  };
}

async function generate(llm: Llm, material: string, kind: Kind, avoid: string[], rejected?: Rejected): Promise<{ question: Question; problems: string[]; draft: unknown }> {
  const draft = await llm.json({ purpose: "generate", system: writerPrompt(kind), user: generateUser(material, kind, avoid, rejected), schemaName: kind === "concept" ? "sort" : "compute", schema: kind === "concept" ? sortSchema : computeSchema, effort: "medium", maxTokens: 5000 });
  return { ...(kind === "concept" ? fromSort(draft as Partial<SortDraft>) : fromFormulas(draft as Partial<ComputeDraft>, kind, material)), draft };
}

export interface PipelineOptions {
  kinds: Kind[];
  /** Writes the questions; the first argument tests them. Separate models have separate free limits. */
  writer?: Llm;
  rounds?: number;
  onEvent?: (e: PipelineEvent) => void;
}

/** Writes one question per requested kind, rewriting rejected ones up to MAX_REWRITES times. */
export async function buildSession(llm: Llm, material: string, { kinds, writer = llm, rounds = ROUNDS, onEvent = () => {} }: PipelineOptions): Promise<Question[]> {
  const accepted = new Map<number, Question>();
  const feedback = new Map<number, Rejected>();
  let open = kinds.map((_, slot) => slot);
  for (let attempt = 1; attempt <= MAX_REWRITES + 1 && open.length; attempt++) {
    const drafts: { slot: number; q: Question; draft: unknown }[] = [];
    for (const slot of open) {
      const avoid = [...accepted.values(), ...drafts.map((d) => d.q)].map((q) => q.prompt);
      let made: Awaited<ReturnType<typeof generate>>;
      try {
        // Not every subject has numbers in it. After two misses, ask for a sorting question instead.
        const kind = attempt > 2 ? "concept" : kinds[slot]!;
        made = await generate(writer, material, kind, avoid, attempt === 3 && kinds[slot] !== "concept" ? undefined : feedback.get(slot));
      } catch (e) {
        if (!(e instanceof TooLargeError)) throw e;
        onEvent({ type: "missing", slot, attempt });
        continue;
      }
      const { question: q, draft } = made;
      const problems = [...made.problems, ...validateQuestion(q, material)];
      if (problems.length) {
        feedback.set(slot, { draft, problem: problems.join(" ") });
        onEvent({ type: "rejected", slot, attempt, stage: "check", reasons: problems, question: q, runs: [] });
      } else drafts.push({ slot, q, draft });
    }
    const verdicts = await testQuestions(llm, drafts.map((d) => d.q), { rounds, settleKey: true });
    for (const [i, { slot, draft }] of drafts.entries()) {
      const v = verdicts[i]!;
      const q = v.question;
      if (v.passed) {
        if (v.keyChanged) q.explanation = await explain(writer, q);
        accepted.set(slot, q);
        onEvent({ type: "accepted", slot, attempt, question: q, runs: v.runs });
      } else {
        const given = (v.runs.at(-1)?.answers ?? []).map((a) => `${a.id} = ${a.value.join(", ")}`).join("; ");
        feedback.set(slot, { draft, problem: `${v.reason} That solver answered: ${given}.` });
        onEvent({ type: "rejected", slot, attempt, stage: "one-sided test", reasons: [v.reason], question: q, runs: v.runs });
      }
    }
    open = open.filter((s) => !accepted.has(s));
  }
  for (const slot of open) onEvent({ type: "dropped", slot });
  return [...accepted.entries()].sort((a, b) => a[0] - b[0]).map(([, q]) => q);
}
